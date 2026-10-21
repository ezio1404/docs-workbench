import type { CompareMode } from "@/lib/api";
import type { AIContextMode, WorkspacePage } from "@/lib/workbench";

export type ReaderUrlPanel = "outline" | "annotations" | "bookmarks" | "library" | "connections";

export type CompactUrlState = {
  page?: WorkspacePage;
  doc?: string;
  panel?: ReaderUrlPanel;
  heading?: string;
  annotation?: string;
  bookmark?: string;
  query?: string;
  searchHit?: SearchHitUrlState;
  compareFiles: string[];
  compareMode?: CompareMode;
  compareLimit?: number;
  syncScroll?: boolean;
  baseSource?: string;
  aiContextMode?: AIContextMode;
};

export type SearchHitMatchKind = "title" | "heading" | "body";

export type SearchHitUrlState = {
  line: number;
  matchKind?: SearchHitMatchKind;
  highlightIndex: number;
};

const MAX_PATH_PARAM_LENGTH = 900;
const MAX_QUERY_PARAM_LENGTH = 160;
const MAX_ID_PARAM_LENGTH = 180;
const MAX_COMPARE_FILES = 12;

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

function expandedParamValues(params: URLSearchParams, keys: string[], maxLength: number) {
  return keys.flatMap((key) =>
    params.getAll(key).flatMap((value) => {
      const clean = bounded(value, maxLength);
      if (!clean) return [];
      if (clean.startsWith("[") && clean.endsWith("]")) {
        try {
          const parsed = JSON.parse(clean);
          if (Array.isArray(parsed)) {
            return parsed
              .map((item) => bounded(typeof item === "string" ? item : "", maxLength))
              .filter(Boolean);
          }
        } catch {
          return [clean];
        }
      }
      return [clean];
    }),
  );
}

function parsePage(value: string | null): WorkspacePage | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "r" || clean === "reader") return "reader";
  if (clean === "c" || clean === "compare") return "compare";
  if (clean === "s" || clean === "search") return "search";
  if (clean === "a" || clean === "ask") return "ask";
  if (clean === "board") return "board";
  return undefined;
}

export function workspacePageFromPath(pathname: string): WorkspacePage | undefined {
  const clean = `/${pathname.trim().replace(/^\/+|\/+$/g, "")}`;
  if (clean === "/reader") return "reader";
  if (clean === "/compare") return "compare";
  if (clean === "/search") return "search";
  if (clean === "/ask") return "ask";
  if (clean === "/board") return "board";
  return undefined;
}

export function workspacePathForPage(page: WorkspacePage) {
  if (page === "compare") return "/compare";
  if (page === "search") return "/search";
  if (page === "ask") return "/ask";
  if (page === "board") return "/board";
  return "/reader";
}

function parsePanel(value: string | null): ReaderUrlPanel | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "o" || clean === "outline") return "outline";
  if (clean === "a" || clean === "annotations") return "annotations";
  if (clean === "b" || clean === "bookmarks") return "bookmarks";
  if (clean === "l" || clean === "library") return "library";
  if (clean === "c" || clean === "connections") return "connections";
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

function parseSearchHitKind(value: string | undefined): SearchHitMatchKind | undefined {
  const clean = (value || "").trim().toLowerCase();
  if (clean === "t" || clean === "title") return "title";
  if (clean === "h" || clean === "heading") return "heading";
  if (clean === "b" || clean === "body") return "body";
  return undefined;
}

function parseSearchHit(value: string | null): SearchHitUrlState | undefined {
  const clean = (value || "").trim();
  if (!clean) return undefined;
  const [linePart, kindPart, highlightPart] = clean.split(":");
  const line = Number(linePart);
  const highlightIndex = highlightPart === undefined || highlightPart === "" ? 0 : Number(highlightPart);
  if (!Number.isInteger(line) || line < 1 || line > 999999) return undefined;
  if (!Number.isInteger(highlightIndex) || highlightIndex < 0 || highlightIndex > 99) return undefined;
  return {
    line,
    matchKind: parseSearchHitKind(kindPart),
    highlightIndex,
  };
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
  const pathPage = workspacePageFromPath(window.location.pathname);
  const compareFiles = unique(
    expandedParamValues(params, ["f", "file"], MAX_PATH_PARAM_LENGTH),
    MAX_COMPARE_FILES,
  );
  return {
    page: pathPage || parsePage(params.get("p") || params.get("page")),
    doc: bounded(params.get("d") || params.get("doc"), MAX_PATH_PARAM_LENGTH) || undefined,
    panel: parsePanel(params.get("r") || params.get("panel")),
    heading: bounded(params.get("h") || params.get("heading"), MAX_ID_PARAM_LENGTH) || undefined,
    annotation: bounded(params.get("an") || params.get("annotation"), MAX_ID_PARAM_LENGTH) || undefined,
    bookmark: bounded(params.get("bm") || params.get("bookmark"), MAX_ID_PARAM_LENGTH) || undefined,
    query: bounded(params.get("q") || params.get("query"), MAX_QUERY_PARAM_LENGTH) || undefined,
    searchHit: parseSearchHit(params.get("sh") || params.get("hit")),
    compareFiles,
    compareMode: parseCompareMode(params.get("m") || params.get("mode")),
    compareLimit: parseCompareLimit(params.get("n") || params.get("limit")),
    syncScroll: parseSyncScroll(params.get("s") || params.get("sync")),
    baseSource: bounded(params.get("bs") || params.get("base"), MAX_ID_PARAM_LENGTH) || undefined,
    aiContextMode: parseAiContextMode(params.get("ctx")),
  };
}
