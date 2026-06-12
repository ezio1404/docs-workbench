import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { BookmarkColor, ReaderSearchHighlight } from "@/components/reader/readerMarks";
import { useCommandPalette } from "@/features/command-palette/CommandPaletteProvider";
import { useCommandItems } from "@/features/command-palette/useCommandItems";
import { useCompare } from "@/features/compare/CompareProvider";
import { useCompareInteractions } from "@/features/compare/useCompareInteractions";
import { useAiWorkspaceBinding } from "@/features/ai/useAiWorkspaceBinding";
import { useMarks } from "@/features/marks/MarksProvider";
import { useMarkNavigation } from "@/features/marks/useMarkNavigation";
import { useMarksActions } from "@/features/marks/useMarksActions";
import { useWorkspaceSnapshot } from "@/features/persistence/useWorkspaceSnapshot";
import { useReaderReferrers } from "@/features/reader-cache/useReaderReferrers";
import { useMarkdownClick } from "@/features/reader/markdownClick";
import { useReader } from "@/features/reader/ReaderProvider";
import { useReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { useReaderPrefetch } from "@/features/reader/useReaderPrefetch";
import { useReaderScroll } from "@/features/reader/useReaderScroll";
import { useSearch } from "@/features/search/SearchProvider";
import { useSearchInteractions } from "@/features/search/useSearchInteractions";
import { useTheme } from "@/features/theme/ThemeProvider";
import { useAutoRestoreVault } from "@/features/vault/useAutoRestoreVault";
import { useVault } from "@/features/vault/VaultProvider";
import { useScanRestore } from "@/features/vault/useScanRestore";
import { useVaultActions } from "@/features/vault/useVaultActions";
import { useReaderHandoffs } from "@/features/workspace/handoffs";
import { useImageLightbox } from "@/features/workspace/useImageLightbox";
import { useScannedVaultDerivations } from "@/features/workspace/useScannedVaultDerivations";
import { useWorkspaceRouting } from "@/features/workspace/useWorkspaceRouting";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { CompactUrlState } from "@/lib/urlState";
import type { Annotation, Bookmark, CompareMode, SearchMatch } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AIContextMode, WorkspacePage } from "@/lib/workbench";

declare global {
  interface Window {
    __APP_TEST_HOOKS__?: {
      activatePage: (page: WorkspacePage) => void;
      handleSearch: () => Promise<void>;
      openDocument: (path: string) => Promise<void>;
      scanPath: (path: string, preferAiDocs?: boolean) => Promise<void>;
      setPathInput: (path: string) => void;
      setPreferAiDocs: (value: boolean) => void;
      setQuery: (value: string) => void;
      setReaderRightPanelTab: (tab: "outline" | "annotations" | "bookmarks" | "library") => void;
      updateAiContextMode: (mode: AIContextMode) => void;
      updateCompareMode: (mode: CompareMode) => void;
    };
  }
}

