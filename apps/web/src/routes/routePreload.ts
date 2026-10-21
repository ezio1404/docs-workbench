import type { DocumentSummary } from "@/lib/api";
import { isTextContextDocument, type AIContextMode, type WorkspacePage } from "@/lib/workbench";
import {
  buildAskSearch,
  buildCompareSearch,
  buildReaderSearch,
  buildSearchSearch,
  type CompareSearchBuildState,
} from "@/features/url-state/routeSearchBuilders";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export type RoutePreloadTarget = {
  search?: CompactRouteSearch;
  to: "/reader" | "/search" | "/compare" | "/ask" | "/board";
};

export type ReaderDocumentPreloadTarget = {
  prefetchBody: boolean;
  route: RoutePreloadTarget;
};

export type WorkspaceRoutePreloadOptions = {
  aiContextMode?: AIContextMode;
  compare?: CompareSearchBuildState;
  doc?: string | null;
  query?: string | null;
};

export function routePreloadTargetForWorkspace(
  page: WorkspacePage,
  options: WorkspaceRoutePreloadOptions = {},
): RoutePreloadTarget {
  if (page === "search") {
    return { to: "/search", search: buildSearchSearch({ query: options.query }) };
  }
  if (page === "compare") {
    return {
      to: "/compare",
      search: options.compare
        ? buildCompareSearch(options.compare)
        : buildCompareSearch({
            compareFiles: [],
            compareLimit: 3,
            compareMode: "side-by-side",
            doc: options.doc,
            syncScroll: true,
          }),
    };
  }
  if (page === "board") return { to: "/board" };
  if (page === "ask") {
    return {
      to: "/ask",
      search: buildAskSearch({
        aiContextMode: options.aiContextMode || "reader",
        doc: options.doc,
      }),
    };
  }
  return {
    to: "/reader",
    search: buildReaderSearch({ doc: options.doc, panel: "outline" }),
  };
}

export function routePreloadTargetForReaderDocument(
  document: DocumentSummary | undefined,
): ReaderDocumentPreloadTarget | null {
  if (!document) return null;
  return {
    prefetchBody: isTextContextDocument(document),
    route: routePreloadTargetForWorkspace("reader", { doc: document.path }),
  };
}

export function runRoutePreload(
  preloadRoute: (target: RoutePreloadTarget) => Promise<unknown>,
  target: RoutePreloadTarget | null,
) {
  if (!target) return;
  void preloadRoute(target).catch(() => undefined);
}
