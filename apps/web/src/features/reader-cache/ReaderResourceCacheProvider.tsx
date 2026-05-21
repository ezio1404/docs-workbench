import { createContext, useContext, useMemo, type ReactNode } from "react";

import {
  getAiMemoryConditional,
  getAnnotationsConditional,
  getBookmarksConditional,
  readDocumentConditional,
  type AIMemoryReadResult,
  type Annotation,
  type Bookmark,
  type ConditionalApiResult,
  type ReadResult,
} from "@/lib/api";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";

const DOCUMENT_CACHE_LIMIT = 30;
const MARKS_CACHE_LIMIT = 100;
const MEMORY_CACHE_LIMIT = 30;
const MAX_CONCURRENT_DOCUMENT_PREFETCHES = 2;
const MAX_DOCUMENT_PREFETCH_QUEUE = 40;
const REVALIDATION_FRESHNESS_COOLDOWN_MS = 1500;

type ResourceKind = "document" | "annotations" | "bookmarks" | "memory";
export type DocumentPrefetchPriority = "intent" | "visible" | "background";

type CacheLookup<T> = { hit: true; value: T } | { hit: false };

type InFlightEntry<T> = {
  controller: AbortController;
  id: number;
  promise: Promise<T>;
  referrers: Set<string>;
};

export type ReferrerEntry = {
  cacheKey: string;
  referrer: string;
};

export type MarksCachePatch = {
  annotations?: Annotation[];
  bookmarks?: Bookmark[];
};

export type MarksLoadOutcome = {
  annotations: { data: Annotation[]; error: unknown };
  bookmarks: { data: Bookmark[]; error: unknown };
};

type LoadOptions = {
  referrer?: string;
};

type ResourceFetchResult<T> =
  | { status: "fresh"; value: T; etag: string | null }
  | { status: "not_modified"; etag: string | null };

type PrefetchDocumentOptions = LoadOptions & {
  onLoaded?: (document: ReadResult) => void;
  priority?: DocumentPrefetchPriority;
  reason?: string;
};

type PrefetchJob = {
  cacheKey: string;
  onLoaded?: (document: ReadResult) => void;
  path: string;
  priority: DocumentPrefetchPriority;
  reason: string;
  referrer: string;
  sequence: number;
  vaultId: string;
};

export type ReaderResourceCache = {
  cancelLowPriorityDocumentPrefetches: (except?: { vaultId: string; path: string }) => void;
  clearAll: () => void;
  clearMarks: () => void;
  clearReferrerScope: (scope: string) => void;
  getDocument: (vaultId: string, path: string) => ReadResult | undefined;
  getMarks: (vaultId: string, path: string) => {
    annotations: CacheLookup<Annotation[]>;
    bookmarks: CacheLookup<Bookmark[]>;
  };
  getMemory: (vaultId: string, path: string) => CacheLookup<AIMemoryReadResult | null>;
  invalidatePaths: (vaultId: string, paths: string[] | null) => void;
  loadDocument: (vaultId: string, path: string, options?: LoadOptions) => Promise<ReadResult>;
  loadMarks: (vaultId: string, path: string, options?: LoadOptions) => Promise<MarksLoadOutcome>;
  loadMemory: (vaultId: string, path: string, options?: LoadOptions) => Promise<AIMemoryReadResult | null>;
  peekDocument: (vaultId: string, path: string) => ReadResult | undefined;
  prefetchDocument: (vaultId: string, path: string, options?: PrefetchDocumentOptions) => void;
  revalidateDocument: (vaultId: string, path: string) => Promise<ReadResult | null>;
  revalidateMarks: (vaultId: string, path: string) => Promise<MarksLoadOutcome | null>;
  revalidateMemory: (vaultId: string, path: string) => Promise<AIMemoryReadResult | null | undefined>;
  refreshMemory: (vaultId: string, path: string, options?: LoadOptions) => Promise<AIMemoryReadResult | null>;
  releaseInFlight: (kind: ResourceKind, vaultId: string, path: string, referrer: string) => void;
  releaseMarksInFlight: (vaultId: string, path: string, referrer: string) => void;
  replaceReferrerScope: (scope: string, entries: ReferrerEntry[]) => void;
  setDocumentPrefetchPaused: (paused: boolean) => void;
  setDocument: (vaultId: string, path: string, document: ReadResult) => void;
  setMarks: (vaultId: string, path: string, entry: MarksCachePatch) => void;
  setMemory: (vaultId: string, path: string, memory: AIMemoryReadResult | null) => void;
};

const ReaderResourceCacheContext = createContext<ReaderResourceCache | null>(null);

