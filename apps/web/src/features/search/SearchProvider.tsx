import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from "react";

import { markRuntimeMetric, measureRuntimeMetric } from "@/features/performance/runtimeMarks";
import { searchDocs, type SearchDocsOptions, type SearchMatch, type SearchMode, type SearchResultPage } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import type { CurrentSubject } from "@/lib/workbench";

export type SearchScopeMode = "vault" | "folder" | "document" | "saved-set" | "notebook";

// P-g: the picked Notebook, denormalized to what scope needs (paths travel to
// the BE as the existing saved-set lane; "notebook" is an FE-only mode label).
export type SearchNotebookScope = { id: string; name: string; paths: string[] };
export const DEFAULT_SEARCH_LIMIT = 50;
const SEARCH_RESULTS_STALE_TIME_MS = 30 * 1000;

export type SearchRunRequest = {
  vaultId: string;
  query: string;
  options?: SearchDocsOptions;
  fresh?: boolean;
};

type SearchState = {
  query: string;
  searchScopeMode: SearchScopeMode;
  searchScopeSubject: CurrentSubject | null;
  searchNotebook: SearchNotebookScope | null;
  searchResults: SearchMatch[];
  searchTotal: number;
  searchLimit: number;
  searchOffset: number;
  searchSourceFilter: string;
  searchExtensionFilter: string;
  searchKindFilter: string;
  searchMode: SearchMode;
  isSearching: boolean;
};

type SearchAction =
  | { type: "query/changed"; value: string }
  | { type: "scope-mode/changed"; value: SearchScopeMode }
  | { type: "scope/changed"; value: CurrentSubject | null }
  | { type: "notebook/changed"; value: SearchNotebookScope | null }
  | { type: "scope/cleared" }
  | { type: "page/changed"; value: SearchResultPage }
  | { type: "source-filter/changed"; value: string }
  | { type: "extension-filter/changed"; value: string }
  | { type: "kind-filter/changed"; value: string }
  | { type: "mode/changed"; value: SearchMode }
  | { type: "limit/changed"; value: number }
  | { type: "searching/changed"; value: boolean }
  | { type: "search/reset" };

type SearchContextValue = SearchState & {
  clearSearchScope: () => void;
  resetSearch: () => void;
  runSearch: (request: SearchRunRequest) => Promise<SearchResultPage>;
  setIsSearching: (value: boolean) => void;
  setQuery: (value: string) => void;
  setSearchPage: (value: SearchResultPage) => void;
  setSearchSourceFilter: (value: string) => void;
  setSearchExtensionFilter: (value: string) => void;
  setSearchKindFilter: (value: string) => void;
  setSearchMode: (value: SearchMode) => void;
  setSearchLimit: (value: number) => void;
  setSearchScopeMode: (value: SearchScopeMode) => void;
  setSearchScopeSubject: (value: CurrentSubject | null) => void;
  setSearchNotebook: (value: SearchNotebookScope | null) => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);

function createInitialSearchState(initialQuery = ""): SearchState {
  return {
    query: initialQuery,
    searchScopeMode: "vault",
    searchScopeSubject: null,
    searchNotebook: null,
    searchResults: [],
    searchTotal: 0,
    searchLimit: DEFAULT_SEARCH_LIMIT,
    searchOffset: 0,
    searchSourceFilter: "all",
    searchExtensionFilter: "all",
    searchKindFilter: "all",
    searchMode: "fts",
    isSearching: false,
  };
}

function searchQueryFilters(options: SearchDocsOptions = {}) {
  return {
    extension: options.extension || null,
    kind: options.matchKind || null,
    mode: options.mode || "fts",
    limit: options.limit ?? DEFAULT_SEARCH_LIMIT,
    offset: options.offset ?? 0,
    paths: [...(options.paths || [])].sort(),
    scope: options.scope || "vault",
    scopeFolder: options.scopeFolder || null,
    scopePath: options.scopePath || null,
    source: options.source || null,
  };
}

