import type { ReaderPerfEvent, ReaderPerfKind } from "@/features/reader-cache/readerPerf";

const STORAGE_KEY = "docs-workbench.reader-perf.v1";
const MAX_EVENTS = 1000;

type ReaderPerfStore = {
  events: ReaderPerfEvent[];
  startedAt: string;
  version: 1;
};

type NumericSummary = {
  count: number;
  max: number | null;
  p50: number | null;
  p95: number | null;
};

type PrefetchReasonSummary = {
  cancelled: number;
  completed: number;
  hits: number;
  waste: number;
  wasteRate: number | null;
};

export type ReaderPerfSummary = {
  countsByKind: Partial<Record<ReaderPerfKind, number>>;
  eventCount: number;
  generatedAt: string;
  measurements: {
    clickToDocumentPaint: NumericSummary;
    coldDocumentFirstPaint: NumericSummary;
    highlightRepaint: NumericSummary;
    markdownDomCommit: NumericSummary;
    markdownRender: NumericSummary;
    marksHydration: NumericSummary;
    swrDocumentRepaint: NumericSummary;
    warmCacheDocumentPaint: NumericSummary;
  };
  prefetch: {
    cancelled: number;
    byReason: Record<string, PrefetchReasonSummary>;
    completed: number;
    hits: number;
    waste: number;
    wasteRate: number | null;
  };
  sidecarHydrationErrors: number;
  sidecarHydrationStarted: number;
  swr: {
    notModified: number;
    revalidated: number;
  };
};

type ReaderPerfInspector = {
  clear: () => void;
  exportJson: () => string;
  snapshot: () => ReaderPerfEvent[];
  summary: () => ReaderPerfSummary;
};

declare global {
  interface Window {
    __docsWorkbenchReaderPerfInstalled?: boolean;
    docsWorkbenchReaderPerf?: ReaderPerfInspector;
  }
}

function emptyStore(): ReaderPerfStore {
  return {
    events: [],
    startedAt: new Date().toISOString(),
    version: 1,
  };
}

function readStore(): ReaderPerfStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<ReaderPerfStore>;
    if (parsed.version !== 1 || !Array.isArray(parsed.events)) return emptyStore();
    return {
      events: parsed.events.filter(isReaderPerfEvent).slice(-MAX_EVENTS),
      startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : new Date().toISOString(),
      version: 1,
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: ReaderPerfStore) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...store, events: store.events.slice(-MAX_EVENTS) }));
  } catch {
    // Metrics are helpful but not critical to reader behavior.
  }
}

function isReaderPerfEvent(value: unknown): value is ReaderPerfEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Partial<ReaderPerfEvent>;
  return typeof event.kind === "string" && typeof event.at === "number";
}

function percentile(values: number[], p: number) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

function numericSummary(values: number[]): NumericSummary {
  if (values.length === 0) return { count: 0, max: null, p50: null, p95: null };
  return {
    count: values.length,
    max: Math.max(...values),
    p50: percentile(values, 50),
    p95: percentile(values, 95),
  };
}

function valuesFor(events: ReaderPerfEvent[], kind: ReaderPerfKind, reason?: string) {
  return events
    .filter((event) => event.kind === kind && typeof event.value === "number" && (!reason || event.reason === reason))
    .map((event) => event.value as number);
}

function countFor(events: ReaderPerfEvent[], kind: ReaderPerfKind) {
  return events.filter((event) => event.kind === kind).length;
}

function reasonFor(event: ReaderPerfEvent) {
  return event.reason?.trim() || "unknown";
}

function prefetchByReason(events: ReaderPerfEvent[]): Record<string, PrefetchReasonSummary> {
  const byReason: Record<string, PrefetchReasonSummary> = {};
  const entryFor = (reason: string) => {
    byReason[reason] ||= {
      cancelled: 0,
      completed: 0,
      hits: 0,
      waste: 0,
      wasteRate: null,
    };
    return byReason[reason];
  };

  events.forEach((event) => {
    if (event.kind !== "prefetch_cancelled" && event.kind !== "prefetch_hit" && event.kind !== "prefetch_waste") return;
    const entry = entryFor(reasonFor(event));
    if (event.kind === "prefetch_cancelled") entry.cancelled += 1;
    if (event.kind === "prefetch_hit") entry.hits += 1;
    if (event.kind === "prefetch_waste") entry.waste += 1;
  });

  Object.values(byReason).forEach((entry) => {
    entry.completed = entry.hits + entry.waste;
    entry.wasteRate = entry.completed > 0 ? entry.waste / entry.completed : null;
  });

  return byReason;
}