export function readerResourceKey(vaultId: string, path: string) {
  return `${vaultId}\u0000${path}`;
}

function parseReaderResourceKey(key: string) {
  const markerIndex = key.indexOf("\u0000");
  return {
    vaultId: key.slice(0, markerIndex),
    path: key.slice(markerIndex + 1),
  };
}

function cacheLookup<T>(map: Map<string, T>, key: string): CacheLookup<T> {
  if (!map.has(key)) return { hit: false };
  return { hit: true, value: map.get(key) as T };
}

function resourceFetchResult<TData, TValue>(
  result: ConditionalApiResult<TData>,
  value: (data: TData) => TValue,
): ResourceFetchResult<TValue> {
  if (result.status === "not_modified") return { status: "not_modified", etag: result.etag };
  return { status: "fresh", value: value(result.data), etag: result.etag };
}

function touchCacheEntry<T>(map: Map<string, T>, key: string, value: T) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
}

function prefetchPriorityWeight(priority: DocumentPrefetchPriority) {
  if (priority === "intent") return 3;
  if (priority === "visible") return 2;
  return 1;
}

function sourcePathFromSidecar(path: string) {
  if (path.startsWith(".airead/annotations/") && path.endsWith(".annotations.json")) {
    return {
      kind: "annotations" as const,
      sourcePath: path.slice(".airead/annotations/".length, -".annotations.json".length),
    };
  }
  if (path.startsWith(".airead/bookmarks/") && path.endsWith(".bookmarks.json")) {
    return {
      kind: "bookmarks" as const,
      sourcePath: path.slice(".airead/bookmarks/".length, -".bookmarks.json".length),
    };
  }
  if (path.startsWith(".airead/memory/") && path.endsWith(".chat.md")) {
    return {
      kind: "memory" as const,
      sourcePath: path.slice(".airead/memory/".length, -".chat.md".length),
    };
  }
  return null;
}

function isPrefetchReferrer(referrer: string | undefined) {
  return Boolean(referrer?.startsWith("document-prefetch:"));
}

