export type ReaderPerfKind =
  | "aborted_request"
  | "cache_hit"
  | "click_to_document_paint_ms"
  | "highlight_repaint_ms"
  | "markdown_dom_commit_ms"
  | "markdown_render_ms"
  | "marks_hydration_ms"
  | "prefetch_cancelled"
  | "prefetch_hit"
  | "prefetch_waste"
  | "sidecar_hydration_started"
  | "sidecar_hydration_error"
  | "stale_response_ignored"
  | "swr_not_modified"
  | "swr_revalidated";

export type ReaderPerfDetail = {
  cause?: string;
  kind: ReaderPerfKind;
  path?: string;
  resource?: string;
  value?: number;
  vaultId?: string;
  reason?: string;
};

export type ReaderPerfEvent = ReaderPerfDetail & {
  at: number;
};

export function emitReaderPerf(detail: ReaderPerfDetail) {
  if (typeof window === "undefined") return;
  const payload = { ...detail, at: performance.now() };
  window.dispatchEvent(new CustomEvent("reader-perf", { detail: payload }));
  if (import.meta.env.DEV) {
    console.debug("[reader-perf]", payload);
  }
}
