import type { CompareMode } from "@/lib/api";
import type { AIContextMode, WorkspacePage } from "@/lib/workbench";

export type ReaderUrlPanel = "outline" | "annotations" | "bookmarks" | "library";

export type CompactUrlState = {
  page?: WorkspacePage;
  doc?: string;
  panel?: ReaderUrlPanel;
  heading?: string;
  annotation?: string;
  bookmark?: string;
  query?: string;
  compareFiles: string[];
  compareMode?: CompareMode;
  compareLimit?: number;
  syncScroll?: boolean;
  baseSource?: string;
  aiContextMode?: AIContextMode;
};

export type CompactUrlBuildState = {
  page: WorkspacePage;
  doc?: string | null;
  panel: ReaderUrlPanel;
  heading?: string | null;
  annotation?: string | null;
  bookmark?: string | null;
  query?: string;
  compareFiles: string[];
  compareMode: CompareMode;
  compareLimit: number;
  syncScroll: boolean;
  baseSource?: string;
  aiContextMode: AIContextMode;
};

const URL_TEXT_LIMIT = 1800;
const MAX_PATH_PARAM_LENGTH = 900;
const MAX_QUERY_PARAM_LENGTH = 160;
const MAX_ID_PARAM_LENGTH = 180;
const MAX_COMPARE_FILES = 12;

const PAGE_TO_PARAM: Record<WorkspacePage, string> = {
  reader: "r",
  compare: "c",
  search: "s",
  ask: "a",
};

const PANEL_TO_PARAM: Record<ReaderUrlPanel, string> = {
  outline: "o",
  annotations: "a",
  bookmarks: "b",
  library: "l",
};

const MODE_TO_PARAM: Record<CompareMode, string> = {
  "side-by-side": "s",
  headings: "h",
  diff: "d",
  tables: "t",
};

function bounded(value: string | null | undefined, maxLength: number) {
  const clean = (value || "").trim();
  return clean.length > maxLength ? "" : clean;
}

function unique(values: string[], limit = Number.POSITIVE_INFINITY) {
  const seen = new Set<string>();
  return values
    .filter((value) => {
      const clean = value.trim();
      if (!clean || seen.has(clean)) return false;
      seen.add(clean);
      return true;
    })
    .slice(0, limit);
}

function parsePage(value: string | null): WorkspacePage | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "r" || clean === "reader") return "reader";
  if (clean === "c" || clean === "compare") return "compare";
  if (clean === "s" || clean === "search") return "search";
  if (clean === "a" || clean === "ask") return "ask";
  return undefined;
}

function parsePanel(value: string | null): ReaderUrlPanel | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "o" || clean === "outline") return "outline";
  if (clean === "a" || clean === "annotations") return "annotations";
  if (clean === "b" || clean === "bookmarks") return "bookmarks";
  if (clean === "l" || clean === "library") return "library";
  return undefined;
}

function parseCompareMode(value: string | null): CompareMode | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "s" || clean === "side-by-side") return "side-by-side";
  if (clean === "h" || clean === "headings") return "headings";
  if (clean === "d" || clean === "diff") return "diff";
  if (clean === "t" || clean === "tables") return "tables";
  return undefined;
}

function parseAiContextMode(value: string | null): AIContextMode | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "r" || clean === "reader") return "reader";
  if (clean === "c" || clean === "compare") return "compare";
  return undefined;
}

function parseSyncScroll(value: string | null): boolean | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (!clean) return undefined;
  if (["0", "false", "off", "no"].includes(clean)) return false;
  if (["1", "true", "on", "yes"].includes(clean)) return true;
  return undefined;
}

function parseCompareLimit(value: string | null): number | undefined {
  const parsed = Number((value || "").trim());
  if (!Number.isFinite(parsed)) return undefined;
  return Math.max(2, Math.min(12, Math.round(parsed)));
}