function createReaderResourceCache(): ReaderResourceCache {
  const documents = new Map<string, ReadResult>();
  const annotations = new Map<string, Annotation[]>();
  const bookmarks = new Map<string, Bookmark[]>();
  const memories = new Map<string, AIMemoryReadResult | null>();
  const documentEtags = new Map<string, string>();
  const annotationEtags = new Map<string, string>();
  const bookmarkEtags = new Map<string, string>();
  const memoryEtags = new Map<string, string>();
  const referrersByKey = new Map<string, Set<string>>();
  const scopeEntries = new Map<string, Set<string>>();
  const documentInFlight = new Map<string, InFlightEntry<ReadResult>>();
  const annotationInFlight = new Map<string, InFlightEntry<Annotation[]>>();
  const bookmarkInFlight = new Map<string, InFlightEntry<Bookmark[]>>();
  const memoryInFlight = new Map<string, InFlightEntry<AIMemoryReadResult>>();
  const revalidationInFlight = new Map<string, Promise<unknown>>();
  const resourceFreshnessAt = new Map<string, number>();
  let requestId = 0;
  let prefetchSequence = 0;
  let documentPrefetchPaused = false;
  const queuedDocumentPrefetches = new Map<string, PrefetchJob>();
  const activeDocumentPrefetches = new Map<string, PrefetchJob>();
  const completedDocumentPrefetches = new Map<string, string>();
  const consumedDocumentPrefetches = new Set<string>();

  const inFlightByKind = {
    document: documentInFlight,
    annotations: annotationInFlight,
    bookmarks: bookmarkInFlight,
    memory: memoryInFlight,
  } satisfies Record<ResourceKind, Map<string, InFlightEntry<unknown>>>;

  const etagsByKind = {
    document: documentEtags,
    annotations: annotationEtags,
    bookmarks: bookmarkEtags,
    memory: memoryEtags,
  } satisfies Record<ResourceKind, Map<string, string>>;

  const scopedReferrerKey = (entry: ReferrerEntry) => `${entry.cacheKey}\u0000${entry.referrer}`;

  const parseScopedReferrerKey = (value: string): ReferrerEntry => {
    const markerIndex = value.lastIndexOf("\u0000");
    return {
      cacheKey: value.slice(0, markerIndex),
      referrer: value.slice(markerIndex + 1),
    };
  };

  const hasInFlightForKey = (key: string) =>
    documentInFlight.has(key) ||
    annotationInFlight.has(key) ||
    bookmarkInFlight.has(key) ||
    memoryInFlight.has(key);

  const hasReferrers = (key: string) => Boolean(referrersByKey.get(key)?.size);

  const revalidationKeyFor = (kind: ResourceKind, key: string) => `${kind}\u0000${key}`;

  const usesFreshnessCooldown = (kind: ResourceKind) =>
    kind === "document" || kind === "annotations" || kind === "bookmarks";

  const markResourceFresh = (kind: ResourceKind, key: string) => {
    if (!usesFreshnessCooldown(kind)) return;
    resourceFreshnessAt.set(revalidationKeyFor(kind, key), performance.now());
  };

  const isWithinFreshnessCooldown = (kind: ResourceKind, key: string) => {
    if (!usesFreshnessCooldown(kind)) return false;
    const refreshedAt = resourceFreshnessAt.get(revalidationKeyFor(kind, key));
    return refreshedAt !== undefined && performance.now() - refreshedAt < REVALIDATION_FRESHNESS_COOLDOWN_MS;
  };

  const emitDocumentPrefetchEvent = (
    job: Pick<PrefetchJob, "path" | "reason" | "vaultId">,
    kind: "prefetch_cancelled" | "prefetch_hit" | "prefetch_waste",
    cause?: string,
  ) => {
    emitReaderPerf({
      cause,
      kind,
      path: job.path,
      reason: job.reason,
      resource: "document",
      vaultId: job.vaultId,
    });
  };

  const trimCache = <T,>(kind: ResourceKind, map: Map<string, T>, limit: number) => {
    if (map.size <= limit) return;
    for (const key of map.keys()) {
      if (map.size <= limit) break;
      if (hasReferrers(key) || hasInFlightForKey(key)) continue;
      const prefetchReason = kind === "document" ? completedDocumentPrefetches.get(key) : undefined;
      if (kind === "document" && prefetchReason) {
        completedDocumentPrefetches.delete(key);
        const parsed = parseReaderResourceKey(key);
        emitDocumentPrefetchEvent({ path: parsed.path, reason: prefetchReason, vaultId: parsed.vaultId }, "prefetch_waste", "cache-eviction");
      }
      map.delete(key);
      etagsByKind[kind].delete(key);
    }
  };

  const trimAllCaches = () => {
    trimCache("document", documents, DOCUMENT_CACHE_LIMIT);
    trimCache("annotations", annotations, MARKS_CACHE_LIMIT);
    trimCache("bookmarks", bookmarks, MARKS_CACHE_LIMIT);
    trimCache("memory", memories, MEMORY_CACHE_LIMIT);
  };

  const addReferrer = (cacheKey: string, referrer: string) => {
    const refs = referrersByKey.get(cacheKey) || new Set<string>();
    refs.add(referrer);
    referrersByKey.set(cacheKey, refs);
  };

  const removeReferrer = (cacheKey: string, referrer: string) => {
    const refs = referrersByKey.get(cacheKey);
    if (!refs) return;
    refs.delete(referrer);
    if (refs.size === 0) referrersByKey.delete(cacheKey);
    trimAllCaches();
  };

  const releaseInFlight = (kind: ResourceKind, vaultId: string, path: string, referrer: string) => {
    const key = readerResourceKey(vaultId, path);
    const entry = inFlightByKind[kind].get(key);
    if (!entry) return;
    entry.referrers.delete(referrer);
    if (entry.referrers.size === 0) {
      entry.controller.abort();
      inFlightByKind[kind].delete(key);
      emitReaderPerf({
        kind: "aborted_request",
        path,
        resource: kind,
        vaultId,
      });
    }
  };

  const cancelDocumentPrefetchJob = (job: PrefetchJob, cause: string) => {
    queuedDocumentPrefetches.delete(job.cacheKey);
    activeDocumentPrefetches.delete(job.cacheKey);
    releaseInFlight("document", job.vaultId, job.path, job.referrer);
    emitDocumentPrefetchEvent(job, "prefetch_cancelled", cause);
  };

  const trimDocumentPrefetchQueue = () => {
    if (queuedDocumentPrefetches.size <= MAX_DOCUMENT_PREFETCH_QUEUE) return;
    const sorted = [...queuedDocumentPrefetches.values()].sort(
      (a, b) => prefetchPriorityWeight(a.priority) - prefetchPriorityWeight(b.priority) || b.sequence - a.sequence,
    );
    sorted.slice(0, queuedDocumentPrefetches.size - MAX_DOCUMENT_PREFETCH_QUEUE).forEach((job) => {
      queuedDocumentPrefetches.delete(job.cacheKey);
      emitDocumentPrefetchEvent(job, "prefetch_cancelled", "queue-trim");
    });
  };

  const loadResource = <T,>(
    kind: ResourceKind,
    vaultId: string,
    path: string,
    cache: Map<string, T>,
    fetchResource: (signal: AbortSignal, etag?: string) => Promise<ResourceFetchResult<T>>,
    options: LoadOptions = {},
  ) => {
    const key = readerResourceKey(vaultId, path);
    const cached = cacheLookup(cache, key);
    if (cached.hit) {
      touchCacheEntry(cache, key, cached.value);
      emitReaderPerf({
        kind: "cache_hit",
        path,
        resource: kind,
        vaultId,
      });
      return Promise.resolve(cached.value);
    }

    const inFlight = inFlightByKind[kind] as Map<string, InFlightEntry<T>>;
    const existing = inFlight.get(key);
    if (existing) {
      if (options.referrer) existing.referrers.add(options.referrer);
      const activeDocumentPrefetch = kind === "document" ? activeDocumentPrefetches.get(key) : undefined;
      if (activeDocumentPrefetch && !isPrefetchReferrer(options.referrer)) {
        consumedDocumentPrefetches.add(key);
        emitDocumentPrefetchEvent(activeDocumentPrefetch, "prefetch_hit", "in-flight");
      }
      return existing.promise;
    }

    const controller = new AbortController();
    const id = requestId + 1;
    requestId = id;
    const referrers = new Set<string>();
    if (options.referrer) referrers.add(options.referrer);

    const promise = fetchResource(controller.signal, etagsByKind[kind].get(key))
      .then((result) => {
        if (inFlight.get(key)?.id !== id) {
          emitReaderPerf({
            kind: "stale_response_ignored",
            path,
            resource: kind,
            vaultId,
          });
          throw new DOMException("A newer resource request replaced this one", "AbortError");
        }
        if (result.status === "not_modified") {
          const value = cache.get(key);
          if (value === undefined) {
            throw new DOMException("Conditional response had no cached value", "AbortError");
          }
          touchCacheEntry(cache, key, value);
          if (result.etag) etagsByKind[kind].set(key, result.etag);
          markResourceFresh(kind, key);
          emitReaderPerf({
            kind: "swr_not_modified",
            path,
            resource: kind,
            vaultId,
          });
          return value;
        }
        const value = result.value;
        touchCacheEntry(cache, key, value);
        if (result.etag) {
          etagsByKind[kind].set(key, result.etag);
        } else {
          etagsByKind[kind].delete(key);
        }
        markResourceFresh(kind, key);
        trimAllCaches();
        return value;
      })
      .finally(() => {
        if (inFlight.get(key)?.id === id) inFlight.delete(key);
      });

    inFlight.set(key, { controller, id, promise, referrers });
    return promise;
  };

  const revalidateResource = <T,>(
    kind: ResourceKind,
    vaultId: string,
    path: string,
    cache: Map<string, T>,
    fetchResource: (signal: AbortSignal, etag?: string) => Promise<ResourceFetchResult<T>>,
  ) => {
    const key = readerResourceKey(vaultId, path);
    const cached = cache.get(key);
    if (cached === undefined) return Promise.resolve(null);
    if (isWithinFreshnessCooldown(kind, key)) return Promise.resolve(null);

    const revalidationKey = revalidationKeyFor(kind, key);
    const existing = revalidationInFlight.get(revalidationKey);
    if (existing) return existing.then(() => null);

    const controller = new AbortController();
    const promise = fetchResource(controller.signal, etagsByKind[kind].get(key))
      .then((result) => {
        if (!cache.has(key)) return null;
        if (result.status === "not_modified") {
          touchCacheEntry(cache, key, cached);
          if (result.etag) etagsByKind[kind].set(key, result.etag);
          markResourceFresh(kind, key);
          emitReaderPerf({
            kind: "swr_not_modified",
            path,
            resource: kind,
            vaultId,
          });
          return null;
        }
        touchCacheEntry(cache, key, result.value);
        if (result.etag) {
          etagsByKind[kind].set(key, result.etag);
        } else {
          etagsByKind[kind].delete(key);
        }
        markResourceFresh(kind, key);
        trimAllCaches();
        emitReaderPerf({
          kind: "swr_revalidated",
          path,
          resource: kind,
          vaultId,
        });
        return result.value;
      })
      .finally(() => {
        revalidationInFlight.delete(revalidationKey);
      });

    revalidationInFlight.set(revalidationKey, promise);
    return promise;
  };

  const loadAnnotations = (vaultId: string, path: string, options?: LoadOptions) =>
    loadResource(
      "annotations",
      vaultId,
      path,
      annotations,
      (signal, etag) =>
        getAnnotationsConditional(vaultId, path, { signal, etag }).then((result) =>
          resourceFetchResult(result, (data) => data.annotations),
        ),
      options,
    );

  const loadBookmarks = (vaultId: string, path: string, options?: LoadOptions) =>
    loadResource(
      "bookmarks",
      vaultId,
      path,
      bookmarks,
      (signal, etag) =>
        getBookmarksConditional(vaultId, path, { signal, etag }).then((result) =>
          resourceFetchResult(result, (data) => data.bookmarks),
        ),
      options,
    );

  const nextDocumentPrefetch = () =>
    [...queuedDocumentPrefetches.values()].sort(
      (a, b) => prefetchPriorityWeight(b.priority) - prefetchPriorityWeight(a.priority) || a.sequence - b.sequence,
    )[0] || null;

  const pumpDocumentPrefetchQueue = () => {
    if (documentPrefetchPaused) return;
    while (activeDocumentPrefetches.size < MAX_CONCURRENT_DOCUMENT_PREFETCHES) {
      const job = nextDocumentPrefetch();
      if (!job) return;
      queuedDocumentPrefetches.delete(job.cacheKey);
      if (documents.has(job.cacheKey)) continue;

      activeDocumentPrefetches.set(job.cacheKey, job);
      loadResource(
        "document",
        job.vaultId,
        job.path,
        documents,
        (signal, etag) =>
          readDocumentConditional(job.vaultId, job.path, { signal, etag }).then((result) =>
            resourceFetchResult(result, (data) => data),
          ),
        {
          referrer: job.referrer,
        },
      )
        .then((document) => {
          job.onLoaded?.(document);
          if (!consumedDocumentPrefetches.delete(job.cacheKey)) {
            completedDocumentPrefetches.set(job.cacheKey, job.reason);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          releaseInFlight("document", job.vaultId, job.path, job.referrer);
          activeDocumentPrefetches.delete(job.cacheKey);
          pumpDocumentPrefetchQueue();
        });
    }
  };

  const clearInFlight = () => {
    Object.values(inFlightByKind).forEach((map) => {
      map.forEach((entry) => entry.controller.abort());
      map.clear();
    });
  };

  const clearMarks = () => {
    annotationInFlight.forEach((entry) => entry.controller.abort());
    bookmarkInFlight.forEach((entry) => entry.controller.abort());
    annotationInFlight.clear();
    bookmarkInFlight.clear();
    annotations.clear();
    bookmarks.clear();
    annotationEtags.clear();
    bookmarkEtags.clear();
    [...resourceFreshnessAt.keys()].forEach((key) => {
      if (key.startsWith("annotations\u0000") || key.startsWith("bookmarks\u0000")) resourceFreshnessAt.delete(key);
    });
  };

  return {
    cancelLowPriorityDocumentPrefetches: (except) => {
      const exceptKey = except ? readerResourceKey(except.vaultId, except.path) : "";
      queuedDocumentPrefetches.forEach((job) => {
        if (job.cacheKey !== exceptKey && job.priority !== "intent") {
          queuedDocumentPrefetches.delete(job.cacheKey);
          emitDocumentPrefetchEvent(job, "prefetch_cancelled", "user-open");
        }
      });
      [...activeDocumentPrefetches.values()].forEach((job) => {
        if (job.cacheKey !== exceptKey && job.priority !== "intent") cancelDocumentPrefetchJob(job, "user-open");
      });
      pumpDocumentPrefetchQueue();
    },
    clearAll: () => {
      clearInFlight();
      documents.clear();
      annotations.clear();
      bookmarks.clear();
      memories.clear();
      documentEtags.clear();
      annotationEtags.clear();
      bookmarkEtags.clear();
      memoryEtags.clear();
      referrersByKey.clear();
      scopeEntries.clear();
      revalidationInFlight.clear();
      resourceFreshnessAt.clear();
      queuedDocumentPrefetches.clear();
      activeDocumentPrefetches.clear();
      completedDocumentPrefetches.clear();
      consumedDocumentPrefetches.clear();
    },
    clearMarks,
    clearReferrerScope: (scope) => {
      const previousEntries = scopeEntries.get(scope);
      if (!previousEntries) return;
      previousEntries.forEach((serialized) => {
        const entry = parseScopedReferrerKey(serialized);
        removeReferrer(entry.cacheKey, entry.referrer);
      });
      scopeEntries.delete(scope);
    },
    getDocument: (vaultId, path) => {
      const key = readerResourceKey(vaultId, path);
      const cached = documents.get(key);
      if (cached) {
        touchCacheEntry(documents, key, cached);
        emitReaderPerf({
          kind: "cache_hit",
          path,
          resource: "document",
          vaultId,
        });
        const completedPrefetchReason = completedDocumentPrefetches.get(key);
        if (completedPrefetchReason) {
          completedDocumentPrefetches.delete(key);
          consumedDocumentPrefetches.delete(key);
          emitDocumentPrefetchEvent({ path, reason: completedPrefetchReason, vaultId }, "prefetch_hit", "cache");
        }
      }
      return cached;
    },
    getMarks: (vaultId, path) => {
      const key = readerResourceKey(vaultId, path);
      const cachedAnnotations = cacheLookup(annotations, key);
      const cachedBookmarks = cacheLookup(bookmarks, key);
      if (cachedAnnotations.hit) touchCacheEntry(annotations, key, cachedAnnotations.value);
      if (cachedBookmarks.hit) touchCacheEntry(bookmarks, key, cachedBookmarks.value);
      if (cachedAnnotations.hit) {
        emitReaderPerf({ kind: "cache_hit", path, resource: "annotations", vaultId });
      }
      if (cachedBookmarks.hit) {
        emitReaderPerf({ kind: "cache_hit", path, resource: "bookmarks", vaultId });
      }
      return {
        annotations: cachedAnnotations,
        bookmarks: cachedBookmarks,
      };
    },
    getMemory: (vaultId, path) => {
      const key = readerResourceKey(vaultId, path);
      const cached = cacheLookup(memories, key);
      if (cached.hit) {
        touchCacheEntry(memories, key, cached.value);
        emitReaderPerf({
          kind: "cache_hit",
          path,
          resource: "memory",
          vaultId,
        });
      }
      return cached;
    },
    invalidatePaths: (vaultId, paths) => {
      if (!paths) {
        documents.clear();
        annotations.clear();
        bookmarks.clear();
        memories.clear();
        documentEtags.clear();
        annotationEtags.clear();
        bookmarkEtags.clear();
        memoryEtags.clear();
        revalidationInFlight.clear();
        resourceFreshnessAt.clear();
        queuedDocumentPrefetches.clear();
        [...activeDocumentPrefetches.values()].forEach((job) => cancelDocumentPrefetchJob(job, "invalidation"));
        completedDocumentPrefetches.clear();
        consumedDocumentPrefetches.clear();
        return;
      }

      paths.forEach((path) => {
        const sidecar = sourcePathFromSidecar(path);
        const sourcePath = sidecar?.sourcePath || path;
        const key = readerResourceKey(vaultId, sourcePath);

        if (!sidecar) {
          documents.delete(key);
          annotations.delete(key);
          bookmarks.delete(key);
          memories.delete(key);
          documentEtags.delete(key);
          annotationEtags.delete(key);
          bookmarkEtags.delete(key);
          memoryEtags.delete(key);
          resourceFreshnessAt.delete(revalidationKeyFor("document", key));
          resourceFreshnessAt.delete(revalidationKeyFor("annotations", key));
          resourceFreshnessAt.delete(revalidationKeyFor("bookmarks", key));
        } else if (sidecar.kind === "annotations") {
          annotations.delete(key);
          annotationEtags.delete(key);
          resourceFreshnessAt.delete(revalidationKeyFor("annotations", key));
        } else if (sidecar.kind === "bookmarks") {
          bookmarks.delete(key);
          bookmarkEtags.delete(key);
          resourceFreshnessAt.delete(revalidationKeyFor("bookmarks", key));
        } else {
          memories.delete(key);
          memoryEtags.delete(key);
        }

        completedDocumentPrefetches.delete(key);
        consumedDocumentPrefetches.delete(key);
        queuedDocumentPrefetches.delete(key);
        const activePrefetch = activeDocumentPrefetches.get(key);
        if (activePrefetch) cancelDocumentPrefetchJob(activePrefetch, "invalidation");
        releaseInFlight("document", vaultId, sourcePath, `document-prefetch:visible:${sourcePath}`);
      });
    },
    loadDocument: (vaultId, path, options) =>
      loadResource(
        "document",
        vaultId,
        path,
        documents,
        (signal, etag) =>
          readDocumentConditional(vaultId, path, { signal, etag }).then((result) => resourceFetchResult(result, (data) => data)),
        options,
      ),
    loadMarks: async (vaultId, path, options) => {
      const cached = {
        annotations: cacheLookup(annotations, readerResourceKey(vaultId, path)),
        bookmarks: cacheLookup(bookmarks, readerResourceKey(vaultId, path)),
      };
      const [annotationsSettled, bookmarksSettled] = await Promise.allSettled([
        cached.annotations.hit ? Promise.resolve(cached.annotations.value) : loadAnnotations(vaultId, path, options),
        cached.bookmarks.hit ? Promise.resolve(cached.bookmarks.value) : loadBookmarks(vaultId, path, options),
      ]);
      return {
        annotations:
          annotationsSettled.status === "fulfilled"
            ? { data: annotationsSettled.value, error: "" }
            : { data: cached.annotations.hit ? cached.annotations.value : [], error: annotationsSettled.reason },
        bookmarks:
          bookmarksSettled.status === "fulfilled"
            ? { data: bookmarksSettled.value, error: "" }
            : { data: cached.bookmarks.hit ? cached.bookmarks.value : [], error: bookmarksSettled.reason },
      };
    },
    loadMemory: (vaultId, path, options) =>
      loadResource(
        "memory",
        vaultId,
        path,
        memories,
        (signal, etag) =>
          getAiMemoryConditional(vaultId, path, { signal, etag }).then((result) => resourceFetchResult(result, (data) => data)),
        options,
      ),
    peekDocument: (vaultId, path) => documents.get(readerResourceKey(vaultId, path)),
    prefetchDocument: (vaultId, path, options) => {
      if (documentPrefetchPaused) return;
      const cacheKey = readerResourceKey(vaultId, path);
      const priority = options?.priority || "visible";
      const reason = options?.reason || priority;
      const cachedDocument = documents.get(cacheKey);
      if (cachedDocument) {
        if (priority === "intent") {
          completedDocumentPrefetches.set(cacheKey, reason);
          options?.onLoaded?.(cachedDocument);
          void revalidateResource(
            "document",
            vaultId,
            path,
            documents,
            (signal, etag) =>
              readDocumentConditional(vaultId, path, { signal, etag }).then((result) =>
                resourceFetchResult(result, (data) => data),
              ),
          ).catch(() => undefined);
        }
        return;
      }
      if (documentInFlight.has(cacheKey) || activeDocumentPrefetches.has(cacheKey)) return;

      const previousJob = queuedDocumentPrefetches.get(cacheKey);
      if (previousJob) {
        if (prefetchPriorityWeight(priority) > prefetchPriorityWeight(previousJob.priority)) {
          queuedDocumentPrefetches.set(cacheKey, {
            ...previousJob,
            priority,
            reason,
            onLoaded: options?.onLoaded || previousJob.onLoaded,
            referrer: options?.referrer || `document-prefetch:${reason}:${path}`,
          });
        }
        return;
      }

      prefetchSequence += 1;
      queuedDocumentPrefetches.set(cacheKey, {
        cacheKey,
        path,
        priority,
        reason,
        referrer: options?.referrer || `document-prefetch:${reason}:${path}`,
        sequence: prefetchSequence,
        onLoaded: options?.onLoaded,
        vaultId,
      });
      trimDocumentPrefetchQueue();
      pumpDocumentPrefetchQueue();
    },
    revalidateDocument: (vaultId, path) =>
      revalidateResource(
        "document",
        vaultId,
        path,
        documents,
        (signal, etag) =>
          readDocumentConditional(vaultId, path, { signal, etag }).then((result) => resourceFetchResult(result, (data) => data)),
      ),
    revalidateMarks: async (vaultId, path) => {
      const key = readerResourceKey(vaultId, path);
      const cachedAnnotations = annotations.get(key);
      const cachedBookmarks = bookmarks.get(key);
      if (cachedAnnotations === undefined && cachedBookmarks === undefined) return null;
      const [annotationsSettled, bookmarksSettled] = await Promise.allSettled([
        cachedAnnotations === undefined
          ? Promise.resolve(null)
          : revalidateResource(
              "annotations",
              vaultId,
              path,
              annotations,
              (signal, etag) =>
                getAnnotationsConditional(vaultId, path, { signal, etag }).then((result) =>
                  resourceFetchResult(result, (data) => data.annotations),
                ),
            ),
        cachedBookmarks === undefined
          ? Promise.resolve(null)
          : revalidateResource(
              "bookmarks",
              vaultId,
              path,
              bookmarks,
              (signal, etag) =>
                getBookmarksConditional(vaultId, path, { signal, etag }).then((result) =>
                  resourceFetchResult(result, (data) => data.bookmarks),
                ),
            ),
      ]);
      const annotationsChanged = annotationsSettled.status === "fulfilled" && annotationsSettled.value !== null;
      const bookmarksChanged = bookmarksSettled.status === "fulfilled" && bookmarksSettled.value !== null;
      const annotationsError = annotationsSettled.status === "rejected" ? annotationsSettled.reason : "";
      const bookmarksError = bookmarksSettled.status === "rejected" ? bookmarksSettled.reason : "";
      if (!annotationsChanged && !bookmarksChanged && !annotationsError && !bookmarksError) return null;
      return {
        annotations: {
          data: annotations.get(key) || cachedAnnotations || [],
          error: annotationsError,
        },
        bookmarks: {
          data: bookmarks.get(key) || cachedBookmarks || [],
          error: bookmarksError,
        },
      };
    },
    revalidateMemory: (vaultId, path) =>
      revalidateResource(
        "memory",
        vaultId,
        path,
        memories,
        (signal, etag) =>
          getAiMemoryConditional(vaultId, path, { signal, etag }).then((result) => resourceFetchResult(result, (data) => data)),
      ).then((memory) => (memory === null ? undefined : memory)),
    refreshMemory: (vaultId, path, options) => {
      const key = readerResourceKey(vaultId, path);
      const pendingMemory = memoryInFlight.get(key);
      if (pendingMemory) {
        pendingMemory.controller.abort();
        memoryInFlight.delete(key);
      }
      memories.delete(key);
      memoryEtags.delete(key);
      return loadResource(
        "memory",
        vaultId,
        path,
        memories,
        (signal, etag) =>
          getAiMemoryConditional(vaultId, path, { signal, etag }).then((result) => resourceFetchResult(result, (data) => data)),
        options,
      );
    },
    releaseInFlight,
    releaseMarksInFlight: (vaultId, path, referrer) => {
      releaseInFlight("annotations", vaultId, path, referrer);
      releaseInFlight("bookmarks", vaultId, path, referrer);
    },
    replaceReferrerScope: (scope, entries) => {
      const previousEntries = scopeEntries.get(scope) || new Set<string>();
      const nextEntries = new Set(entries.map(scopedReferrerKey));
      previousEntries.forEach((serialized) => {
        if (nextEntries.has(serialized)) return;
        const entry = parseScopedReferrerKey(serialized);
        removeReferrer(entry.cacheKey, entry.referrer);
      });
      entries.forEach((entry) => {
        const serialized = scopedReferrerKey(entry);
        if (previousEntries.has(serialized)) return;
        addReferrer(entry.cacheKey, entry.referrer);
      });
      if (nextEntries.size) {
        scopeEntries.set(scope, nextEntries);
      } else {
        scopeEntries.delete(scope);
      }
    },
    setDocumentPrefetchPaused: (paused) => {
      documentPrefetchPaused = paused;
      if (paused) {
        queuedDocumentPrefetches.clear();
        [...activeDocumentPrefetches.values()].forEach((job) => cancelDocumentPrefetchJob(job, "scan"));
        return;
      }
      pumpDocumentPrefetchQueue();
    },
    setDocument: (vaultId, path, document) => {
      const key = readerResourceKey(vaultId, path);
      touchCacheEntry(documents, key, document);
      documentEtags.delete(key);
      markResourceFresh("document", key);
      trimAllCaches();
    },
    setMarks: (vaultId, path, entry) => {
      const key = readerResourceKey(vaultId, path);
      if (entry.annotations) {
        touchCacheEntry(annotations, key, entry.annotations);
        annotationEtags.delete(key);
        markResourceFresh("annotations", key);
      }
      if (entry.bookmarks) {
        touchCacheEntry(bookmarks, key, entry.bookmarks);
        bookmarkEtags.delete(key);
        markResourceFresh("bookmarks", key);
      }
      trimAllCaches();
    },
    setMemory: (vaultId, path, memory) => {
      const key = readerResourceKey(vaultId, path);
      touchCacheEntry(memories, key, memory);
      memoryEtags.delete(key);
      trimAllCaches();
    },
  };
}

export function ReaderResourceCacheProvider({ children }: { children: ReactNode }) {
  const cache = useMemo(() => createReaderResourceCache(), []);
  return <ReaderResourceCacheContext.Provider value={cache}>{children}</ReaderResourceCacheContext.Provider>;
}

export function useReaderResourceCache() {
  const context = useContext(ReaderResourceCacheContext);
  if (!context) {
    throw new Error("useReaderResourceCache must be used inside ReaderResourceCacheProvider");
  }
  return context;
}
