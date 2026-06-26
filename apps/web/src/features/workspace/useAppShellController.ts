import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { SourceColumnMode } from "@/components/AppShellSourceColumn";
import type { BookmarkColor, ReaderSearchHighlight } from "@/components/reader/readerMarks";
import { useCommandPalette } from "@/features/command-palette/CommandPaletteProvider";
import { useCommandItems } from "@/features/command-palette/useCommandItems";
import { useCompare } from "@/features/compare/CompareProvider";
import { useEditor } from "@/features/editor/EditorProvider";
import { useCompareInteractions } from "@/features/compare/useCompareInteractions";
import { useAiWorkspaceBinding } from "@/features/ai/useAiWorkspaceBinding";
import { useMarks } from "@/features/marks/MarksProvider";
import { useMarkNavigation } from "@/features/marks/useMarkNavigation";
import { useMarksActions } from "@/features/marks/useMarksActions";
import { useAppShortcuts } from "@/features/keyboard/useAppShortcuts";
import {
  loadReaderRightPanelOpen,
  saveReaderRightPanelOpen,
} from "@/features/persistence/workspaceStorage";
import { useWorkspaceSnapshot } from "@/features/persistence/useWorkspaceSnapshot";
import { useReaderReferrers } from "@/features/reader-cache/useReaderReferrers";
import { useMarkdownClick } from "@/features/reader/markdownClick";
import { useReader } from "@/features/reader/ReaderProvider";
import { useReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { useReaderPrefetch } from "@/features/reader/useReaderPrefetch";
import { useReaderScroll } from "@/features/reader/useReaderScroll";
import { useSearch } from "@/features/search/SearchProvider";
import { useSearchInteractions } from "@/features/search/useSearchInteractions";
import { useAutoRestoreVault } from "@/features/vault/useAutoRestoreVault";
import { useVault } from "@/features/vault/VaultProvider";
import { useScanRestore } from "@/features/vault/useScanRestore";
import { useVaultActions } from "@/features/vault/useVaultActions";
import { useReaderHandoffs } from "@/features/workspace/handoffs";
import { useImageLightbox } from "@/features/workspace/useImageLightbox";
import { useExplorerActions } from "@/features/explorer/useExplorerActions";
import { useScannedVaultDerivations } from "@/features/workspace/useScannedVaultDerivations";
import { useSourceColumnPrefs } from "@/features/workspace/useSourceColumnPrefs";
import { useWorkspaceRouting } from "@/features/workspace/useWorkspaceRouting";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { CompactUrlState } from "@/lib/urlState";
import type { Annotation, Bookmark, CompareMode, DocumentSummary, SearchMatch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { isViewOnlyDocument, type AIContextMode, type WorkspacePage } from "@/lib/workbench";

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
      setReaderRightPanelTab: (tab: "outline" | "annotations" | "bookmarks" | "library" | "connections") => void;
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
  const [sourceColumnMode, setSourceColumnMode] = useState<SourceColumnMode>("tree");
  const [readerRightPanelOpen, setReaderRightPanelOpen] = useState<boolean>(() => loadReaderRightPanelOpen());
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
    reorderSource,
    setTreeSortDir,
    setTreeSortMode,
    sourceColumnCollapsed,
    sourceOrder,
    toggleSourceColumn,
    treeSortDir,
    treeSortMode,
  } = useSourceColumnPrefs(vaultId);
  const {
    searchExtensionFilter,
    searchKindFilter,
    searchLimit,
    searchOffset,
    searchResults,
    searchMode,
    searchScopeMode,
    searchScopeSubject,
    searchSourceFilter,
    searchTotal,
    isSearching,
    query,
    setQuery,
  } = useSearch();
  const { commandPaletteOpen, commandQuery, closeCommandPalette, setCommandQuery } = useCommandPalette();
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
    previewTabPath,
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
  } = useScannedVaultDerivations({ selectedSourceFilters, setSelectedSourceFilters, sourceOrder, treeSortDir, treeSortMode });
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
    (path: string, options: { pin?: boolean } = {}) => {
      if (readerIntentClearTimerRef.current !== null) {
        window.clearTimeout(readerIntentClearTimerRef.current);
      }
      flushSync(() => setReaderIntentPath(path));
      openReaderTab(path, options);
      readerIntentClearTimerRef.current = window.setTimeout(() => {
        setReaderIntentPath((current) => (current === path ? null : current));
        readerIntentClearTimerRef.current = null;
      }, 5000);
    },
    [openReaderTab],
  );

  // Pinned "open for good" gesture (tree/tab double-click) promotes a
  // provisional preview tab to permanent; see openReaderTabWithIntent.
  const openReaderTabPinned = useCallback(
    (path: string) => openReaderTabWithIntent(path, { pin: true }),
    [openReaderTabWithIntent],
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

  const {
    openEditorTab,
    closeEditorTab,
    tabs: editorTabs,
  } = useEditor();
  // Explicit "edit this file" entry (tree context menu, command palette). With
  // the unified workspace (ADR-010) editing is in place, so this just opens the
  // document in the reader; callers gate on isEditablePath so it never fires on
  // office formats.
  const handleEditInWorkbench = useCallback(
    (path: string) => {
      openEditorTab(path);
      activateWorkspacePage("reader");
    },
    [activateWorkspacePage, openEditorTab],
  );

  // Explorer file operations (new/rename/delete/duplicate/copy/reveal). Reuses
  // the existing scan, tab, and OS-handler plumbing; the column drives the menu
  // and inline-edit UI via useExplorer.
  const explorerActions = useExplorerActions({
    vaultId,
    reloadTree: () => void handleScan(),
    closeReaderTab,
    closeEditorTab,
    openTabPaths: [...openDocumentTabs.map((tab) => tab.path), ...editorTabs.map((tab) => tab.path)],
    reveal: handleRevealDocument,
    openInOsEditor: handleOpenFile,
    setError,
  });

  // Closing a document now also tears down its in-place editor session so a
  // dirty CM6 buffer cannot linger after its tab is gone — with a guard so
  // unsaved edits are never discarded silently (ADR-010 keeps the no-silent-loss
  // stance from the editor's own close-tab confirm).
  const handleCloseReaderTab = useCallback(
    (path: string) => {
      const editorTab = editorTabs.find((tab) => tab.path === path);
      if (editorTab?.dirty && !window.confirm(`Discard unsaved changes in ${editorTab.name}?`)) return;
      closeEditorTab(path);
      closeReaderTab(path);
    },
    [closeEditorTab, closeReaderTab, editorTabs],
  );

  // VS Code-style pinned tabs: pinned docs cluster left and skip bulk close.
  const pinnedSet = new Set(pinnedDocs);
  const partByPin = (p: boolean) => openDocumentTabs.filter((t) => pinnedSet.has(t.path) === p);
  const orderedReaderTabs = [...partByPin(true), ...partByPin(false)];

  // Bulk-close reader (+ paired editor) tabs behind one combined dirty prompt.
  const closeReaderTabSet = (targets: DocumentSummary[]) => {
    const dirty = targets.filter((tab) => editorTabs.some((e) => e.path === tab.path && e.dirty)).length;
    if (!targets.length || (dirty > 0 && !window.confirm(`Discard unsaved changes in ${dirty} file(s)?`))) return;
    targets.forEach((tab) => { closeEditorTab(tab.path); closeReaderTab(tab.path); });
  };

  const handleCloseAllReaderTabs = () => closeReaderTabSet(openDocumentTabs.filter((tab) => !pinnedSet.has(tab.path)));

  const closeReaderTabsRelative = (path: string, side: "right" | "left" | "others") => {
    const index = orderedReaderTabs.findIndex((tab) => tab.path === path);
    if (index < 0) return;
    closeReaderTabSet(
      orderedReaderTabs.filter(
        (tab, i) => !pinnedSet.has(tab.path) && (side === "right" ? i > index : side === "left" ? i < index : i !== index),
      ),
    );
  };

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

  const handleMarkdownClick = useMarkdownClick({
    activateReaderPage: () => activateWorkspacePage("reader"),
    openImageLightbox,
    readerLifecycle: { openDocument },
    readerScrollRef,
    setError,
  });

  const headerFolderTarget = (scanResult?.root || pathInput).trim();
  const readerLayoutFocused = activePage === "reader" && readerFocusMode;
  const { shortcutsSheet } = useAppShortcuts({
    activatePage: activateWorkspacePage,
    activePage,
    openReaderTab: openReaderTabWithIntent,
    readerPagination,
  });
  const commandItems = useCommandItems({
    ai: { aiIncludedPaths, aiReady },
    compare: { startCompareFromReader: compareInteractions.startCompareFromReader },
    connections: {
      showConnections: () => {
        setReaderRightPanelTab("connections");
        setReaderRightPanelOpen(true);
        saveReaderRightPanelOpen(true);
        activateWorkspacePage("reader");
      },
      showTags: () => setSourceColumnMode("tags"),
    },
    documentsByPath,
    editor: {
      openInEditor: handleEditInWorkbench,
    },
    reader: { openReaderTab: openReaderTabWithIntent, scrollToHeading },
    search: { handleSearch: searchInteractions.handleSearch },
    vault: { handleOpenFile, handleOpenFolder, handleScan },
  });

  const toggleReaderRightPanel = useCallback(() => {
    setReaderRightPanelOpen((open) => {
      const next = !open;
      saveReaderRightPanelOpen(next);
      return next;
    });
  }, []);

  // Phase 5 — tags-as-edges. The active doc's tags (deduped across sources)
  // feed the Connections "Shared tags" edges; clicking an About-panel tag chip
  // routes here to open that edge.
  const documentTags = useMemo(() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const field of activeDocument?.metadata ?? []) {
      if (field.key.toLowerCase() !== "tags") continue;
      const values = field.values && field.values.length > 0 ? field.values : [field.raw];
      for (const value of values) {
        const tag = value.trim();
        const key = tag.toLowerCase();
        if (!tag || seen.has(key)) continue;
        seen.add(key);
        tags.push(tag);
      }
    }
    return tags;
  }, [activeDocument?.metadata]);

  const [tagFocus, setTagFocus] = useState<{ tag: string; nonce: number } | null>(null);
  const selectTag = useCallback(
    (tag: string) => {
      setTagFocus((previous) => ({ tag, nonce: (previous?.nonce ?? 0) + 1 }));
      setReaderRightPanelTab("connections");
      setReaderRightPanelOpen(true);
      saveReaderRightPanelOpen(true);
    },
    [setReaderRightPanelTab],
  );

  // Fluid layout: rail tracks are in rem so they widen with the root font-size
  // on large displays. The reader shows the right rail (outline/connections/
  // annotations) by default; collapsing it gives a calm single column. Focus
  // mode is one column. Compare/search/ask manage their own rail need.
  const showRightRail =
    !readerLayoutFocused &&
    activePage !== "ask" &&
    (activePage !== "reader" || readerRightPanelOpen);
  // The reader column is only width-capped + centered when it stands alone
  // (rail collapsed or focus mode); with the rail open it fills the center.
  const readerMainCapped = activePage === "reader" && !showRightRail;
  // The Sources track collapses to a thin rail (~3rem) so the reader/editor
  // gains room without the all-or-nothing focus mode that hides it entirely.
  // Tailwind only generates classes it sees as literals, so each grid variant is
  // spelled out rather than interpolated.
  // Reader keeps a thin (3rem) right rail when its side panel is collapsed so it reopens
  // from the rail (mirrors Sources); Ask has none. Keyed `${left}|${right}`, literals so Tailwind keeps them.
  const right = showRightRail ? "21rem" : activePage === "reader" && !readerLayoutFocused && !readerRightPanelOpen ? "3rem" : "";
  const layoutClassName = cn(
    "grid min-h-0 grid-cols-1 overflow-hidden",
    readerLayoutFocused
      ? "lg:grid-cols-1"
      : ({
          "17rem|21rem": "lg:grid-cols-[17rem_minmax(0,1fr)_21rem]", "17rem|3rem": "lg:grid-cols-[17rem_minmax(0,1fr)_3rem]", "17rem|": "lg:grid-cols-[17rem_minmax(0,1fr)]",
          "3rem|21rem": "lg:grid-cols-[3rem_minmax(0,1fr)_21rem]", "3rem|3rem": "lg:grid-cols-[3rem_minmax(0,1fr)_3rem]", "3rem|": "lg:grid-cols-[3rem_minmax(0,1fr)]",
        })[`${sourceColumnCollapsed ? "3rem" : "17rem"}|${right}`],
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
      headerFolderTarget,
      onActivatePage: activateWorkspacePage,
      onOpenFolder: (path: string) => void handleOpenFolder(path),
      onPickFolder: () => void handlePickFolder(),
      onPrefetchPage: preloadWorkspacePage,
      onRefreshChangedFiles: handleRefreshChangedFiles,
      onRemoveValidPath: handleRemoveValidPath,
      onScan: (path?: string, options?: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean }) => void handleScan(path, options),
      openingFolderPath,
      pathInput,
      pickingFolder,
      preferAiDocs,
      scanRoot: scanResult?.root,
      scanStatus,
      setPathInput,
      setPreferAiDocs,
      setWatchRefresh,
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
    shortcutsSheet,
    main: {
      activePage,
      readerMainCapped,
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
        onCompareVersions: () => void compareInteractions.handleCompareVersions(),
        canCompareVersions: Boolean(activeDocument && !isViewOnlyDocument(activeDocument)),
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
          setPathInput,
          scanStatus,
          onPickFolder: () => void handlePickFolder(),
          pickingFolder,
          preferAiDocs,
          setPreferAiDocs,
          onScan: () => void handleScan(),
          validPaths,
        },
        focusMode: readerLayoutFocused,
        onCloseAll: handleCloseAllReaderTabs,
        onCloseTab: handleCloseReaderTab,
        onCloseTabsToRight: (path: string) => closeReaderTabsRelative(path, "right"),
        onCloseTabsToLeft: (path: string) => closeReaderTabsRelative(path, "left"),
        onCloseOtherTabs: (path: string) => closeReaderTabsRelative(path, "others"),
        onOpenTab: openReaderTabWithIntent,
        onPinTab: openReaderTabPinned,
        onPrefetchTab: (path: string) => prefetchDocument(path, "intent", "reader-tab-intent"),
        previewPath: previewTabPath ?? undefined,
        onToggleFocusMode: () => {
          setReaderFocusMode(!readerLayoutFocused);
          if (!readerLayoutFocused) activateWorkspacePage("reader");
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
          onPrefetchAsk: () => activeDocument && preloadWorkspacePage("ask", { aiContextMode, doc: activeDocument.path }),
          onPrefetchCompare: () => activeDocument && preloadWorkspacePage("compare", { doc: activeDocument.path }),
          onPrefetchDocument: (path: string) => prefetchDocument(path, "intent", "reader-pagination-intent"),
          onPrefetchSearch: () => activeDocument && preloadWorkspacePage("search", { query }),
          onMarkdownClick: handleMarkdownClick,
          onSearch: () => handoffReaderToSearch(),
          onSearchSelection: handoffReaderToSearch,
          onSelectTag: selectTag,
          onRevealDocument: handleRevealDocument,
          onTogglePin: togglePinnedDoc,
          pinned: Boolean(activeDocument && pinnedDocs.includes(activeDocument.path)),
          vaultId,
        },
        showFirstRun: !scanResult,
        tabs: orderedReaderTabs,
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
        searchMode,
        total: searchTotal,
        onClearScope: searchInteractions.handleClearSearchScope,
        onExtensionFilterChange: searchInteractions.handleSearchExtensionFilterChange,
        onKindFilterChange: searchInteractions.handleSearchKindFilterChange,
        onModeChange: searchInteractions.handleSearchModeChange,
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
      onToggleRightPanel: toggleReaderRightPanel,
      query,
      readerLayoutFocused,
      readerRightPanelOpen,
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
        connectionsPanelProps: {
          activeDocumentSummary: activeDocument ? documentsByPath[activeDocument.path] : undefined,
          activePath: activeDocument?.path,
          documentsByPath,
          documentTags,
          focusTag: tagFocus,
          linkable: Boolean(activeDocument && !isViewOnlyDocument(activeDocument)),
          onOpen: openReaderTabWithIntent,
          onPrefetch: (path: string) => prefetchDocument(path, "intent", "connections-intent"),
          vaultId,
        },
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
      documentsByPath,
      documentsBySource,
      error,
      explorerActions,
      onEditInWorkbench: handleEditInWorkbench,
      onOpenDocument: openReaderTabWithIntent,
      onOpenDocumentPinned: openReaderTabPinned,
      onPrefetchDocument: (path: string) => prefetchDocument(path, "intent", "document-tree-intent"),
      onReorderSource: (drag: string, drop: string) => reorderSource(sources, drag, drop),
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
      setTreeSortDir,
      setTreeSortMode,
      sourceColumnCollapsed,
      sourceColumnMode,
      sources,
      toggleSourceColumn,
      treeFolderKeys,
      treeSortDir,
      treeSortMode,
      treesBySource,
      vaultId,
      visibleSources,
    },
  };
}
