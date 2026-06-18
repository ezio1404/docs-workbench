import type { CompareMode } from "@/lib/api";
import type { ReaderUrlPanel, SearchHitUrlState } from "@/lib/urlState";
import type { AIContextMode } from "@/lib/workbench";
import type { CompactRouteSearch } from "@/routes/searchValidators";

const MAX_PATH_PARAM_LENGTH = 900;
const MAX_QUERY_PARAM_LENGTH = 160;
const MAX_ID_PARAM_LENGTH = 180;
const MAX_COMPARE_FILES = 12;

const PANEL_TO_PARAM: Record<ReaderUrlPanel, string> = {
  outline: "o",
  annotations: "a",
  bookmarks: "b",
  library: "l",
  connections: "c",
};

const MODE_TO_PARAM: Record<CompareMode, string> = {
  "side-by-side": "s",
  headings: "h",
  diff: "d",
  tables: "t",
};

export type ReaderSearchBuildState = {
  annotation?: string | null;
  bookmark?: string | null;
  doc?: string | null;
  heading?: string | null;
  panel: ReaderUrlPanel;
  query?: string | null;
  searchHit?: SearchHitUrlState | null;
};

export type CompareSearchBuildState = {
  baseSource?: string | null;
  compareFiles: string[];
  compareLimit: number;
  compareMode: CompareMode;
  doc?: string | null;
  syncScroll: boolean;
};

export type SearchSearchBuildState = {
  query?: string | null;
};

export type AskSearchBuildState = {
  aiContextMode: AIContextMode;
  doc?: string | null;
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

function setCompactParam(search: CompactRouteSearch, key: string, value: string | null | undefined, maxLength: number) {
  const clean = bounded(value, maxLength);
  if (clean) search[key] = clean;
}

function searchHitKindParam(value: SearchHitUrlState["matchKind"] | undefined) {
  if (value === "title") return "t";
  if (value === "heading") return "h";
  if (value === "body") return "b";
  return "";
}

function searchHitParam(value: SearchHitUrlState | null | undefined) {
  if (!value || !Number.isInteger(value.line) || value.line < 1) return "";
  const kind = searchHitKindParam(value.matchKind);
  const index = Math.max(0, Math.min(99, Math.round(value.highlightIndex || 0)));
  return `${value.line}:${kind}:${index}`;
}

function aiContextModeParam(value: AIContextMode) {
  return value === "compare" ? "c" : "r";
}

function shallowValueEqual(left: string | string[], right: string | string[]) {
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }
  return left === right;
}

export function compactRouteSearchEqual(left: CompactRouteSearch, right: CompactRouteSearch) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => {
    const leftValue = left[key];
    const rightValue = right[key];
    if (leftValue === undefined || rightValue === undefined) return leftValue === rightValue;
    return shallowValueEqual(leftValue, rightValue);
  });
}

export function buildReaderSearch(state: ReaderSearchBuildState): CompactRouteSearch {
  const search: CompactRouteSearch = {};
  setCompactParam(search, "d", state.doc, MAX_PATH_PARAM_LENGTH);
  if (state.panel !== "outline") search.r = PANEL_TO_PARAM[state.panel];
  setCompactParam(search, "h", state.heading, MAX_ID_PARAM_LENGTH);
  setCompactParam(search, "an", state.annotation, MAX_ID_PARAM_LENGTH);
  setCompactParam(search, "bm", state.bookmark, MAX_ID_PARAM_LENGTH);
  const query = bounded(state.query, MAX_QUERY_PARAM_LENGTH);
  if (state.searchHit && query) {
    search.q = query;
    setCompactParam(search, "sh", searchHitParam(state.searchHit), MAX_ID_PARAM_LENGTH);
  }
  return search;
}

export function buildCompareSearch(state: CompareSearchBuildState): CompactRouteSearch {
  const search: CompactRouteSearch = {};
  const compareFiles = unique(state.compareFiles, MAX_COMPARE_FILES)
    .map((path) => bounded(path, MAX_PATH_PARAM_LENGTH))
    .filter(Boolean);
  if (compareFiles.length > 0) {
    search.f = compareFiles;
  } else {
    setCompactParam(search, "d", state.doc, MAX_PATH_PARAM_LENGTH);
  }
  setCompactParam(search, "bs", state.baseSource, MAX_ID_PARAM_LENGTH);
  if (state.compareMode !== "side-by-side") search.m = MODE_TO_PARAM[state.compareMode];
  if (!state.syncScroll) search.s = "0";
  if (state.compareLimit !== 3) search.n = String(state.compareLimit);
  return search;
}

export function buildSearchSearch(state: SearchSearchBuildState): CompactRouteSearch {
  const search: CompactRouteSearch = {};
  setCompactParam(search, "q", state.query, MAX_QUERY_PARAM_LENGTH);
  return search;
}

export function buildAskSearch(state: AskSearchBuildState): CompactRouteSearch {
  const search: CompactRouteSearch = {};
  setCompactParam(search, "d", state.doc, MAX_PATH_PARAM_LENGTH);
  if (state.aiContextMode !== "reader") search.ctx = aiContextModeParam(state.aiContextMode);
  return search;
}
