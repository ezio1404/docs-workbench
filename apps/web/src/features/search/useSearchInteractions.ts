import { type RefObject } from "react";

import type { ReaderSearchHighlight } from "@/components/ReaderWorkspace";
import { headingDomId, headingKey } from "@/lib/markdown/shared";
import type { DocumentSummary, ReadResult, SearchDocsOptions, SearchMatch, SearchMode } from "@/lib/api";
import type { WorkspacePage } from "@/lib/workbench";
import { isAbortLikeError } from "@/features/reader/readerErrors";
import { useReader } from "@/features/reader/ReaderProvider";
import { useSearch, type SearchNotebookScope, type SearchScopeMode } from "@/features/search/SearchProvider";
import {
  headingFromSearchMatch,
  readerSearchHighlightFromMatch,
  type SearchRunOptions,
} from "@/features/search/searchHelpers";
import { useVault } from "@/features/vault/VaultProvider";
import { subjectFromDocument } from "@/features/workspace/handoffs";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";

export type UseSearchInteractionsBindings = {
  readerScrollRef: RefObject<HTMLElement | null>;
  setActiveSearchHighlight: (next: ReaderSearchHighlight | null) => void;
  setError: (message: string) => void;
  openDocument: (
    path: string,
    selectedVaultId?: string,
    options?: { documentSummary?: DocumentSummary; originPage?: WorkspacePage },
  ) => Promise<ReadResult>;
  searchSavedSetPaths: string[];
};

export type SearchInteractions = {
  handleSearch: (options?: SearchRunOptions) => Promise<void>;
  handleSearchScopeModeChange: (mode: SearchScopeMode) => void;
  handleNotebookScopeChange: (notebook: SearchNotebookScope) => void;
  handleClearSearchScope: () => void;
  handleSearchSourceFilterChange: (value: string) => void;
  handleSearchExtensionFilterChange: (value: string) => void;
  handleSearchKindFilterChange: (value: string) => void;
  handleSearchModeChange: (value: SearchMode) => void;
  handleSearchLimitChange: (value: number) => void;
  scrollToSearchMatch: (document: ReadResult, match: SearchMatch) => void;
  openSearchMatch: (match: SearchMatch) => Promise<void>;
};