export function useAppShellController(initialUrlState: CompactUrlState) {
  const pendingInitialUrlStateRef = useRef<CompactUrlState | null>(initialUrlState);
  const pendingUrlHeadingRef = useRef<string | null>(initialUrlState.heading || null);
  const pendingUrlAnnotationRef = useRef<string | null>(initialUrlState.annotation || null);
  const pendingUrlBookmarkRef = useRef<string | null>(initialUrlState.bookmark || null);
  const [error, setError] = useState("");
  const [sourceColumnMode, setSourceColumnMode] = useState<"tree" | "sources">("tree");
  const [selectedSourceFilters, setSelectedSourceFilters] = useState<string[]>([]);
  const [pendingReaderPath, setPendingReaderPath] = useState<string | null>(null);
  const [readerIntentPath, setReaderIntentPath] = useState<string | null>(null);
  const [activeSearchHighlight, setActiveSearchHighlight] = useState<ReaderSearchHighlight | null>(null);
  const {
    baseCompareSource,
    chooseCompareBase,
    compareLimit,
    compareMode,
    compareResult,
    compareTargetName,
    isComparing,
    selectedCompareFiles,
    selectedCompareSources,
    setSyncScroll,
    syncScroll,
    toggleCompareSource: toggleCompareSourceSelection,
    updateCompareLimit,
    updateCompareMode,
  } = useCompare();
  const {
    changedFileCount,
    loadValidPaths,
    openingFilePath,
    openingFolderPath,
    pathInput,
    pickingFolder,
    preferAiDocs,
    scanResult,
    scanStatus,
    setPathInput,
    setPreferAiDocs,
    setWatchRefresh,
    validPaths,
    vaultId,
    watchRefresh,
  } = useVault();
  const {
    searchExtensionFilter,
    searchKindFilter,
    searchLimit,
    searchOffset,
    searchResults,
    searchScopeMode,
    searchScopeSubject,
    searchSourceFilter,
    searchTotal,
    isSearching,
    query,
    setQuery,
  } = useSearch();
  const { commandPaletteOpen, commandQuery, closeCommandPalette, setCommandQuery } = useCommandPalette();
  const { dark, toggleTheme } = useTheme();
  const {
    activePage,
    aiContextMode,
    lastHandoff,
    setAiContextMode,
  } = useWorkspace();
  const { activateWorkspacePage, preloadWorkspacePage } = useWorkspaceRouting();
  const {
    activeDocument,
    activeHeadingKey,
    closedTreeKeys,
    collapseFolders,
    openDocumentTabs,
    pinnedDocs,
    readerFocusMode,
    readerRightPanelTab,
    recentFiles,
    recordReaderScroll,
    setReaderFocusMode,
    setReaderRightPanelTab,
    toggleFolder,
    togglePinnedDoc,
  } = useReader();
  const {
    cancelReaderRequest,
    closeAllReaderTabs,
    closeReaderTab,
    openDocument,
    openReaderTab,
  } = useReaderLifecycle({
    setActiveSearchHighlight,
    setError,
    setPendingReaderPath,
  });

  useEffect(() => {
    if (!activeSearchHighlight) return;
    if (activeDocument?.path !== activeSearchHighlight.path) {
      setActiveSearchHighlight(null);
    }
  }, [activeDocument?.path, activeSearchHighlight]);

  const {
    activeAnnotationId,
    activeBookmarkId,
    annotationComment,
    annotationError,
    annotationSaving,
    annotations,
    bookmarkColor,
    bookmarkError,
    bookmarkMessage,
    bookmarkSaving,
    bookmarks,
    cancelPendingSelection,
    clearActiveHighlight,
    pendingSelection,
    setAnnotationComment,
    setBookmarkColor,
    setBookmarkMessage,
  } = useMarks();
  const readerScrollRef = useRef<HTMLElement | null>(null);
  const readerTabsRef = useRef<HTMLDivElement | null>(null);
  const savedPathsRef = useRef<HTMLDivElement | null>(null);
  const scrollFrame = useRef<number | null>(null);
  const readerIntentClearTimerRef = useRef<number | null>(null);
  const pendingHeadingScrollRef = useRef<{ key: string; releaseAt: number; targetTop: number } | null>(null);

  useReaderReferrers();
  const {
    closeImageLightbox,
    imageLightbox,
    imageZoom,
    openImageLightbox,
    resetImageZoom,
    zoomImageIn,
    zoomImageOut,
  } = useImageLightbox();

  useAutoRestoreVault({
    onPathsLoaded: (paths) => loadValidPaths(paths),
    onRestore: (candidate) => {
      void handleScan(candidate.path, {
        preserveSavedPathOrder: true,
        preferAiDocs: candidate.preferAiDocs,
      });
    },
  });

  const {
    activeMarkdownContext,
    assetsByPath,
    compareDocumentsBySource,
    compareSources,
    compareStatus,
    documentsByPath,
    documentsBySource,
    readerLibraryCount,
    readerPagination,
    searchSavedSetPaths,
    selectedCompareDocs,
    selectedSourceSet,
    sources,
    treeFolderKeys,
    treesBySource,
    visibleSources,
  } = useScannedVaultDerivations({ selectedSourceFilters, setSelectedSourceFilters });
  const selectedPath = readerIntentPath || pendingReaderPath || activeDocument?.path;

  const compareInteractions = useCompareInteractions({
    setError,
    selectedCompareDocs,
    compareStatus,
    compareDocumentsBySource,
    compareSources,
    documentsByPath,
  });

  const { prefetchDocument } = useReaderPrefetch({ assetsByPath, documentsByPath, readerPagination }); // Static smoke policy: "reader-pagination", "adjacent-reader-tab", "visible-reader-library".

  const openReaderTabWithIntent = useCallback(
    (path: string) => {
      if (readerIntentClearTimerRef.current !== null) {
        window.clearTimeout(readerIntentClearTimerRef.current);
      }
      flushSync(() => setReaderIntentPath(path));
      openReaderTab(path);
      readerIntentClearTimerRef.current = window.setTimeout(() => {
        setReaderIntentPath((current) => (current === path ? null : current));
        readerIntentClearTimerRef.current = null;
      }, 5000);
    },
    [openReaderTab],
  );

  useEffect(() => {
    if (!readerIntentPath || activeDocument?.path !== readerIntentPath) return undefined;
    const frame = window.requestAnimationFrame(() => setReaderIntentPath(null));
    return () => window.cancelAnimationFrame(frame);
  }, [activeDocument?.path, readerIntentPath]);

  useEffect(
    () => () => {
      if (readerIntentClearTimerRef.current !== null) {
        window.clearTimeout(readerIntentClearTimerRef.current);
      }
    },
    [],
  );

  const { activeHeading, aiIncludedPaths, aiReady, aiWorkspace } = useAiWorkspaceBinding();
  const { scheduleSave: scheduleWorkspaceSave, setHydrated: setWorkspaceHydrated } = useWorkspaceSnapshot();
  const [urlSyncReady, setUrlSyncReady] = useState(false);

  const { handleReaderScroll } = useReaderScroll({ readerScrollRef, readerTabsRef, scrollFrame, pendingHeadingScrollRef, recordReaderScroll, scheduleWorkspaceSave });

  const searchInteractions = useSearchInteractions({
    readerScrollRef,
    setActiveSearchHighlight,
    setError,
    openDocument,
    searchSavedSetPaths,
  });

  const { handleScan } = useScanRestore({
    readerLifecycle: { cancelReaderRequest, openDocument },
    searchRestore: { scrollToSearchMatch: searchInteractions.scrollToSearchMatch },
    shellState: {
      setActiveSearchHighlight,
      setError,
      setPendingReaderPath,
      setWorkspaceHydrated,
    },
    urlRefs: {
      pendingInitialUrlStateRef,
      pendingUrlAnnotationRef,
      pendingUrlBookmarkRef,
      pendingUrlHeadingRef,
    },
    urlSync: { setUrlSyncReady },
  });

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const hooks = {
      activatePage: activateWorkspacePage,
      handleSearch: () => searchInteractions.handleSearch(),
      openDocument: async (path: string) => {
        await openDocument(path, vaultId, { documentSummary: documentsByPath[path] });
      },
      scanPath: async (path: string, preferAiDocsValue = false) => {
        setPathInput(path);
        setPreferAiDocs(preferAiDocsValue);
        await handleScan(path, { preferAiDocs: preferAiDocsValue });
      },
      setPathInput,
      setPreferAiDocs,
      setQuery,
      setReaderRightPanelTab,
      updateAiContextMode: setAiContextMode,
      updateCompareMode,
    };
    window.__APP_TEST_HOOKS__ = hooks;
    return () => {
      if (window.__APP_TEST_HOOKS__ === hooks) {
        delete window.__APP_TEST_HOOKS__;
      }
    };
  }, [
    activateWorkspacePage,
    documentsByPath,
    handleScan,
    openDocument,
    searchInteractions,
    setAiContextMode,
    setPathInput,
    setPreferAiDocs,
    setQuery,
    setReaderRightPanelTab,
    updateCompareMode,
    vaultId,
  ]);

  const {
    handleOpenFile,
    handleOpenFolder,
    handlePickFolder,
    handleRefreshChangedFiles,
    handleRemoveValidPath,
    handleRevealDocument,
  } = useVaultActions({ handleScan, setError });

  const collapseAllFolders = () => {
    collapseFolders(treeFolderKeys);
  };

  const markNavigation = useMarkNavigation({
    readerLifecycle: { openDocument },
    readerRefs: {
      pendingHeadingScrollRef,
      readerScrollRef,
    },
    shellState: { setError },
    urlRefs: {
      pendingUrlAnnotationRef,
      pendingUrlBookmarkRef,
      pendingUrlHeadingRef,
    },
  });
  const {
    openAndScrollToAnnotation,
    openAndScrollToBookmark,
    scrollToAnnotation,
    scrollToBookmark,
    scrollToHeading,
  } = markNavigation;
  const {
    handleDeleteAnnotation,
    handleDeleteBookmark,
    handleSaveAnnotation,
    handleSaveBookmark,
    handleToggleAnnotationResolved,
    handleUpdateBookmark,
    saveAnnotationFromSelection,
    saveBookmarkFromSelection,
  } = useMarksActions({ focusReaderMark: markNavigation.focusReaderMark });
  const { handoffReaderToAsk, handoffReaderToSearch } = useReaderHandoffs({
    runSearch: searchInteractions.handleSearch,
    setError,
  });

  const scrollSavedPathTabs = (direction: "left" | "right") => {
    const element = savedPathsRef.current;
    if (!element) return;
    const distance = Math.max(240, Math.floor(element.clientWidth * 0.75));
    element.scrollBy({ left: direction === "left" ? -distance : distance, behavior: "smooth" });
  };

  const handleMarkdownClick = useMarkdownClick({
    activateReaderPage: () => activateWorkspacePage("reader"),
    openImageLightbox,
    readerLifecycle: { openDocument },
    readerScrollRef,
    setError,
  });

  const headerFolderTarget = (scanResult?.root || pathInput).trim();
  const readerLayoutFocused = activePage === "reader" && readerFocusMode;
  const commandItems = useCommandItems({
    ai: { aiIncludedPaths, aiReady },
    compare: { startCompareFromReader: compareInteractions.startCompareFromReader },
    documentsByPath,
    reader: { openReaderTab: openReaderTabWithIntent, scrollToHeading },
    search: { handleSearch: searchInteractions.handleSearch },
    vault: { handleOpenFile, handleOpenFolder, handleScan },
  });

  const layoutClassName = cn(
    "grid min-h-0 grid-cols-1 overflow-hidden",
    readerLayoutFocused
      ? "lg:grid-cols-1"
      : activePage === "ask"
        ? "lg:grid-cols-[300px_minmax(0,1fr)]"
        : "lg:grid-cols-[300px_minmax(0,1fr)_360px]",
  );

  return {
    aiWorkspace,
    commandPalette: {
      items: commandItems,
      onClose: closeCommandPalette,
      open: commandPaletteOpen,
      query: commandQuery,
      onQueryChange: setCommandQuery,
    },
    header: {
      activePage,
      changedFileCount,
      dark,
      headerFolderTarget,
      onActivatePage: activateWorkspacePage,
      onOpenFolder: (path: string) => void handleOpenFolder(path),
      onPickFolder: () => void handlePickFolder(),
      onPrefetchPage: preloadWorkspacePage,
      onRefreshChangedFiles: handleRefreshChangedFiles,
      onRemoveValidPath: handleRemoveValidPath,
      onScan: (path?: string, options?: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean }) => void handleScan(path, options),
      onScrollSavedPathTabs: scrollSavedPathTabs,
      openingFolderPath,
      pathInput,
      pickingFolder,
      preferAiDocs,
      savedPathsRef,
      scanRoot: scanResult?.root,
      scanStatus,
      setPathInput,
      setPreferAiDocs,
      setWatchRefresh,
      toggleTheme,
      validPaths,
      vaultId,
      watchRefresh,
    },
    imageLightbox: {
      image: imageLightbox,
      onClose: closeImageLightbox,
      onReset: resetImageZoom,
      onZoomIn: zoomImageIn,
      onZoomOut: zoomImageOut,
      zoom: imageZoom,
    },
    layoutClassName,
    main: {
      activePage,
      comparePageProps: {
        assetsByPath,
        compareLimit,
        compareMode,
        isComparing,
        onMarkdownClick: handleMarkdownClick,
        onOpenFile: (path: string) => void handleOpenFile(path),
        readiness: compareStatus,
        result: compareResult,
        baseSource: baseCompareSource,
        selectedDocs: selectedCompareDocs,
        selectedFiles: selectedCompareFiles,
        selectedSources: selectedCompareSources,
        sources: compareSources,
        syncScroll,
        targetName: compareTargetName,
        documentsBySource: compareDocumentsBySource,
        documentsByPath,
        vaultId,
        onBaseSourceChange: chooseCompareBase,
        onCompare: () => void compareInteractions.handleCompare(),
        onCompareLimitChange: updateCompareLimit,
        onCompareModeChange: updateCompareMode,
        onFileChange: compareInteractions.updateCompareFile,
        onSameFilename: () => void compareInteractions.handleCompareSameFilename(),
        onSyncScrollChange: setSyncScroll,
        onToggleSource: (source: string) => toggleCompareSourceSelection(source, compareDocumentsBySource),
        onRevealDocument: handleRevealDocument,
      },
      handleReaderScroll,
      lastHandoff,
      reader: {
        activePath: selectedPath,
        firstRunProps: {
          pathInput,
          scanStatus,
          onPickFolder: () => void handlePickFolder(),
          onScan: () => void handleScan(),
        },
        focusMode: readerLayoutFocused,
        onCloseAll: closeAllReaderTabs,
        onCloseTab: closeReaderTab,
        onOpenTab: openReaderTabWithIntent,
        onPrefetchTab: (path: string) => prefetchDocument(path, "intent", "reader-tab-intent"),
        onToggleFocusMode: () => {
          if (readerLayoutFocused) {
            setReaderFocusMode(false);
            return;
          }
          setReaderFocusMode(true);
          activateWorkspacePage("reader");
        },
        pageProps: {
          activeDocumentSummary: selectedPath ? documentsByPath[selectedPath] : undefined,
          activePath: selectedPath,
          activeAnnotationId,
          activeBookmarkId,
          activeSearchHighlight,
          annotationSaving,
          annotations,
          bookmarkSaving,
          bookmarks,
          document: activeDocument,
          markdownContext: activeMarkdownContext,
          pendingSelection,
          onCreateAnnotation: saveAnnotationFromSelection,
          onCreateBookmark: saveBookmarkFromSelection,
          onAnnotationSelect: (id: string) => scrollToAnnotation(id, { focusMark: false }),
          onBookmarkSelect: (id: string) => scrollToBookmark(id, { focusMark: false }),
          onCancelPendingSelection: cancelPendingSelection,
          onHighlightDeselect: clearActiveHighlight,
          pagination: readerPagination,
          onAsk: () => handoffReaderToAsk(),
          onAskSelection: handoffReaderToAsk,
          onCompare: compareInteractions.startCompareFromReader,
          onOpenDocument: openReaderTabWithIntent,
          onOpenFile: (path: string) => void handleOpenFile(path),
          onPrefetchAsk: () =>
            activeDocument && preloadWorkspacePage("ask", { aiContextMode, doc: activeDocument.path }),
          onPrefetchCompare: () => activeDocument && preloadWorkspacePage("compare", { doc: activeDocument.path }),
          onPrefetchDocument: (path: string) => prefetchDocument(path, "intent", "reader-pagination-intent"),
          onPrefetchSearch: () => activeDocument && preloadWorkspacePage("search", { query }),
          onMarkdownClick: handleMarkdownClick,
          onSearch: () => handoffReaderToSearch(),
          onSearchSelection: handoffReaderToSearch,
          onRevealDocument: handleRevealDocument,
          onTogglePin: togglePinnedDoc,
          pinned: Boolean(activeDocument && pinnedDocs.includes(activeDocument.path)),
          vaultId,
        },
        showFirstRun: !scanResult,
        tabs: openDocumentTabs,
        tabsRef: readerTabsRef,
      },
      readerLayoutFocused,
      readerScrollRef,
      searchWorkspaceProps: {
        disabled: !scanResult,
        documents: scanResult?.documents || [],
        isSearching,
        limit: searchLimit,
        offset: searchOffset,
        query,
        results: searchResults,
        savedSetPaths: searchSavedSetPaths,
        scopeMode: searchScopeMode,
        scopeSubject: searchScopeSubject,
        sourceFilter: searchSourceFilter,
        extensionFilter: searchExtensionFilter,
        kindFilter: searchKindFilter,
        total: searchTotal,
        onClearScope: searchInteractions.handleClearSearchScope,
        onExtensionFilterChange: searchInteractions.handleSearchExtensionFilterChange,
        onKindFilterChange: searchInteractions.handleSearchKindFilterChange,
        onLimitChange: searchInteractions.handleSearchLimitChange,
        onOpenMatch: (match: SearchMatch) => void searchInteractions.openSearchMatch(match),
        onOpenFile: (path: string) => void handleOpenFile(path),
        onPageChange: (offset: number) => void searchInteractions.handleSearch({ offset }),
        onQueryChange: setQuery,
        onRevealDocument: handleRevealDocument,
        onSearch: () => void searchInteractions.handleSearch(),
        onScopeModeChange: searchInteractions.handleSearchScopeModeChange,
        onSourceFilterChange: searchInteractions.handleSearchSourceFilterChange,
      },
      urlSyncReady,
    },
    rightAside: {
      activePage,
      aiIncludedPaths,
      aiWorkspace,
      comparePanelProps: {
        compareLimit,
        compareMode,
        isComparing,
        readiness: compareStatus,
        result: compareResult,
        baseSource: baseCompareSource,
        selectedDocs: selectedCompareDocs,
        syncScroll,
        onCompare: () => void compareInteractions.handleCompare(),
        onCompareLimitChange: updateCompareLimit,
        onCompareModeChange: updateCompareMode,
        onSameFilename: () => void compareInteractions.handleCompareSameFilename(),
        onSyncScrollChange: setSyncScroll,
      },
      onOpenSearchMatch: (match: SearchMatch) => void searchInteractions.openSearchMatch(match),
      onSearch: () => void searchInteractions.handleSearch(),
      query,
      readerLayoutFocused,
      readerSidePanelProps: {
        activeHeading: activeHeading || null,
        annotationError,
        annotationsPanelProps: {
          activeAnnotationId,
          annotations,
          comment: annotationComment,
          document: activeDocument,
          isSaving: annotationSaving,
          pendingSelection,
          onCancelPending: cancelPendingSelection,
          onCommentChange: setAnnotationComment,
          onDelete: (annotation: Annotation) => void handleDeleteAnnotation(annotation),
          onSave: () => void handleSaveAnnotation(),
          onSelect: (annotation: Annotation) => void openAndScrollToAnnotation(annotation),
          onToggleResolved: (annotation: Annotation) => void handleToggleAnnotationResolved(annotation),
        },
        bookmarkError,
        bookmarksPanelProps: {
          activeBookmarkId,
          bookmarks,
          color: bookmarkColor,
          document: activeDocument,
          isSaving: bookmarkSaving,
          message: bookmarkMessage,
          pendingSelection,
          onCancelPending: cancelPendingSelection,
          onColorChange: setBookmarkColor,
          onDelete: (bookmark: Bookmark) => void handleDeleteBookmark(bookmark),
          onMessageChange: setBookmarkMessage,
          onOpenFile: (path: string) => void handleOpenFile(path),
          onReveal: (bookmark: Bookmark) => handleRevealDocument(bookmark.path),
          onSave: () => void handleSaveBookmark(),
          onSelect: (bookmark: Bookmark) => void openAndScrollToBookmark(bookmark),
          onUpdate: (bookmark: Bookmark, message: string, color: BookmarkColor) => void handleUpdateBookmark(bookmark, message, color),
        },
        libraryPanelProps: {
          activePath: selectedPath,
          documentsByPath,
          pinnedDocs,
          recentFiles,
          onOpen: openReaderTabWithIntent,
          onOpenFile: (path: string) => void handleOpenFile(path),
          onPrefetch: (path: string) => prefetchDocument(path, "intent", "reader-library-intent"),
          onReveal: handleRevealDocument,
          onTogglePin: togglePinnedDoc,
        },
        outlineProps: {
          activeHeadingKey,
          document: activeDocument,
          searchResults,
          onHeadingSelect: scrollToHeading,
        },
        readerLibraryCount,
        readerRightPanelTab,
        setReaderRightPanelTab,
      },
      scanResult,
      searchResults,
      searchTotal,
    },
    sourceColumn: {
      activeDocument,
      closedTreeKeys,
      collapseAllFolders,
      documentsBySource,
      error,
      onOpenDocument: openReaderTabWithIntent,
      onPrefetchDocument: (path: string) => prefetchDocument(path, "intent", "document-tree-intent"),
      onToggleFolder: toggleFolder,
      openingFilePath,
      readerLayoutFocused,
      scanRoot: scanResult?.root,
      scanStatus,
      selectedPath,
      selectedSourceFilters,
      selectedSourceSet,
      setSelectedSourceFilters,
      setSourceColumnMode,
      sourceColumnMode,
      sources,
      treeFolderKeys,
      treesBySource,
      visibleSources,
    },
  };
}
