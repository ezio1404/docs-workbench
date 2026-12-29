import { useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import {
  useReaderResourceCache,
  type DocumentPrefetchPriority,
} from "@/features/reader-cache/ReaderResourceCacheProvider";
import { prefetchReaderMarks } from "@/features/reader-cache/readerMarksPrefetch";
import { useEditor } from "@/features/editor/EditorProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { NEIGHBOUR_PREFETCH_DELAY_MS, VISIBLE_LIBRARY_PREFETCH_LIMIT } from "@/features/reader/readerConstants";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { routePreloadTargetForReaderDocument, runRoutePreload } from "@/routes/routePreload";
import type { AssetSummary, DocumentSummary, ReadResult } from "@/lib/api";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import { isEditablePath, isViewOnlyDocument, type buildReaderPagination } from "@/lib/workbench";

type IdleDeadlineLike = {
  didTimeout: boolean;
  timeRemaining: () => number;
};

type WindowWithIdleCallback = typeof window & {
  cancelIdleCallback?: (handle: number) => void;
  requestIdleCallback?: (callback: (deadline: IdleDeadlineLike) => void, options?: { timeout: number }) => number;
};

type MarkdownPrerenderJob = {
  attempt: number;
  idleHandle?: number;
  timerHandle?: number;
};

const MARKDOWN_PRERENDER_ATTEMPTS = 8;
const MARKDOWN_PRERENDER_RETRY_MS = 180;

export type UseReaderPrefetchBindings = {
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  readerPagination: ReturnType<typeof buildReaderPagination>;
};

export type ReaderPrefetch = {
  prefetchDocument: (path: string, priority?: DocumentPrefetchPriority, reason?: string) => void;
  prefetchTreeDocument: (path: string) => void;
};

function uniquePaths(paths: string[], limit = 24) {
  const seen = new Set<string>();
  return paths
    .filter((path) => {
      const clean = path.trim();
      if (!clean || seen.has(clean)) return false;
      seen.add(clean);
      return true;
    })
    .slice(0, limit);
}

function idleWindow() {
  return window as WindowWithIdleCallback;
}

function requestIdle(callback: () => void) {
  const target = idleWindow();
  if (target.requestIdleCallback) {
    return target.requestIdleCallback(() => callback(), { timeout: 1200 });
  }
  return window.setTimeout(callback, 120);
}

function cancelIdle(handle: number) {
  const target = idleWindow();
  if (target.cancelIdleCallback) {
    target.cancelIdleCallback(handle);
  } else {
    window.clearTimeout(handle);
  }
}

function canPrerenderMarkdown(document: Pick<DocumentSummary, "renderer">) {
  return !isViewOnlyDocument(document) && document.renderer !== "text";
}

export function useReaderPrefetch(bindings: UseReaderPrefetchBindings): ReaderPrefetch {
  const { assetsByPath, documentsByPath, readerPagination } = bindings;
  const readerCache = useReaderResourceCache();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { vaultId, scanStatus } = useVault();
  const { activePage } = useWorkspace();
  const {
    activeDocument,
    openDocumentTabs,
    pinnedDocs,
    readerRightPanelTab,
    recentFiles,
  } = useReader();
  const { getMode, warmEditorContent } = useEditor();
  const markdownPrerenderJobsRef = useRef<Map<string, MarkdownPrerenderJob>>(new Map());

  const cancelMarkdownPrerenderJob = useCallback((key: string) => {
    const job = markdownPrerenderJobsRef.current.get(key);
    if (!job) return;
    if (job.idleHandle !== undefined) cancelIdle(job.idleHandle);
    if (job.timerHandle !== undefined) window.clearTimeout(job.timerHandle);
    markdownPrerenderJobsRef.current.delete(key);
  }, []);

  const cancelMarkdownPrerenders = useCallback(() => {
    Array.from(markdownPrerenderJobsRef.current.keys()).forEach(cancelMarkdownPrerenderJob);
  }, [cancelMarkdownPrerenderJob]);

  const scheduleMarkdownPrerender = useCallback(
    (path: string) => {
      const document = documentsByPath[path];
      if (!vaultId || !document || !canPrerenderMarkdown(document)) return;
      const key = `${vaultId}\u0000${path}`;
      if (markdownPrerenderJobsRef.current.has(key)) return;

      const job: MarkdownPrerenderJob = { attempt: 0 };
      markdownPrerenderJobsRef.current.set(key, job);

      const contextFor = (document: ReadResult): MarkdownRenderContext => ({
        assetsByPath,
        currentPath: document.path,
        documentsByPath,
        vaultId,
      });

      const run = () => {
        if (!markdownPrerenderJobsRef.current.has(key)) return;
        job.idleHandle = undefined;
        const cachedDocument = readerCache.peekDocument(vaultId, path);
        if (cachedDocument) {
          if (canPrerenderMarkdown(cachedDocument)) {
            void import("@/lib/markdown")
              .then(({ preRenderMarkdown }) => {
                if (!markdownPrerenderJobsRef.current.has(key)) return;
                preRenderMarkdown(
                  cachedDocument.content,
                  cachedDocument.renderer === "obsidian",
                  cachedDocument.headings,
                  contextFor(cachedDocument),
                );
              })
              .finally(() => {
                markdownPrerenderJobsRef.current.delete(key);
              });
            return;
          }
          markdownPrerenderJobsRef.current.delete(key);
          return;
        }
        if (job.attempt >= MARKDOWN_PRERENDER_ATTEMPTS) {
          markdownPrerenderJobsRef.current.delete(key);
          return;
        }
        job.attempt += 1;
        job.timerHandle = window.setTimeout(() => {
          job.timerHandle = undefined;
          job.idleHandle = requestIdle(run);
        }, MARKDOWN_PRERENDER_RETRY_MS * job.attempt);
      };

      job.idleHandle = requestIdle(run);
    },
    [assetsByPath, documentsByPath, readerCache, vaultId],
  );

  const prefetchDocument = useCallback(
    (path: string, priority: DocumentPrefetchPriority = "visible", reason = "reader") => {
      if (!vaultId || scanStatus === "scanning") return;
      const document = documentsByPath[path];
      if (!document) return;
      const preloadTarget = routePreloadTargetForReaderDocument(document);
      runRoutePreload((target) => router.preloadRoute(target), preloadTarget?.route || null);
      if (!preloadTarget?.prefetchBody) return;
      readerCache.prefetchDocument(vaultId, path, { priority, reason });
      if (priority === "intent") {
        scheduleMarkdownPrerender(path);
        prefetchReaderMarks(queryClient, readerCache, vaultId, path);
      }
    },
    [documentsByPath, queryClient, readerCache, router, scanStatus, scheduleMarkdownPrerender, vaultId],
  );

  const visibleLibraryPrefetchPaths = useMemo(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "library") return [];
    const paths = [
      ...pinnedDocs.filter((path) => documentsByPath[path]),
      ...recentFiles.filter((path) => documentsByPath[path]),
    ];
    return uniquePaths(paths, VISIBLE_LIBRARY_PREFETCH_LIMIT);
  }, [activePage, documentsByPath, pinnedDocs, readerRightPanelTab, recentFiles]);

  const paginationPrefetchPaths = useMemo(
    () => uniquePaths([readerPagination.previous?.path || "", readerPagination.next?.path || ""], 2),
    [readerPagination.next?.path, readerPagination.previous?.path],
  );

  useEffect(() => {
    readerCache.setDocumentPrefetchPaused(scanStatus === "scanning");
  }, [readerCache, scanStatus]);

  useEffect(() => cancelMarkdownPrerenders, [cancelMarkdownPrerenders, vaultId]);

  // Prefetch a document the user is likely to open next, with everything its
  // mode shows. Editor and Split also show the file's raw text, so that read
  // starts here too: a click then finds both loaded and renders in one pass.
  const prefetchLikelyNextDocument = useCallback(
    (path: string, reason: string) => {
      prefetchDocument(path, "intent", reason);
      if (isEditablePath(path) && getMode(path) !== "preview") warmEditorContent(path, { speculative: true });
    },
    [getMode, prefetchDocument, warmEditorContent],
  );

  // Neighbours are prefetched shortly after a document is shown: clicking down
  // a list is the common case, and each click then opens a document that is
  // already loaded. NEIGHBOUR_PREFETCH_DELAY_MS explains the short pause.
  useEffect(() => {
    if (activePage !== "reader") return undefined;
    const timer = window.setTimeout(() => {
      paginationPrefetchPaths.forEach((path) => prefetchLikelyNextDocument(path, "reader-pagination"));
    }, NEIGHBOUR_PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [activePage, paginationPrefetchPaths, prefetchLikelyNextDocument]);

  useEffect(() => {
    if (activePage !== "reader" || !activeDocument) return undefined;
    const activeIndex = openDocumentTabs.findIndex((tab) => tab.path === activeDocument.path);
    if (activeIndex < 0) return undefined;
    const timer = window.setTimeout(() => {
      [openDocumentTabs[activeIndex - 1]?.path, openDocumentTabs[activeIndex + 1]?.path]
        .filter((path): path is string => Boolean(path))
        .forEach((path) => prefetchLikelyNextDocument(path, "adjacent-reader-tab"));
    }, NEIGHBOUR_PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [activeDocument, activePage, openDocumentTabs, prefetchLikelyNextDocument]);

  useEffect(() => {
    if (activePage !== "reader") return;
    visibleLibraryPrefetchPaths.forEach((path) => prefetchDocument(path, "visible", "visible-reader-library"));
  }, [activePage, prefetchDocument, visibleLibraryPrefetchPaths]);

  // Stable identity: becomes a prop of memo(TreeItems) via the source column.
  const prefetchTreeDocument = useCallback(
    (path: string) => prefetchLikelyNextDocument(path, "document-tree-intent"),
    [prefetchLikelyNextDocument],
  );

  return { prefetchDocument, prefetchTreeDocument };
}