export function useSearchInteractions(bindings: UseSearchInteractionsBindings): SearchInteractions {
  const {
    readerScrollRef,
    setActiveSearchHighlight,
    setError,
    openDocument,
    searchSavedSetPaths,
  } = bindings;
  const {
    query,
    runSearch,
    setIsSearching,
    searchScopeMode,
    searchScopeSubject,
    searchNotebook,
    setSearchNotebook,
    setSearchScopeMode,
    setSearchSourceFilter,
    setSearchExtensionFilter,
    setSearchKindFilter,
    setSearchMode,
    setSearchLimit,
    searchSourceFilter,
    searchExtensionFilter,
    searchKindFilter,
    searchMode,
    searchLimit,
    clearSearchScope,
  } = useSearch();
  const { vaultId } = useVault();
  const { activatePage, activatePageFromHandoff, setCurrentSubject } = useWorkspace();
  const { activeDocument, setActiveHeadingKey } = useReader();

  const handleSearch = async (options: SearchRunOptions = {}) => {
    const nextQuery = options.query ?? query;
    if (!nextQuery.trim() || !vaultId) return;
    const nextScopeMode = options.scopeMode || searchScopeMode;
    const nextScopeSubject = options.scopeSubject === undefined ? searchScopeSubject : options.scopeSubject;
    const nextSavedSetPaths = options.savedSetPaths || searchSavedSetPaths;
    const nextLimit = options.limit || searchLimit;
    const nextOffset = options.offset ?? 0;
    const nextSourceFilter = options.sourceFilter ?? searchSourceFilter;
    const nextExtensionFilter = options.extensionFilter ?? searchExtensionFilter;
    const nextKindFilter = options.kindFilter ?? searchKindFilter;
    const nextMode = options.mode ?? searchMode;
    const searchOptions: SearchDocsOptions = {
      limit: nextLimit,
      offset: nextOffset,
      // "notebook" is an FE-only mode; the wire contract stays saved-set+paths.
      scope: nextScopeMode === "notebook" ? "saved-set" : nextScopeMode,
      source: nextSourceFilter,
      extension: nextExtensionFilter,
      matchKind: nextKindFilter,
      mode: nextMode,
    };
    if (nextScopeMode === "document") {
      searchOptions.scopePath = nextScopeSubject?.path || null;
    } else if (nextScopeMode === "folder") {
      searchOptions.scopeFolder = nextScopeSubject?.folder || null;
    } else if (nextScopeMode === "saved-set") {
      searchOptions.paths = nextSavedSetPaths;
    } else if (nextScopeMode === "notebook") {
      // P-g: "notebook" is an FE-only mode — the BE contract stays saved-set+paths.
      const nextNotebook = options.notebook === undefined ? searchNotebook : options.notebook;
      searchOptions.scope = "saved-set";
      searchOptions.paths = nextNotebook?.paths || [];
    }

    setError("");
    setActiveSearchHighlight(null);
    setIsSearching(true);
    if (options.activatePage !== false) {
      activatePage("search");
    }
    try {
      await runSearch({
        vaultId,
        query: nextQuery,
        options: searchOptions,
        fresh: options.fresh ?? options.offset === undefined,
      });
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Search failed");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchScopeModeChange = (mode: SearchScopeMode) => {
    setSearchScopeMode(mode);
    void handleSearch({ scopeMode: mode, offset: 0 });
  };

  // Passes the picked notebook straight into the run — provider state updates
  // in the same tick would be stale inside handleSearch's closure.
  const handleNotebookScopeChange = (notebook: SearchNotebookScope) => {
    setSearchNotebook(notebook);
    setSearchScopeMode("notebook");
    void handleSearch({ scopeMode: "notebook", notebook, offset: 0 });
  };

  const handleClearSearchScope = () => {
    clearSearchScope();
    void handleSearch({ scopeMode: "vault", scopeSubject: null, offset: 0 });
  };

  const handleSearchSourceFilterChange = (value: string) => {
    setSearchSourceFilter(value);
    void handleSearch({ sourceFilter: value, offset: 0 });
  };

  const handleSearchExtensionFilterChange = (value: string) => {
    setSearchExtensionFilter(value);
    void handleSearch({ extensionFilter: value, offset: 0 });
  };

  const handleSearchKindFilterChange = (value: string) => {
    setSearchKindFilter(value);
    void handleSearch({ kindFilter: value, offset: 0 });
  };

  const handleSearchModeChange = (value: SearchMode) => {
    setSearchMode(value);
    void handleSearch({ mode: value, offset: 0 });
  };

  const handleSearchLimitChange = (value: number) => {
    setSearchLimit(value);
    void handleSearch({ limit: value, offset: 0 });
  };

  const scrollToSearchMatch = (document: ReadResult, match: SearchMatch) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const targetHeading = match.heading_slug
          ? document.headings.find((heading) => heading.slug === match.heading_slug)
          : match.heading_line
            ? document.headings.find((heading) => heading.line === match.heading_line)
            : null;
        if (targetHeading) {
          setActiveHeadingKey(headingKey(targetHeading));
          readerScrollRef.current
            ?.querySelector<HTMLElement>(`#${headingDomId(targetHeading)}`)
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        const container = readerScrollRef.current;
        if (!container || document.line_count <= 1) {
          container?.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        const ratio = Math.max(0, Math.min(1, (match.line - 1) / Math.max(1, document.line_count - 1)));
        container.scrollTo({ top: ratio * Math.max(0, container.scrollHeight - container.clientHeight), behavior: "smooth" });
      });
    });
  };

  const openSearchMatch = async (match: SearchMatch) => {
    setError("");
    try {
      const document = activeDocument?.path === match.path ? activeDocument : await openDocument(match.path, vaultId, { originPage: "search" });
      const heading = headingFromSearchMatch(document, match);
      setCurrentSubject(subjectFromDocument(document, "search", { heading }));
      setActiveSearchHighlight(readerSearchHighlightFromMatch(match, document, query, 0));
      activatePageFromHandoff({
        fromPage: "search",
        toPage: "reader",
        subjectPath: document.path,
        detail: heading ? `heading: ${heading.title}` : `line ${match.line}`,
      });
      scrollToSearchMatch(document, match);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open search result");
    }
  };

  return {
    handleSearch,
    handleSearchScopeModeChange,
    handleNotebookScopeChange,
    handleClearSearchScope,
    handleSearchSourceFilterChange,
    handleSearchExtensionFilterChange,
    handleSearchKindFilterChange,
    handleSearchModeChange,
    handleSearchLimitChange,
    scrollToSearchMatch,
    openSearchMatch,
  };
}
