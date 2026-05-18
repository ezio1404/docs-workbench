import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";

import type { SearchMatch } from "@/lib/api";
import type { CurrentSubject } from "@/lib/workbench";

type SearchState = {
  query: string;
  searchScopeSubject: CurrentSubject | null;
  searchResults: SearchMatch[];
  isSearching: boolean;
};

type SearchAction =
  | { type: "query/changed"; value: string }
  | { type: "scope/changed"; value: CurrentSubject | null }
  | { type: "results/changed"; value: SearchMatch[] }
  | { type: "searching/changed"; value: boolean }
  | { type: "search/reset" };

type SearchContextValue = SearchState & {
  clearSearchScope: () => void;
  resetSearch: () => void;
  setIsSearching: (value: boolean) => void;
  setQuery: (value: string) => void;
  setSearchResults: (value: SearchMatch[]) => void;
  setSearchScopeSubject: (value: CurrentSubject | null) => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);

function createInitialSearchState(initialQuery = ""): SearchState {
  return {
    query: initialQuery,
    searchScopeSubject: null,
    searchResults: [],
    isSearching: false,
  };
}

function searchReducer(state: SearchState, action: SearchAction): SearchState {
  switch (action.type) {
    case "query/changed":
      return { ...state, query: action.value };
    case "scope/changed":
      return { ...state, searchScopeSubject: action.value };
    case "results/changed":
      return { ...state, searchResults: action.value };
    case "searching/changed":
      return { ...state, isSearching: action.value };
    case "search/reset":
      return { ...state, searchScopeSubject: null, searchResults: [], isSearching: false };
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

  const value = useMemo<SearchContextValue>(
    () => ({
      ...state,
      clearSearchScope: () => dispatch({ type: "scope/changed", value: null }),
      resetSearch: () => dispatch({ type: "search/reset" }),
      setIsSearching: (value) => dispatch({ type: "searching/changed", value }),
      setQuery: (value) => dispatch({ type: "query/changed", value }),
      setSearchResults: (value) => dispatch({ type: "results/changed", value }),
      setSearchScopeSubject: (value) => dispatch({ type: "scope/changed", value }),
    }),
    [state],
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
