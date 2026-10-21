import { workspacePathForPage } from "@/lib/urlState";
import type { WorkspacePage } from "@/lib/workbench";

export type CompactRouteSearch = Partial<Record<string, string | string[]>>;

const stringKeys = new Set([
  "an",
  "annotation",
  "base",
  "bm",
  "bookmark",
  "bs",
  "ctx",
  "d",
  "doc",
  "h",
  "heading",
  "hit",
  "limit",
  "m",
  "mode",
  "n",
  "page",
  "panel",
  "p",
  "q",
  "query",
  "r",
  "s",
  "sh",
  "sync",
]);

const stringArrayKeys = new Set(["f", "file"]);

function pageFromParam(value: unknown): WorkspacePage | undefined {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (clean === "r" || clean === "reader") return "reader";
  if (clean === "c" || clean === "compare") return "compare";
  if (clean === "s" || clean === "search") return "search";
  if (clean === "a" || clean === "ask") return "ask";
  if (clean === "board") return "board";
  return undefined;
}

export function pageFromRouteSearch(search: CompactRouteSearch): WorkspacePage {
  return pageFromParam(search.p || search.page) || "reader";
}

export function pathFromRouteSearch(search: CompactRouteSearch) {
  return workspacePathForPage(pageFromRouteSearch(search));
}

export function validateCompactRouteSearch(search: Record<string, unknown>): CompactRouteSearch {
  const clean: CompactRouteSearch = {};
  for (const [key, value] of Object.entries(search)) {
    if (stringKeys.has(key) && typeof value === "string") {
      clean[key] = value;
    } else if (stringArrayKeys.has(key)) {
      if (typeof value === "string") {
        clean[key] = value;
      } else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
        clean[key] = value;
      }
    }
  }
  return clean;
}

export function parseCompactRouteSearch(searchStr: string): CompactRouteSearch {
  const params = new URLSearchParams(searchStr.startsWith("?") ? searchStr.slice(1) : searchStr);
  const search: CompactRouteSearch = {};
  params.forEach((value, key) => {
    const previous = search[key];
    if (previous === undefined) {
      search[key] = value;
    } else if (Array.isArray(previous)) {
      previous.push(value);
    } else {
      search[key] = [previous, value];
    }
  });
  return search;
}

export function stringifyCompactRouteSearch(search: Record<string, unknown>) {
  const params = new URLSearchParams();
  Object.entries(search).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && item !== "") {
          params.append(key, String(item));
        }
      });
      return;
    }
    params.set(key, String(value));
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}