function searchReducer(state: SearchState, action: SearchAction): SearchState {
  switch (action.type) {
    case "query/changed":
      return { ...state, query: action.value };
    case "scope-mode/changed":
      return { ...state, searchScopeMode: action.value };
    case "scope/changed":
      return { ...state, searchScopeSubject: action.value };
    case "notebook/changed":
      return { ...state, searchNotebook: action.value };
    case "scope/cleared":
      return { ...state, searchScopeMode: "vault", searchScopeSubject: null, searchNotebook: null };
    case "page/changed":
      return {
        ...state,
        searchResults: action.value.items,
        searchTotal: action.value.total,
        searchLimit: action.value.limit,
        searchOffset: action.value.offset,
      };
    case "source-filter/changed":
      return { ...state, searchSourceFilter: action.value };
    case "extension-filter/changed":
      return { ...state, searchExtensionFilter: action.value };
    case "kind-filter/changed":
      return { ...state, searchKindFilter: action.value };
    case "mode/changed":
      return { ...state, searchMode: action.value };
    case "limit/changed":
      return { ...state, searchLimit: action.value };
    case "searching/changed":
      return { ...state, isSearching: action.value };
    case "search/reset":
      return {
        ...state,
        searchScopeMode: "vault",
        searchScopeSubject: null,
        searchNotebook: null,
        searchResults: [],
        searchTotal: 0,
        searchOffset: 0,
        searchSourceFilter: "all",
        searchExtensionFilter: "all",
        searchKindFilter: "all",
        searchMode: "fts",
        isSearching: false,
      };
    default:
      return state;
  }
}

export function SearchProvider({
  children,
  initialQuery = "",
}: {
  children: ReactNode;
  initialQuery?: string;
}) {
  const [state, dispatch] = useReducer(searchReducer, initialQuery, createInitialSearchState);
  const queryClient = useQueryClient();

  const runSearch = useCallback(
    async ({ vaultId, query, options = {}, fresh = false }: SearchRunRequest) => {
      const queryKey = qk.search.results(vaultId, query, searchQueryFilters(options));
      markRuntimeMetric("search:request");
      if (fresh) {
        await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
      }
      const page = await queryClient.fetchQuery({
        queryKey,
        queryFn: () => searchDocs(vaultId, query, options),
        staleTime: SEARCH_RESULTS_STALE_TIME_MS,
      });
      if (page.items.length > 0) {
        markRuntimeMetric("search:firstResult");
        measureRuntimeMetric("search:timeToFirstHit", "search:request", "search:firstResult");
      }
      dispatch({ type: "page/changed", value: page });
      return page;
    },
    [queryClient],
  );

  const value = useMemo<SearchContextValue>(
    () => ({
      ...state,
      clearSearchScope: () => dispatch({ type: "scope/cleared" }),
      resetSearch: () => dispatch({ type: "search/reset" }),
      runSearch,
      setIsSearching: (value) => dispatch({ type: "searching/changed", value }),
      setQuery: (value) => dispatch({ type: "query/changed", value }),
      setSearchPage: (value) => dispatch({ type: "page/changed", value }),
      setSearchSourceFilter: (value) => dispatch({ type: "source-filter/changed", value }),
      setSearchExtensionFilter: (value) => dispatch({ type: "extension-filter/changed", value }),
      setSearchKindFilter: (value) => dispatch({ type: "kind-filter/changed", value }),
      setSearchMode: (value) => dispatch({ type: "mode/changed", value }),
      setSearchLimit: (value) => dispatch({ type: "limit/changed", value }),
      setSearchScopeMode: (value) => dispatch({ type: "scope-mode/changed", value }),
      setSearchScopeSubject: (value) => dispatch({ type: "scope/changed", value }),
      setSearchNotebook: (value) => dispatch({ type: "notebook/changed", value }),
    }),
    [runSearch, state],
  );

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch() {
  const context = useContext(SearchContext);
  if (!context) {
    throw new Error("useSearch must be used inside SearchProvider");
  }
  return context;
}