export function readCompactUrlState(): CompactUrlState {
  if (typeof window === "undefined") return { compareFiles: [] };
  const params = new URLSearchParams(window.location.search);
  const compareFiles = unique(
    [...params.getAll("f"), ...params.getAll("file")]
      .map((value) => bounded(value, MAX_PATH_PARAM_LENGTH))
      .filter(Boolean),
    MAX_COMPARE_FILES,
  );
  return {
    page: parsePage(params.get("p") || params.get("page")),
    doc: bounded(params.get("d") || params.get("doc"), MAX_PATH_PARAM_LENGTH) || undefined,
    panel: parsePanel(params.get("r") || params.get("panel")),
    heading: bounded(params.get("h") || params.get("heading"), MAX_ID_PARAM_LENGTH) || undefined,
    annotation: bounded(params.get("an") || params.get("annotation"), MAX_ID_PARAM_LENGTH) || undefined,
    bookmark: bounded(params.get("bm") || params.get("bookmark"), MAX_ID_PARAM_LENGTH) || undefined,
    query: bounded(params.get("q") || params.get("query"), MAX_QUERY_PARAM_LENGTH) || undefined,
    compareFiles,
    compareMode: parseCompareMode(params.get("m") || params.get("mode")),
    compareLimit: parseCompareLimit(params.get("n") || params.get("limit")),
    syncScroll: parseSyncScroll(params.get("s") || params.get("sync")),
    baseSource: bounded(params.get("bs") || params.get("base"), MAX_ID_PARAM_LENGTH) || undefined,
    aiContextMode: parseAiContextMode(params.get("ctx")),
  };
}

function appendBoundedParam(params: URLSearchParams, key: string, value: string | null | undefined, maxLength: number) {
  const clean = bounded(value, maxLength);
  if (clean) params.set(key, clean);
}

function browserUrl(params: URLSearchParams) {
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
}

function fitBrowserUrl(params: URLSearchParams) {
  const compact = new URLSearchParams(params);
  const dropOrder = ["an", "bm", "h", "q", "r", "bs", "ctx", "m", "s", "n", "f", "d", "p"];
  for (const key of dropOrder) {
    const nextUrl = browserUrl(compact);
    if (nextUrl.length <= URL_TEXT_LIMIT) return nextUrl;
    compact.delete(key);
  }
  return window.location.pathname + window.location.hash;
}

export function compactBrowserUrl(state: CompactUrlBuildState) {
  const params = new URLSearchParams();
  if (state.page !== "reader") {
    params.set("p", PAGE_TO_PARAM[state.page]);
  }

  const shouldCarryDoc = state.page === "reader" || state.page === "ask" || (state.page === "compare" && state.compareFiles.length === 0);
  if (shouldCarryDoc) {
    appendBoundedParam(params, "d", state.doc, MAX_PATH_PARAM_LENGTH);
  }

  if (state.page === "reader") {
    if (state.panel !== "outline") params.set("r", PANEL_TO_PARAM[state.panel]);
    appendBoundedParam(params, "h", state.heading, MAX_ID_PARAM_LENGTH);
    appendBoundedParam(params, "an", state.annotation, MAX_ID_PARAM_LENGTH);
    appendBoundedParam(params, "bm", state.bookmark, MAX_ID_PARAM_LENGTH);
  }

  if (state.page === "search") {
    appendBoundedParam(params, "q", state.query, MAX_QUERY_PARAM_LENGTH);
  }

  if (state.page === "compare") {
    unique(state.compareFiles, MAX_COMPARE_FILES).forEach((path) => {
      const clean = bounded(path, MAX_PATH_PARAM_LENGTH);
      if (clean) params.append("f", clean);
    });
    appendBoundedParam(params, "bs", state.baseSource, MAX_ID_PARAM_LENGTH);
    if (state.compareMode !== "side-by-side") params.set("m", MODE_TO_PARAM[state.compareMode]);
    if (!state.syncScroll) params.set("s", "0");
    if (state.compareLimit !== 3) params.set("n", String(state.compareLimit));
  }

  if (state.page === "ask" && state.aiContextMode !== "reader") {
    params.set("ctx", "c");
  }

  return fitBrowserUrl(params);
}