export function summarizeReaderPerf(events: ReaderPerfEvent[]): ReaderPerfSummary {
  const countsByKind = events.reduce<Partial<Record<ReaderPerfKind, number>>>((counts, event) => {
    counts[event.kind] = (counts[event.kind] || 0) + 1;
    return counts;
  }, {});
  const prefetchHits = countFor(events, "prefetch_hit");
  const prefetchWaste = countFor(events, "prefetch_waste");
  const prefetchCompleted = prefetchHits + prefetchWaste;
  const prefetchCancelled = countFor(events, "prefetch_cancelled");

  return {
    countsByKind,
    eventCount: events.length,
    generatedAt: new Date().toISOString(),
    measurements: {
      clickToDocumentPaint: numericSummary(valuesFor(events, "click_to_document_paint_ms")),
      coldDocumentFirstPaint: numericSummary(valuesFor(events, "click_to_document_paint_ms", "read")),
      highlightRepaint: numericSummary(valuesFor(events, "highlight_repaint_ms")),
      markdownDomCommit: numericSummary(valuesFor(events, "markdown_dom_commit_ms")),
      markdownRender: numericSummary(valuesFor(events, "markdown_render_ms")),
      marksHydration: numericSummary(valuesFor(events, "marks_hydration_ms")),
      swrDocumentRepaint: numericSummary(valuesFor(events, "click_to_document_paint_ms", "swr")),
      warmCacheDocumentPaint: numericSummary(valuesFor(events, "click_to_document_paint_ms", "cache")),
    },
    prefetch: {
      cancelled: prefetchCancelled,
      byReason: prefetchByReason(events),
      completed: prefetchCompleted,
      hits: prefetchHits,
      waste: prefetchWaste,
      wasteRate: prefetchCompleted > 0 ? prefetchWaste / prefetchCompleted : null,
    },
    sidecarHydrationErrors: countFor(events, "sidecar_hydration_error"),
    sidecarHydrationStarted: countFor(events, "sidecar_hydration_started"),
    swr: {
      notModified: countFor(events, "swr_not_modified"),
      revalidated: countFor(events, "swr_revalidated"),
    },
  };
}

// In-memory copy, loaded once and flushed to localStorage off the click path.
// Before, every event parsed and re-stringified up to 1000 events synchronously.
// ponytail: last-writer-wins across browser tabs (each keeps its own buffer); merge on flush if multi-tab metrics matter.
const FLUSH_DELAY_MS = 1000;
let memoryStore: ReaderPerfStore | null = null;
let flushTimer: number | undefined;

function currentStore() {
  return (memoryStore ??= readStore());
}

function flushStore() {
  window.clearTimeout(flushTimer);
  flushTimer = undefined;
  if (memoryStore) writeStore(memoryStore);
}

export function installReaderPerfCollector() {
  if (typeof window === "undefined" || window.__docsWorkbenchReaderPerfInstalled) return;
  window.__docsWorkbenchReaderPerfInstalled = true;

  const inspector: ReaderPerfInspector = {
    clear: () => {
      memoryStore = emptyStore();
      flushStore();
    },
    exportJson: () => JSON.stringify(currentStore(), null, 2),
    snapshot: () => [...currentStore().events],
    summary: () => summarizeReaderPerf(currentStore().events),
  };

  window.docsWorkbenchReaderPerf = inspector;
  window.addEventListener("reader-perf", (event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    if (!isReaderPerfEvent(detail)) return;
    const { events } = currentStore();
    events.push(detail);
    if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
    flushTimer ??= window.setTimeout(flushStore, FLUSH_DELAY_MS);
  });
  window.addEventListener("pagehide", flushStore);
}
