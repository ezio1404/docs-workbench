import {
  Bookmark as BookmarkIcon,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  GitCompare,
  Library,
  ListTree,
  MessageSquareText,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Sun,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { AIChatDrawerHost, AIChatProvider, AIChatTrigger, type AIChatWorkspace } from "@/components/AIChatProvider";
import { CommandPalette, type CommandPaletteItem } from "@/components/CommandPalette";
import { ComparePage, ComparePanel } from "@/components/CompareWorkspace";
import { TreeItems } from "@/components/DocumentTree";
import { FirstRunState } from "@/components/FirstRunState";
import { ImageLightbox } from "@/components/ImageLightbox";
import { LineageNotice } from "@/components/LineageNotice";
import { AskWorkspace } from "@/components/AskWorkspace";
import {
  AnnotationsPanel,
  BookmarksPanel,
  Outline,
  ReaderPage,
  type ReaderMarkSaveResult,
  type ReaderSelection,
} from "@/components/ReaderWorkspace";
import { ReaderLibraryPanel } from "@/components/ReaderLibraryPanel";
import { ReaderSectionSummary } from "@/components/ReaderSectionSummary";
import { ReaderTabs } from "@/components/ReaderTabs";
import { SearchWorkspace } from "@/components/SearchWorkspace";
import { SubjectContextBar } from "@/components/SubjectContextBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  compareSelected,
  compareSiblings,
  createAnnotation,
  createBookmark,
  deleteAnnotation,
  deleteBookmark,
  deleteValidPath,
  DocumentSummary,
  getVaultFingerprint,
  getValidPaths,
  Heading,
  openFile,
  openFolder,
  PathEntry,
  pickFolder,
  ReadResult,
  scan,
  searchDocs,
  SearchMatch,
  Annotation,
  Bookmark,
  updateAnnotation,
  updateBookmark,
} from "@/lib/api";
import {
  clearLastWorkspaceVault,
  loadWorkspaceState,
  saveLastWorkspaceVault,
  type StoredWorkspaceState,
} from "@/features/persistence/workspaceStorage";
import { useCommandPalette } from "@/features/command-palette/CommandPaletteProvider";
import { useCompare } from "@/features/compare/CompareProvider";
import { useMarks, type BookmarkColor } from "@/features/marks/MarksProvider";
import { useWorkspacePersistence } from "@/features/persistence/useWorkspacePersistence";
import {
  readerResourceKey,
  useReaderResourceCache,
  type DocumentPrefetchPriority,
} from "@/features/reader-cache/ReaderResourceCacheProvider";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import { warmRenderedMarkdown } from "@/features/reader-cache/renderedMarkdownCache";
import { useReader } from "@/features/reader/ReaderProvider";
import { useSearch } from "@/features/search/SearchProvider";
import { useTheme } from "@/features/theme/ThemeProvider";
import { useUrlSync } from "@/features/url-state/useUrlSync";
import { useAutoRestoreVault } from "@/features/vault/useAutoRestoreVault";
import { useVault } from "@/features/vault/VaultProvider";
import { askSelectionPrompt, subjectFromDocument, subjectFromSelection } from "@/features/workspace/handoffs";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import {
  handleMarkdownCopyClick,
  headingDomId,
  headingKey,
} from "@/lib/markdown";
import {
  bestHeading,
  buildReaderPagination,
  buildTree,
  collectFolderKeys,
  compactChipText,
  compactCount,
  compareReadiness,
  flattenDocumentTree,
  folderPath,
  isTextContextDocument,
  isViewOnlyDocument,
  type ImageLightboxState,
  type MarkdownClickHandler,
  normalizeCompareLimit,
  type WorkspacePage,
} from "@/lib/workbench";
import type { CompactUrlState } from "@/lib/urlState";
import { cn } from "@/lib/utils";

function quickAccessLabel(entry: PathEntry) {
  const clean = (entry.normalized_path || entry.path).replaceAll("\\", "/").replace(/\/+$/g, "");
  return clean.split("/").filter(Boolean).pop() || clean || "ai_docs";
}

function absoluteVaultPath(root: string | undefined, path: string) {
  const cleanRoot = (root || "").replace(/[\\/]+$/g, "");
  const cleanPath = path.replace(/^[\\/]+/g, "");
  return cleanRoot && cleanPath ? `${cleanRoot}/${cleanPath}` : cleanRoot || cleanPath;
}

function uniquePaths(paths: string[], limit = 24) {
  const seen = new Set<string>();
  return paths
    .filter((path) => {
      const clean = path.trim();
      if (!clean || seen.has(clean)) return false;
      seen.add(clean);
      return true;
    })
    .slice(0, limit);
}

function staleRequestError() {
  return new DOMException("A newer reader request replaced this one", "AbortError");
}

function isAbortLikeError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

const ACTIVE_READER_REQUEST_REFERRER = "active-reader-request";
const ACTIVE_READER_MARKS_REFERRER = "active-reader-marks-request";
const ACTIVE_READER_REFERRER = "active-reader";
const READER_TAB_REFERRER_PREFIX = "reader-tab";
const COMPARE_PANE_REFERRER_PREFIX = "compare-pane";
const VISIBLE_LIBRARY_PREFETCH_LIMIT = 4;
const IDLE_PREFETCH_DELAY_MS = 350;

export function AppShell({ initialUrlState }: { initialUrlState: CompactUrlState }) {
  const pendingInitialUrlStateRef = useRef<CompactUrlState | null>(initialUrlState);
  const pendingUrlHeadingRef = useRef<string | null>(initialUrlState.heading || null);
  const pendingUrlAnnotationRef = useRef<string | null>(initialUrlState.annotation || null);
  const pendingUrlBookmarkRef = useRef<string | null>(initialUrlState.bookmark || null);
  const readDocumentRequestRef = useRef<{ cacheKey: string; id: number; path: string; vaultId: string } | null>(null);
  const readDocumentRequestIdRef = useRef(0);
  const readerMarksRequestRef = useRef<{ path: string; vaultId: string } | null>(null);
  const requestedReaderUrlPathRef = useRef<string | null>(null);
  const readerCache = useReaderResourceCache();
  const [error, setError] = useState("");
  const [pendingReaderPath, setPendingReaderPath] = useState<string | null>(null);
  const {
    baseCompareSource,
    chooseCompareBase,
    chooseCompareFile,
    compareLimit,
    compareMode,
    compareResult,
    compareTargetName,
    focusCompareDocument,
    isComparing,
    markCompareSucceeded,
    refreshCompareSelection,
    resetCompare,
    restoreCompare,
    selectCompareFromReader,
    selectedCompareFiles,
    selectedCompareSources,
    setCompareResult,
    setIsComparing,
    setSyncScroll,
    syncScroll,
    toggleCompareSource: toggleCompareSourceSelection,
    updateCompareLimit,
    updateCompareMode,
  } = useCompare();
  const {
    beginScan,
    changedFileCount,
    changedFilePaths,
    failScan,
    finishScan,
    loadValidPaths,
    openingFilePath,
    openingFolderPath,
    pathInput,
    pickingFolder,
    preferAiDocs,
    scanResult,
    scanStatus,
    setChangedFileCount,
    setOpeningFilePath,
    setOpeningFolderPath,
    setPathInput,
    setPickingFolder,
    setPreferAiDocs,
    setScannedVault,
    setVaultFingerprint,
    setWatchRefresh,
    validPaths,
    vaultId,
    watchRefresh,
  } = useVault();
  const {
    clearSearchScope,
    isSearching,
    query,
    resetSearch,
    searchResults,
    searchScopeSubject,
    setIsSearching,
    setQuery,
    setSearchResults,
    setSearchScopeSubject,
  } = useSearch();
  const { commandPaletteOpen, commandQuery, closeCommandPalette, setCommandQuery } = useCommandPalette();
  const { dark, setDark, toggleTheme } = useTheme();
  const {
    activatePage,
    activatePageFromHandoff,
    activePage,
    aiContextMode,
    askPromptPrefill,
    askRemovedPaths,
    currentSubject,
    lastHandoff,
    resetWorkspaceContext,
    setAiContextMode,
    setAskPromptPrefill,
    setAskRemovedPaths,
    setCurrentSubject,
  } = useWorkspace();
  const {
    activeDocument,
    activeHeadingKey,
    clearActiveDocument,
    closeAllReaderTabs: closeAllReaderTabsState,
    closeReaderTab: closeReaderTabState,
    closedTreeKeys,
    collapseFolders,
    openDocumentInReader,
    openDocumentTabs,
    pinnedDocs,
    readerFocusMode,
    readerRightPanelTab,
    readerScrollByPathRef,
    recentFiles,
    recordReaderScroll,
    recordRecentFiles,
    resetReader,
    restoreReader,
    setActiveHeadingKey,
    setReaderFocusMode,
    setReaderRightPanelTab,
    toggleFolder,
    togglePinnedDoc,
  } = useReader();
  const activeDocumentRef = useRef<ReadResult | null>(null);
  useEffect(() => {
    activeDocumentRef.current = activeDocument;
  }, [activeDocument]);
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
    markAnnotationSaved,
    markBookmarkSaved,
    pendingSelection,
    resetMarks,
    setActiveAnnotationId,
    setActiveBookmarkId,
    setAnnotationComment,
    setAnnotationError,
    setAnnotations,
    setAnnotationSaving,
    setBookmarkColor,
    setBookmarkError,
    setBookmarks,
    setBookmarkMessage,
    setBookmarkSaving,
  } = useMarks();
  const [imageLightbox, setImageLightbox] = useState<ImageLightboxState | null>(null);
  const [imageZoom, setImageZoom] = useState(1);
  const readerScrollRef = useRef<HTMLElement | null>(null);
  const readerTabsRef = useRef<HTMLDivElement | null>(null);
  const savedPathsRef = useRef<HTMLDivElement | null>(null);
  const scrollFrame = useRef<number | null>(null);

  const activeReaderReferrers = useMemo(
    () =>
      vaultId && activeDocument
        ? [{ cacheKey: readerResourceKey(vaultId, activeDocument.path), referrer: ACTIVE_READER_REFERRER }]
        : [],
    [activeDocument?.path, vaultId],
  );
  const readerTabReferrers = useMemo(
    () =>
      vaultId
        ? openDocumentTabs.map((tab) => ({
            cacheKey: readerResourceKey(vaultId, tab.path),
            referrer: `${READER_TAB_REFERRER_PREFIX}:${tab.path}`,
          }))
        : [],
    [openDocumentTabs, vaultId],
  );
  const comparePaneReferrers = useMemo(
    () =>
      vaultId && compareResult
        ? compareResult.panes.map((pane) => ({
            cacheKey: readerResourceKey(vaultId, pane.path),
            referrer: `${COMPARE_PANE_REFERRER_PREFIX}:${pane.path}`,
          }))
        : [],
    [compareResult, vaultId],
  );

  useEffect(() => {
    readerCache.replaceReferrerScope("reader-active-document", activeReaderReferrers);
    return () => readerCache.clearReferrerScope("reader-active-document");
  }, [activeReaderReferrers, readerCache]);

  useEffect(() => {
    readerCache.replaceReferrerScope("reader-open-tabs", readerTabReferrers);
    return () => readerCache.clearReferrerScope("reader-open-tabs");
  }, [readerCache, readerTabReferrers]);

  useEffect(() => {
    readerCache.replaceReferrerScope("compare-panes", comparePaneReferrers);
    return () => readerCache.clearReferrerScope("compare-panes");
  }, [comparePaneReferrers, readerCache]);

  useEffect(() => {
    if (!imageLightbox) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setImageLightbox(null);
      }
      if (event.key === "+" || event.key === "=") {
        setImageZoom((value) => Math.min(4, value + 0.25));
      }
      if (event.key === "-") {
        setImageZoom((value) => Math.max(0.5, value - 0.25));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [imageLightbox]);

  useAutoRestoreVault({
    onPathsLoaded: (paths) => loadValidPaths(paths),
    onRestore: (candidate) => {
      void handleScan(candidate.path, {
        preserveSavedPathOrder: true,
        preferAiDocs: candidate.preferAiDocs,
      });
    },
  });

  const sources = useMemo(() => (scanResult?.sources.length ? scanResult.sources : []), [scanResult]);
  const selectedPath = pendingReaderPath || activeDocument?.path;

  const treesBySource = useMemo(() => {
    if (!scanResult) return {};
    return Object.fromEntries(sources.map((source) => [source, buildTree(scanResult.documents, source)]));
  }, [scanResult, sources]);

  const documentsBySource = useMemo(() => {
    const grouped: Record<string, DocumentSummary[]> = {};
    if (!scanResult) return grouped;
    scanResult.documents.forEach((document) => {
      grouped[document.source] ||= [];
      grouped[document.source].push(document);
    });
    Object.values(grouped).forEach((documents) => documents.sort((a, b) => a.path.localeCompare(b.path)));
    return grouped;
  }, [scanResult]);

  const compareDocumentsBySource = useMemo(() => {
    const grouped: Record<string, DocumentSummary[]> = {};
    Object.entries(documentsBySource).forEach(([source, documents]) => {
      grouped[source] = documents.filter(isTextContextDocument);
    });
    return grouped;
  }, [documentsBySource]);

  const compareSources = useMemo(
    () => sources.filter((source) => source !== "." && (compareDocumentsBySource[source] || []).length > 0),
    [compareDocumentsBySource, sources],
  );

  const documentsByPath = useMemo(() => {
    if (!scanResult) return {};
    return Object.fromEntries(scanResult.documents.map((document) => [document.path, document]));
  }, [scanResult]);

  const readerLibraryCount = useMemo(() => {
    const paths = new Set<string>();
    pinnedDocs.forEach((path) => {
      if (documentsByPath[path]) paths.add(path);
    });
    recentFiles.forEach((path) => {
      if (documentsByPath[path]) paths.add(path);
    });
    return paths.size;
  }, [documentsByPath, pinnedDocs, recentFiles]);

  const assetsByPath = useMemo(() => {
    if (!scanResult) return {};
    return Object.fromEntries(scanResult.assets.map((asset) => [asset.path, asset]));
  }, [scanResult]);

  const activeMarkdownContext = useMemo(
    () =>
      activeDocument && vaultId
        ? {
            assetsByPath,
            currentPath: activeDocument.path,
            documentsByPath,
            vaultId,
          }
        : undefined,
    [activeDocument, assetsByPath, documentsByPath, vaultId],
  );

  const markdownContextForPath = useCallback(
    (path: string) =>
      vaultId
        ? {
            assetsByPath,
            currentPath: path,
            documentsByPath,
            vaultId,
          }
        : undefined,
    [assetsByPath, documentsByPath, vaultId],
  );

  const warmReaderMarkdown = useCallback(
    (document: ReadResult, reason: string) => {
      if (!vaultId || isViewOnlyDocument(document) || document.renderer === "text") return;
      const result = warmRenderedMarkdown(document, markdownContextForPath(document.path));
      emitReaderPerf({
        kind: "markdown_render_ms",
        path: document.path,
        reason: result.cacheHit ? `${reason}:cache` : reason,
        resource: "markdown",
        value: result.durationMs,
        vaultId,
      });
      if (result.cacheHit) {
        emitReaderPerf({
          kind: "markdown_render_cache_hit",
          path: document.path,
          reason,
          resource: "markdown",
          vaultId,
        });
      }
    },
    [markdownContextForPath, vaultId],
  );

  const activeReadingOrder = useMemo(
    () => (activeDocument ? flattenDocumentTree(treesBySource[activeDocument.source] || []) : []),
    [activeDocument?.source, treesBySource],
  );

  const readerPagination = useMemo(
    () => buildReaderPagination(activeDocument, activeMarkdownContext, activeReadingOrder),
    [activeDocument, activeMarkdownContext, activeReadingOrder],
  );

  useEffect(() => {
    if (!vaultId || changedFileCount <= 0) return;
    readerCache.invalidatePaths(vaultId, changedFilePaths);
  }, [changedFileCount, changedFilePaths, readerCache, vaultId]);

  const prefetchDocument = useCallback(
    (path: string, priority: DocumentPrefetchPriority = "visible", reason = "reader") => {
      if (!vaultId || scanStatus === "scanning") return;
      const document = documentsByPath[path];
      if (!document) return;
      if (priority !== "intent" && isViewOnlyDocument(document)) return;
      const cachedDocument = readerCache.peekDocument(vaultId, path);
      if (cachedDocument) {
        warmReaderMarkdown(cachedDocument, `prefetch:${reason}`);
        if (priority === "intent") {
          readerCache.prefetchDocument(vaultId, path, {
            priority,
            reason,
          });
        }
        return;
      }
      readerCache.prefetchDocument(vaultId, path, {
        onLoaded: (loadedDocument) => warmReaderMarkdown(loadedDocument, `prefetch:${reason}`),
        priority,
        reason,
      });
    },
    [documentsByPath, readerCache, scanStatus, vaultId, warmReaderMarkdown],
  );

  const visibleLibraryPrefetchPaths = useMemo(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "library") return [];
    const paths = [
      ...pinnedDocs.filter((path) => documentsByPath[path]),
      ...recentFiles.filter((path) => documentsByPath[path]),
    ];
    return uniquePaths(paths, VISIBLE_LIBRARY_PREFETCH_LIMIT);
  }, [activePage, documentsByPath, pinnedDocs, readerRightPanelTab, recentFiles]);

  const paginationPrefetchPaths = useMemo(
    () => uniquePaths([readerPagination.previous?.path || "", readerPagination.next?.path || ""], 2),
    [readerPagination.next?.path, readerPagination.previous?.path],
  );

  useEffect(() => {
    readerCache.setDocumentPrefetchPaused(scanStatus === "scanning");
  }, [readerCache, scanStatus]);

  useEffect(() => {
    if (activePage !== "reader") return;
    paginationPrefetchPaths.forEach((path) => prefetchDocument(path, "intent", "reader-pagination"));
  }, [activePage, paginationPrefetchPaths, prefetchDocument]);

  useEffect(() => {
    if (activePage !== "reader" || !activeDocument) return;
    const activeIndex = openDocumentTabs.findIndex((tab) => tab.path === activeDocument.path);
    if (activeIndex < 0) return;
    [openDocumentTabs[activeIndex - 1]?.path, openDocumentTabs[activeIndex + 1]?.path]
      .filter((path): path is string => Boolean(path))
      .forEach((path) => prefetchDocument(path, "intent", "adjacent-reader-tab"));
  }, [activeDocument, activePage, openDocumentTabs, prefetchDocument]);

  useEffect(() => {
    if (visibleLibraryPrefetchPaths.length === 0) return undefined;
    const timer = window.setTimeout(() => {
      visibleLibraryPrefetchPaths.forEach((path) => prefetchDocument(path, "visible", "visible-reader-library"));
    }, IDLE_PREFETCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [prefetchDocument, visibleLibraryPrefetchPaths]);

  const selectedCompareDocs = useMemo(
    () => {
      const documents = selectedCompareSources
        .map((source) => documentsByPath[selectedCompareFiles[source]])
        .filter((document): document is DocumentSummary => Boolean(document));
      if (!baseCompareSource) return documents;
      return [
        ...documents.filter((document) => document.source === baseCompareSource),
        ...documents.filter((document) => document.source !== baseCompareSource),
      ];
    },
    [baseCompareSource, documentsByPath, selectedCompareFiles, selectedCompareSources],
  );

  const compareStatus = useMemo(() => compareReadiness(selectedCompareDocs, baseCompareSource), [baseCompareSource, selectedCompareDocs]);
  const activeHeading = activeDocument?.headings.find((heading) => headingKey(heading) === activeHeadingKey);
  const aiMode = aiContextMode;
  const aiBaseIncludedPaths = useMemo(
    () =>
      aiMode === "compare"
        ? compareResult?.panes.map((pane) => pane.path) || []
        : activeDocument && isTextContextDocument(activeDocument)
          ? [activeDocument.path]
          : [],
    [activeDocument, aiMode, compareResult?.panes],
  );
  const aiBaseIncludedPathKey = aiBaseIncludedPaths.join("\u0000");
  const aiIncludedPaths = useMemo(
    () => aiBaseIncludedPaths.filter((path) => !askRemovedPaths.includes(path)),
    [aiBaseIncludedPaths, askRemovedPaths],
  );
  const aiReady = aiMode === "reader" ? aiIncludedPaths.length === 1 : aiIncludedPaths.length >= 2;
  const aiReaderPath = aiMode === "reader" ? aiIncludedPaths[0] || null : null;
  const aiContextFolder = aiReaderPath ? folderPath(aiReaderPath) : null;
  const aiContextLabel =
    aiMode === "reader"
      ? aiReaderPath || "Reader context"
      : compareTargetName
        ? `Compare: ${compareTargetName}`
        : "Compare context";
  const aiWorkspace = useMemo<AIChatWorkspace>(
    () => ({
      vaultId,
      mode: aiMode,
      includedPaths: aiIncludedPaths,
      ready: aiReady,
      contextFolder: aiContextFolder,
      contextLabel: aiContextLabel,
      currentSection: aiMode === "reader" ? activeHeading?.title || null : null,
      selectedText:
        currentSubject?.selectedText && currentSubject.path && aiBaseIncludedPaths.includes(currentSubject.path)
          ? currentSubject.selectedText
          : null,
      readerPath: aiReaderPath,
      title: aiMode === "reader" ? activeDocument?.name || "Reader session" : compareTargetName || "Compare session",
      promptPrefill: askPromptPrefill?.prompt || null,
      promptPrefillKey: askPromptPrefill?.key || null,
      onRemoveIncludedPath: (path) => setAskRemovedPaths((previous) => uniquePaths([...previous, path], 100)),
      resetKey: [
        aiMode,
        aiIncludedPaths.join("\u0000"),
        aiMode === "compare" ? compareResult?.base_path || "" : "",
        aiMode === "compare" ? compareResult?.mode || "" : "",
      ].join("\u0001"),
    }),
    [
      activeDocument?.name,
      activeHeading?.title,
      aiBaseIncludedPaths,
      aiContextFolder,
      aiContextLabel,
      aiIncludedPaths,
      aiMode,
      aiReaderPath,
      aiReady,
      askPromptPrefill,
      compareResult?.base_path,
      compareResult?.mode,
      compareTargetName,
      currentSubject?.path,
      currentSubject?.selectedText,
      vaultId,
    ],
  );

  useEffect(() => {
    setAskRemovedPaths([]);
  }, [aiBaseIncludedPathKey, aiMode]);

  useEffect(() => {
    if (!activeDocument || !isTextContextDocument(activeDocument) || !activeHeading) return;
    setCurrentSubject((previous) => {
      if (!previous || previous.path !== activeDocument.path || previous.selectedText) return previous;
      if (previous.headingLine === activeHeading.line && previous.headingTitle === activeHeading.title) return previous;
      return {
        ...previous,
        headingTitle: activeHeading.title,
        headingLine: activeHeading.line,
      };
    });
  }, [activeDocument, activeHeading]);

  const treeFolderKeys = useMemo(
    () => sources.flatMap((source) => [`source:${source}`, ...collectFolderKeys(treesBySource[source] || [], `source:${source}`)]),
    [sources, treesBySource],
  );

  const workspaceSnapshot = useMemo<StoredWorkspaceState>(
    () => ({
      activePage,
      activePath: selectedPath || null,
      currentSubject,
      openTabs: uniquePaths(openDocumentTabs.map((tab) => tab.path)),
      compareLimit,
      compareMode,
      compareTargetName,
      baseCompareSource,
      selectedCompareSources,
      selectedCompareFiles,
      syncScroll,
      // Captured at render time (not effect time, as before the hook split). Scroll mutations
      // between render and effect are persisted via scheduleWorkspaceSave(nextScroll) in
      // handleReaderScroll, so the auto-save path doesn't need to re-read the ref.
      readerScrollByPath: readerScrollByPathRef.current,
      recentFiles: uniquePaths(recentFiles),
      pinnedDocs: uniquePaths(pinnedDocs, 100),
      dark,
    }),
    [
      activePage,
      baseCompareSource,
      compareLimit,
      compareMode,
      compareTargetName,
      currentSubject,
      dark,
      openDocumentTabs,
      pinnedDocs,
      recentFiles,
      selectedPath,
      selectedCompareFiles,
      selectedCompareSources,
      syncScroll,
    ],
  );

  const { scheduleSave: scheduleWorkspaceSave, setHydrated: setWorkspaceHydrated } =
    useWorkspacePersistence({ vaultId, snapshot: workspaceSnapshot });

  const urlSyncState = useMemo(
    () => ({
      page: activePage,
      doc: selectedPath || null,
      panel: readerRightPanelTab,
      heading: activePage === "reader" && !pendingReaderPath ? activeHeading?.slug || null : null,
      annotation: activePage === "reader" && !pendingReaderPath ? activeAnnotationId : null,
      bookmark: activePage === "reader" && !pendingReaderPath ? activeBookmarkId : null,
      query,
      compareFiles:
        activePage === "compare" ? selectedCompareDocs.map((document) => document.path) : [],
      compareMode,
      compareLimit,
      syncScroll,
      baseSource: baseCompareSource,
      aiContextMode,
    }),
    [
      activeAnnotationId,
      activeBookmarkId,
      activeHeading?.slug,
      activePage,
      aiContextMode,
      baseCompareSource,
      compareLimit,
      compareMode,
      pendingReaderPath,
      query,
      readerRightPanelTab,
      selectedCompareDocs,
      selectedPath,
      syncScroll,
    ],
  );

  const shouldSkipUrlSyncUpdate = useCallback((nextUrl: string) => {
    const requestedPath = requestedReaderUrlPathRef.current;
    if (!requestedPath || typeof window === "undefined") return false;
    const currentParams = new URLSearchParams(window.location.search);
    const currentDoc = currentParams.get("d") || currentParams.get("doc") || "";
    if (currentDoc !== requestedPath) return false;

    const nextParams = new URL(nextUrl, window.location.href).searchParams;
    const nextDoc = nextParams.get("d") || nextParams.get("doc") || "";
    return Boolean(nextDoc && nextDoc !== requestedPath);
  }, []);

  const { setReady: setUrlSyncReady } = useUrlSync(urlSyncState, shouldSkipUrlSyncUpdate);

  const updateActiveHeadingFromScroll = () => {
    if (!activeDocument || activePage !== "reader") return;
    const container = readerScrollRef.current;
    if (!container || activeDocument.headings.length === 0) {
      setActiveHeadingKey(null);
      return;
    }
    const headingElements = Array.from(container.querySelectorAll<HTMLElement>("[data-heading-key]"));
    if (!headingElements.length) {
      setActiveHeadingKey(null);
      return;
    }
    const containerTop = container.getBoundingClientRect().top;
    let currentKey = headingElements[0].dataset.headingKey || null;
    for (const element of headingElements) {
      const top = element.getBoundingClientRect().top - containerTop;
      if (top <= 96) {
        currentKey = element.dataset.headingKey || currentKey;
      } else {
        break;
      }
    }
    setActiveHeadingKey((previous) => (previous === currentKey ? previous : currentKey));
  };

  const scheduleActiveHeadingUpdate = () => {
    if (scrollFrame.current !== null) return;
    scrollFrame.current = window.requestAnimationFrame(() => {
      scrollFrame.current = null;
      updateActiveHeadingFromScroll();
    });
  };

  const handleReaderScroll = () => {
    if (activePage !== "reader") return;
    scheduleActiveHeadingUpdate();
    if (!activeDocument?.path || !readerScrollRef.current) return;
    const nextScroll = recordReaderScroll(activeDocument.path, readerScrollRef.current.scrollTop);
    scheduleWorkspaceSave(nextScroll);
  };

  useLayoutEffect(() => {
    if (scrollFrame.current !== null) {
      window.cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    }
    if (!activeDocument || activePage !== "reader") {
      setActiveHeadingKey(null);
      return;
    }
    const storedTop = readerScrollByPathRef.current[activeDocument.path] || 0;
    readerScrollRef.current?.scrollTo({ top: storedTop });
    setActiveHeadingKey(activeDocument.headings[0] ? headingKey(activeDocument.headings[0]) : null);
    scrollFrame.current = window.requestAnimationFrame(() => {
      scrollFrame.current = null;
      updateActiveHeadingFromScroll();
    });
    return () => {
      if (scrollFrame.current !== null) {
        window.cancelAnimationFrame(scrollFrame.current);
        scrollFrame.current = null;
      }
    };
  }, [activeDocument?.path, activePage]);

  useEffect(() => {
    const activeTab = readerTabsRef.current?.querySelector<HTMLElement>("[data-reader-tab-active='true']");
    activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [activeDocument?.path, openDocumentTabs.length]);

  useEffect(() => {
    if (!pendingReaderPath && activeDocument?.path === requestedReaderUrlPathRef.current) {
      requestedReaderUrlPathRef.current = null;
    }
  }, [activeDocument?.path, pendingReaderPath]);

  useEffect(() => {
    if (!scanResult) {
      resetCompare();
      return;
    }
    refreshCompareSelection({
      activeDocument: activeDocument || null,
      availableSources: compareSources,
      documentsBySource: compareDocumentsBySource,
    });
  }, [activeDocument, compareDocumentsBySource, compareSources, refreshCompareSelection, resetCompare, scanResult]);

  const previewRequestedReaderPath = (path: string | null) => {
    if (!path) return;
    requestedReaderUrlPathRef.current = path;
    const documentSummary = documentsByPath[path];
    const headerName = window.document.querySelector<HTMLElement>("[data-reader-header-name='true']");
    const headerPath = window.document.querySelector<HTMLElement>("[data-reader-header-path='true']");
    if (headerName) headerName.textContent = documentSummary?.name || path.split("/").filter(Boolean).pop() || path;
    if (headerPath) headerPath.textContent = path;

    window.document.querySelectorAll<HTMLElement>("[data-reader-optimistic-active='true']").forEach((element) => {
      element.dataset.readerOptimisticActive = "false";
      element.classList.remove("bg-primary", "text-primary-foreground", "hover:bg-primary");
    });
    const target = Array.from(window.document.querySelectorAll<HTMLButtonElement>("button[title]")).find(
      (button) => button.getAttribute("title") === path && button.className.includes("items-start"),
    );
    if (target) {
      target.dataset.readerOptimisticActive = "true";
      target.classList.add("bg-primary", "text-primary-foreground", "hover:bg-primary");
    }

    const url = new URL(window.location.href);
    url.searchParams.set("d", path);
    url.searchParams.delete("p");
    url.searchParams.delete("page");
    url.searchParams.delete("doc");
    url.searchParams.delete("h");
    url.searchParams.delete("heading");
    url.searchParams.delete("an");
    url.searchParams.delete("annotation");
    url.searchParams.delete("bm");
    url.searchParams.delete("bookmark");
    window.history.replaceState(window.history.state, "", url);
  };

  const rollbackRequestedReaderPath = () => {
    requestedReaderUrlPathRef.current = null;
    const committedDocument = activeDocumentRef.current;
    const headerName = window.document.querySelector<HTMLElement>("[data-reader-header-name='true']");
    const headerPath = window.document.querySelector<HTMLElement>("[data-reader-header-path='true']");
    if (headerName) headerName.textContent = committedDocument?.name || "No file selected";
    if (headerPath) {
      headerPath.textContent = committedDocument?.path || "Reader renders selected md, Obsidian md, or txt content.";
    }

    window.document.querySelectorAll<HTMLElement>("[data-reader-optimistic-active='true']").forEach((element) => {
      element.dataset.readerOptimisticActive = "false";
      element.classList.remove("bg-primary", "text-primary-foreground", "hover:bg-primary");
    });
    if (committedDocument) {
      const target = Array.from(window.document.querySelectorAll<HTMLButtonElement>("button[title]")).find(
        (button) => button.getAttribute("title") === committedDocument.path && button.className.includes("items-start"),
      );
      if (target) {
        target.dataset.readerOptimisticActive = "true";
        target.classList.add("bg-primary", "text-primary-foreground", "hover:bg-primary");
      }
    }

    const url = new URL(window.location.href);
    if (committedDocument) {
      url.searchParams.set("d", committedDocument.path);
    } else {
      url.searchParams.delete("d");
      url.searchParams.delete("doc");
    }
    url.searchParams.delete("h");
    url.searchParams.delete("heading");
    url.searchParams.delete("an");
    url.searchParams.delete("annotation");
    url.searchParams.delete("bm");
    url.searchParams.delete("bookmark");
    window.history.replaceState(window.history.state, "", url);
  };

  const releaseActiveReaderMarksLoad = () => {
    const request = readerMarksRequestRef.current;
    if (!request) return;
    readerCache.releaseMarksInFlight(request.vaultId, request.path, ACTIVE_READER_MARKS_REFERRER);
    readerMarksRequestRef.current = null;
  };

  const startReaderMarksLoad = (selectedVaultId: string, path: string, summary?: DocumentSummary) => {
    if (summary && !isTextContextDocument(summary)) {
      releaseActiveReaderMarksLoad();
      return;
    }

    const current = readerMarksRequestRef.current;
    if (current && current.vaultId === selectedVaultId && current.path === path) {
      return;
    }
    if (current && (current.vaultId !== selectedVaultId || current.path !== path)) {
      readerCache.releaseMarksInFlight(current.vaultId, current.path, ACTIVE_READER_MARKS_REFERRER);
      readerMarksRequestRef.current = null;
    }

    readerMarksRequestRef.current = { path, vaultId: selectedVaultId };
    readerCache
      .loadMarks(selectedVaultId, path, { referrer: ACTIVE_READER_MARKS_REFERRER })
      .catch(() => undefined)
      .finally(() => {
        if (readerMarksRequestRef.current?.vaultId === selectedVaultId && readerMarksRequestRef.current.path === path) {
          readerCache.releaseMarksInFlight(selectedVaultId, path, ACTIVE_READER_MARKS_REFERRER);
          readerMarksRequestRef.current = null;
        }
      });
  };

  const openDocument = async (
    path: string,
    selectedVaultId = vaultId,
    options: { documentSummary?: DocumentSummary; originPage?: WorkspacePage } = {},
  ) => {
    if (!selectedVaultId) throw new Error("Scan a docs folder first");
    const openStartedAt = performance.now();

    const recordDocumentPaint = (document: ReadResult, reason: string) => {
      window.requestAnimationFrame(() => {
        emitReaderPerf({
          kind: "click_to_document_paint_ms",
          path: document.path,
          reason,
          resource: "document",
          value: performance.now() - openStartedAt,
          vaultId: selectedVaultId,
        });
        startReaderMarksLoad(selectedVaultId, document.path, options.documentSummary || documentsByPath[document.path]);
      });
    };

    const applyOpenedDocument = (document: ReadResult, reason: string) => {
      openDocumentInReader(document);
      setPendingReaderPath(null);
      setCurrentSubject(subjectFromDocument(document, options.originPage || "reader"));
      setAskRemovedPaths([]);
      focusCompareDocument(document);
      recordDocumentPaint(document, reason);
    };

    setError("");
    setCompareResult(null);
    setIsComparing(false);
    previewRequestedReaderPath(path);
    setPendingReaderPath(path);
    const requestId = readDocumentRequestIdRef.current + 1;
    readDocumentRequestIdRef.current = requestId;

    const cacheKey = readerResourceKey(selectedVaultId, path);
    const previousRequest = readDocumentRequestRef.current;
    if (previousRequest && previousRequest.cacheKey !== cacheKey) {
      readerCache.releaseInFlight("document", previousRequest.vaultId, previousRequest.path, ACTIVE_READER_REQUEST_REFERRER);
      readDocumentRequestRef.current = null;
    }

    const cachedDocument = readerCache.getDocument(selectedVaultId, path);
    if (cachedDocument) {
      if (readDocumentRequestIdRef.current !== requestId) {
        emitReaderPerf({
          kind: "stale_response_ignored",
          path,
          resource: "document",
          vaultId: selectedVaultId,
        });
        throw staleRequestError();
      }
      applyOpenedDocument(cachedDocument, "cache");
      readerCache
        .revalidateDocument(selectedVaultId, path)
        .then((revalidatedDocument) => {
          if (!revalidatedDocument || activeDocumentRef.current?.path !== path) return;
          applyOpenedDocument(revalidatedDocument, "swr");
        })
        .catch((revalidationError) => {
          if (!isAbortLikeError(revalidationError)) {
            console.warn("Reader document revalidation failed", revalidationError);
          }
        });
      return cachedDocument;
    }

    readerCache.cancelLowPriorityDocumentPrefetches({ vaultId: selectedVaultId, path });

    readDocumentRequestRef.current = { cacheKey, id: requestId, path, vaultId: selectedVaultId };

    try {
      const document = await readerCache.loadDocument(selectedVaultId, path, { referrer: ACTIVE_READER_REQUEST_REFERRER });
      if (readDocumentRequestRef.current?.id !== requestId) {
        emitReaderPerf({
          kind: "stale_response_ignored",
          path,
          resource: "document",
          vaultId: selectedVaultId,
        });
        throw staleRequestError();
      }
      applyOpenedDocument(document, "read");
      return document;
    } catch (openError) {
      if (!isAbortLikeError(openError) && readDocumentRequestRef.current?.id === requestId) {
        releaseActiveReaderMarksLoad();
        rollbackRequestedReaderPath();
      }
      throw openError;
    } finally {
      if (readDocumentRequestRef.current?.id === requestId) {
        readerCache.releaseInFlight("document", selectedVaultId, path, ACTIVE_READER_REQUEST_REFERRER);
        readDocumentRequestRef.current = null;
        setPendingReaderPath((current) => (current === path ? null : current));
      }
    }
  };

  const openReaderTab = (path: string) => {
    activatePage("reader");
    if (activeDocument?.path === path) {
      setPendingReaderPath(null);
      setAskRemovedPaths([]);
      setCurrentSubject(subjectFromDocument(activeDocument, "reader"));
      return;
    }
    void openDocument(path).catch((openError) => {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open tab");
    });
  };

  const closeReaderTab = (path: string) => {
    const index = openDocumentTabs.findIndex((tab) => tab.path === path);
    if (index < 0) return;

    const remaining = openDocumentTabs.filter((tab) => tab.path !== path);
    closeReaderTabState(path);

    if (activeDocument?.path !== path) return;
    const fallback = remaining[Math.min(index, remaining.length - 1)];
    if (!fallback) {
      setPendingReaderPath(null);
      releaseActiveReaderMarksLoad();
      setCurrentSubject(null);
      return;
    }

    void openDocument(fallback.path).catch((openError) => {
      if (isAbortLikeError(openError)) return;
      clearActiveDocument();
      setError(openError instanceof Error ? openError.message : "Could not open next tab");
    });
  };

  const closeAllReaderTabs = () => {
    setPendingReaderPath(null);
    if (readDocumentRequestRef.current) {
      readerCache.releaseInFlight(
        "document",
        readDocumentRequestRef.current.vaultId,
        readDocumentRequestRef.current.path,
        ACTIVE_READER_REQUEST_REFERRER,
      );
    }
    readDocumentRequestRef.current = null;
    releaseActiveReaderMarksLoad();
    closeAllReaderTabsState();
    setCurrentSubject(null);
    setAskRemovedPaths([]);
  };

  const handleScan = async (
    requestedPath = pathInput,
    options: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean } = {},
  ) => {
    const scanPath = requestedPath.trim();
    if (!scanPath) return;
    const scanPreferAiDocs = options.preferAiDocs ?? preferAiDocs;
    beginScan(scanPath, scanPreferAiDocs);
    setWorkspaceHydrated(false);
    setError("");
    resetSearch();
    resetCompare();
    setPendingReaderPath(null);
    if (readDocumentRequestRef.current) {
      readerCache.releaseInFlight(
        "document",
        readDocumentRequestRef.current.vaultId,
        readDocumentRequestRef.current.path,
        ACTIVE_READER_REQUEST_REFERRER,
      );
    }
    readDocumentRequestRef.current = null;
    releaseActiveReaderMarksLoad();
    readerCache.clearAll();
    resetWorkspaceContext();
    resetReader();
    resetMarks();
    try {
      const result = await scan(scanPath, scanPreferAiDocs);
      const restored = loadWorkspaceState(result.vault_id);
      const urlState = pendingInitialUrlStateRef.current;
      const resultDocumentsByPath = Object.fromEntries(result.documents.map((document) => [document.path, document]));
      const urlDocument =
        urlState?.doc && resultDocumentsByPath[urlState.doc]
          ? resultDocumentsByPath[urlState.doc]
          : null;
      const urlCompareDocs = uniquePaths(urlState?.compareFiles || [], urlState?.compareLimit || 12)
        .map((path) => resultDocumentsByPath[path])
        .filter((document): document is DocumentSummary => Boolean(document) && isTextContextDocument(document));
      const urlCompareSources = uniquePaths(urlCompareDocs.map((document) => document.source), urlState?.compareLimit || 12);
      const urlCompareFiles = Object.fromEntries(urlCompareDocs.map((document) => [document.source, document.path]));
      const urlBaseSource =
        urlState?.baseSource && urlCompareSources.includes(urlState.baseSource)
          ? urlState.baseSource
          : urlCompareDocs[0]?.source || "";
      const nextCompareLimit = normalizeCompareLimit(urlState?.compareLimit || restored?.compareLimit || 3);
      const nextCompareMode = urlState?.compareMode || restored?.compareMode || "side-by-side";
      const nextSyncScroll = urlState?.syncScroll ?? restored?.syncScroll ?? true;
      const restoredTabs = uniquePaths(restored?.openTabs || [])
        .map((path) => resultDocumentsByPath[path])
        .filter((document): document is DocumentSummary => Boolean(document));
      const restoredRecent = uniquePaths(restored?.recentFiles || []).filter((path) => Boolean(resultDocumentsByPath[path]));
      const restoredPinned = uniquePaths(restored?.pinnedDocs || [], 100).filter((path) => Boolean(resultDocumentsByPath[path]));
      const restoredSubject =
        restored?.currentSubject && resultDocumentsByPath[restored.currentSubject.path]
          ? restored.currentSubject
          : null;
      const restoredCompareSources = (restored?.selectedCompareSources || []).filter((source) => result.sources.includes(source));
      const restoredCompareFiles = Object.fromEntries(
        Object.entries(restored?.selectedCompareFiles || {}).filter(([, path]) => Boolean(resultDocumentsByPath[path])),
      );
      const restoredActivePath =
        urlDocument?.path ||
        urlCompareDocs[0]?.path ||
        (restored?.activePath && resultDocumentsByPath[restored.activePath]
          ? restored.activePath
          : restoredTabs[0]?.path || result.documents[0]?.path || "");
      const nextCompareSources = urlCompareSources.length > 0 ? urlCompareSources.slice(0, nextCompareLimit) : restoredCompareSources;
      const nextCompareFiles = urlCompareSources.length > 0 ? urlCompareFiles : restoredCompareFiles;
      const nextBaseCompareSource = urlBaseSource || restored?.baseCompareSource || "";
      const nextCompareState = {
        compareLimit: nextCompareLimit,
        compareMode: nextCompareMode,
        compareTargetName: urlCompareDocs[0]?.name || restored?.compareTargetName || "",
        baseCompareSource: nextBaseCompareSource,
        selectedCompareSources: nextCompareSources,
        selectedCompareFiles: nextCompareFiles,
        syncScroll: nextSyncScroll,
      };
      const nextActivePage = urlState?.page || restored?.activePage || "reader";
      if (urlState?.query !== undefined) {
        setQuery(urlState.query);
      }
      pendingUrlHeadingRef.current = urlState?.heading || null;
      pendingUrlAnnotationRef.current = urlState?.annotation || null;
      pendingUrlBookmarkRef.current = urlState?.bookmark || null;
      setScannedVault(result);
      restoreReader({
        openTabs: restoredTabs,
        recentFiles: restoredRecent,
        pinnedDocs: restoredPinned,
        scrollByPath: restored?.readerScrollByPath || {},
        panel: urlState?.panel || "outline",
      });
      restoreCompare(nextCompareState);
      saveLastWorkspaceVault(scanPath, scanPreferAiDocs, result.vault_id);
      getVaultFingerprint(result.vault_id)
        .then((fingerprintResult) => {
          setVaultFingerprint(fingerprintResult);
          setChangedFileCount(0);
        })
        .catch(() => {
          setVaultFingerprint(null);
        });
      if (typeof restored?.dark === "boolean") {
        setDark(restored.dark);
      }
      const savedPaths = await getValidPaths();
      loadValidPaths(savedPaths.paths, { preserveOrder: options.preserveSavedPathOrder });
      finishScan(result);
      if (restoredActivePath) {
        await openDocument(restoredActivePath, result.vault_id, { documentSummary: resultDocumentsByPath[restoredActivePath] });
        restoreCompare(nextCompareState);
      }
      if (restoredSubject) {
        setCurrentSubject(restoredSubject);
      }
      if (restoredActivePath) {
        recordRecentFiles([restoredActivePath, ...restoredRecent]);
      }
      activatePage(nextActivePage);
      setWorkspaceHydrated(true);
      pendingInitialUrlStateRef.current = null;
      setUrlSyncReady(true);
      if (nextActivePage === "compare" && urlCompareDocs.length >= 2) {
        setIsComparing(true);
        try {
          const orderedDocs = nextBaseCompareSource
            ? [
                ...urlCompareDocs.filter((document) => document.source === nextBaseCompareSource),
                ...urlCompareDocs.filter((document) => document.source !== nextBaseCompareSource),
              ]
            : urlCompareDocs;
          const compare = await compareSelected(result.vault_id, orderedDocs.map((document) => document.path), nextCompareMode, nextSyncScroll);
          markCompareSucceeded(compare, { baseSource: nextBaseCompareSource || compare.panes[0]?.source || "" });
        } catch (compareError) {
          setError(compareError instanceof Error ? compareError.message : "Could not restore compare URL");
        } finally {
          setIsComparing(false);
        }
      } else if (nextActivePage === "compare" && urlDocument && isTextContextDocument(urlDocument)) {
        setIsComparing(true);
        try {
          const compare = await compareSiblings(result.vault_id, urlDocument.path, nextSyncScroll, nextCompareLimit, nextCompareMode);
          markCompareSucceeded(compare, { baseSource: compare.panes[0]?.source || "" });
        } catch (compareError) {
          setError(compareError instanceof Error ? compareError.message : "Could not restore compare URL");
        } finally {
          setIsComparing(false);
        }
      }
      if (nextActivePage === "search" && urlState?.query?.trim()) {
        setIsSearching(true);
        try {
          setSearchResults(await searchDocs(result.vault_id, urlState.query));
        } catch (searchError) {
          setError(searchError instanceof Error ? searchError.message : "Could not restore search URL");
        } finally {
          setIsSearching(false);
        }
      }
    } catch (scanError) {
      setWorkspaceHydrated(false);
      failScan();
      setError(scanError instanceof Error ? scanError.message : "Scan failed");
    }
  };

  const handleRemoveValidPath = async (entry: PathEntry) => {
    setError("");
    try {
      const result = await deleteValidPath(entry.path, entry.vault_root);
      loadValidPaths(result.paths);
      clearLastWorkspaceVault(entry.path);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove saved path");
    }
  };

  const handleOpenFolder = async (path: string) => {
    const targetPath = path.trim();
    if (!targetPath) return;
    setError("");
    setOpeningFolderPath(targetPath);
    try {
      await openFolder(targetPath);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Could not open folder");
    } finally {
      setOpeningFolderPath("");
    }
  };

  const handleRevealDocument = (path: string) => {
    const target = absoluteVaultPath(scanResult?.root, path);
    void handleOpenFolder(target);
  };

  const handleOpenFile = async (path: string) => {
    const targetPath = path.trim();
    if (!vaultId || !targetPath) return;
    setError("");
    setOpeningFilePath(targetPath);
    try {
      await openFile(vaultId, targetPath);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Could not open file");
    } finally {
      setOpeningFilePath("");
    }
  };

  const handleRefreshChangedFiles = () => {
    if (!pathInput.trim()) return;
    void handleScan(pathInput, { preserveSavedPathOrder: true, preferAiDocs });
  };

  const handlePickFolder = async () => {
    const startPath = (scanResult?.root || pathInput).trim();
    setError("");
    setPickingFolder(true);
    try {
      const result = await pickFolder(startPath);
      setPathInput(result.path);
    } catch (pickError) {
      const message = pickError instanceof Error ? pickError.message : "Could not pick folder";
      if (!/cancelled/i.test(message)) {
        setError(message);
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleSearch = async () => {
    if (!query.trim() || !vaultId) return;
    setError("");
    setIsSearching(true);
    activatePage("search");
    try {
      setSearchResults(await searchDocs(vaultId, query));
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Search failed");
    } finally {
      setIsSearching(false);
    }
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
    activatePage("reader");
    try {
      const document = activeDocument?.path === match.path ? activeDocument : await openDocument(match.path, vaultId, { originPage: "search" });
      const heading =
        (match.heading_slug
          ? document.headings.find((item) => item.slug === match.heading_slug)
          : undefined) ||
        (match.heading_line
          ? document.headings.find((item) => item.line === match.heading_line)
          : undefined) ||
        (match.heading
          ? document.headings.find((item) => item.title === match.heading)
          : undefined) ||
        null;
      setCurrentSubject(subjectFromDocument(document, "search", { heading }));
      scrollToSearchMatch(document, match);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open search result");
    }
  };

  const handleCompare = async () => {
    if (!compareStatus.ready || !vaultId || selectedCompareDocs.some(isViewOnlyDocument)) return;
    setError("");
    activatePage("compare");
    setCompareResult(null);
    setIsComparing(true);
    try {
      const result = await compareSelected(vaultId, selectedCompareDocs.map((document) => document.path), compareMode, syncScroll);
      markCompareSucceeded(result);
      setAskRemovedPaths([]);
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : "Compare failed");
    } finally {
      setIsComparing(false);
    }
  };

  const updateCompareFile = (source: string, path: string) => {
    chooseCompareFile(source, path, compareDocumentsBySource);
  };

  const handleCompareSameFilename = async () => {
    const baseDocument = selectedCompareDocs.find((document) => document.source === baseCompareSource);
    const basePath =
      baseDocument?.path ||
      (activeDocument?.source === baseCompareSource ? activeDocument.path : undefined) ||
      selectedCompareDocs[0]?.path ||
      activeDocument?.path;
    if (!basePath || !vaultId) return;
    const baseSummary = baseDocument || documentsByPath[basePath];
    if (isViewOnlyDocument(baseSummary)) {
      setError("Compare is available for Markdown and text files.");
      return;
    }
    setError("");
    activatePage("compare");
    setCompareResult(null);
    setIsComparing(true);
    try {
      const result = await compareSiblings(vaultId, basePath, syncScroll, compareLimit, compareMode);
      markCompareSucceeded(result, { baseSource: result.panes[0]?.source || "" });
      setAskRemovedPaths([]);
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : "Compare same filename failed");
    } finally {
      setIsComparing(false);
    }
  };

  const startCompareFromReader = () => {
    if (!activeDocument) return;
    if (isViewOnlyDocument(activeDocument)) {
      setError("Compare is available for Markdown and text files.");
      return;
    }
    const availableSources = compareSources.filter((source) => (compareDocumentsBySource[source] || []).length > 0);
    selectCompareFromReader(activeDocument, availableSources, compareDocumentsBySource);
    setAskRemovedPaths([]);
    const subject = subjectFromDocument(activeDocument, "reader");
    setCurrentSubject(subject);
    activatePageFromHandoff({
      fromPage: "reader",
      toPage: "compare",
      subjectPath: activeDocument.path,
      detail: `base: ${activeDocument.name}`,
    });
  };

  const collapseAllFolders = () => {
    collapseFolders(treeFolderKeys);
  };

  const scrollToHeading = (heading: Heading) => {
    const targetKey = headingKey(heading);
    const scroll = () => {
      const target = readerScrollRef.current?.querySelector<HTMLElement>(`#${headingDomId(heading)}`);
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    setActiveHeadingKey(targetKey);
    if (activePage !== "reader") {
      activatePage("reader");
      window.requestAnimationFrame(() => window.requestAnimationFrame(scroll));
      return;
    }
    scroll();
  };

  const focusReaderMark = (kind: "annotation" | "bookmark", id: string) => {
    const safeId = CSS.escape(id);
    const selector = kind === "annotation" ? `[data-annotation-id="${safeId}"]` : `[data-bookmark-id="${safeId}"]`;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = readerScrollRef.current?.querySelector<HTMLElement>(selector);
        if (!target) return;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.focus({ preventScroll: true });
      });
    });
  };

  const focusReaderCard = (kind: "annotation" | "bookmark", id: string) => {
    const safeId = CSS.escape(id);
    const selector = kind === "annotation" ? `[data-annotation-card-id="${safeId}"]` : `[data-bookmark-card-id="${safeId}"]`;
    const focusCard = (attempt = 0) => {
      window.requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(selector);
        if (!target) {
          if (attempt < 5) focusCard(attempt + 1);
          return;
        }
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
      });
    };
    focusCard();
  };

  const scrollToAnnotation = (annotationId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
    const { focusMark = true, focusCard = true } = options;
    activatePage("reader");
    setReaderRightPanelTab("annotations");
    setActiveAnnotationId(annotationId);
    setActiveBookmarkId(null);
    if (focusMark) focusReaderMark("annotation", annotationId);
    if (focusCard) focusReaderCard("annotation", annotationId);
  };

  const scrollToBookmark = (bookmarkId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
    const { focusMark = true, focusCard = true } = options;
    activatePage("reader");
    setReaderRightPanelTab("bookmarks");
    setActiveBookmarkId(bookmarkId);
    setActiveAnnotationId(null);
    if (focusMark) focusReaderMark("bookmark", bookmarkId);
    if (focusCard) focusReaderCard("bookmark", bookmarkId);
  };

  useEffect(() => {
    if (!activeDocument || activePage !== "reader") return;
    const headingSlug = pendingUrlHeadingRef.current;
    if (headingSlug) {
      pendingUrlHeadingRef.current = null;
      const heading = activeDocument.headings.find((item) => item.slug === headingSlug);
      if (heading) scrollToHeading(heading);
    }
    const annotationId = pendingUrlAnnotationRef.current;
    if (annotationId) {
      pendingUrlAnnotationRef.current = null;
      setReaderRightPanelTab("annotations");
      setActiveAnnotationId(annotationId);
      setActiveBookmarkId(null);
    }
    const bookmarkId = pendingUrlBookmarkRef.current;
    if (bookmarkId) {
      pendingUrlBookmarkRef.current = null;
      setReaderRightPanelTab("bookmarks");
      setActiveBookmarkId(bookmarkId);
      setActiveAnnotationId(null);
    }
  }, [activeDocument, activePage]);

  useEffect(() => {
    if (activePage !== "reader" || !activeAnnotationId) return;
    if (annotations.some((annotation) => annotation.id === activeAnnotationId)) {
      focusReaderMark("annotation", activeAnnotationId);
    }
  }, [activeAnnotationId, activePage, annotations]);

  useEffect(() => {
    if (activePage !== "reader" || !activeBookmarkId) return;
    if (bookmarks.some((bookmark) => bookmark.id === activeBookmarkId)) {
      focusReaderMark("bookmark", activeBookmarkId);
    }
  }, [activeBookmarkId, activePage, bookmarks]);

  useEffect(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "annotations" || !activeAnnotationId) return;
    if (annotations.some((annotation) => annotation.id === activeAnnotationId)) {
      focusReaderCard("annotation", activeAnnotationId);
    }
  }, [activeAnnotationId, activePage, annotations, readerRightPanelTab]);

  useEffect(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "bookmarks" || !activeBookmarkId) return;
    if (bookmarks.some((bookmark) => bookmark.id === activeBookmarkId)) {
      focusReaderCard("bookmark", activeBookmarkId);
    }
  }, [activeBookmarkId, activePage, bookmarks, readerRightPanelTab]);

  const openAndScrollToAnnotation = async (annotation: Annotation) => {
    activatePage("reader");
    try {
      if (activeDocument?.path !== annotation.path) {
        await openDocument(annotation.path);
      }
      scrollToAnnotation(annotation.id);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open annotation");
    }
  };

  const openAndScrollToBookmark = async (bookmark: Bookmark) => {
    activatePage("reader");
    try {
      if (activeDocument?.path !== bookmark.path) {
        await openDocument(bookmark.path);
      }
      scrollToBookmark(bookmark.id);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open bookmark");
    }
  };

  const handoffReaderToSearch = (selection?: ReaderSelection) => {
    if (!activeDocument) return;
    if (!isTextContextDocument(activeDocument)) {
      setError("Search handoff is available for Markdown and text files.");
      return;
    }
    const subject = selection
      ? subjectFromSelection(activeDocument, selection, "reader")
      : subjectFromDocument(activeDocument, "reader");
    setCurrentSubject(subject);
    setSearchScopeSubject(subject);
    if (selection?.selected_text.trim()) {
      setQuery(compactChipText(selection.selected_text, 240));
    }
    activatePageFromHandoff({
      fromPage: "reader",
      toPage: "search",
      subjectPath: activeDocument.path,
      detail: selection?.selected_text.trim()
        ? `query: "${compactChipText(selection.selected_text, 80)}"`
        : `scope: ${activeDocument.name}`,
    });
  };

  const handoffReaderToAsk = (selection?: ReaderSelection) => {
    if (!activeDocument) return;
    if (!isTextContextDocument(activeDocument)) {
      setError("Ask context is available for Markdown and text files.");
      return;
    }
    const subject = selection
      ? subjectFromSelection(activeDocument, selection, "reader")
      : subjectFromDocument(activeDocument, "reader");
    setCurrentSubject(subject);
    setAiContextMode("reader");
    setAskRemovedPaths([]);
    if (selection?.selected_text.trim()) {
      setAskPromptPrefill({
        key: `${activeDocument.path}:${selection.start_offset}:${selection.end_offset}:${Date.now()}`,
        prompt: askSelectionPrompt(selection),
      });
    }
    activatePageFromHandoff({
      fromPage: "reader",
      toPage: "ask",
      subjectPath: activeDocument.path,
      detail: selection?.selected_text.trim()
        ? `selection: "${compactChipText(selection.selected_text, 80)}"`
        : `file: ${activeDocument.name}`,
    });
  };

  const saveAnnotationFromSelection = async (selection: ReaderSelection, comment: string): Promise<ReaderMarkSaveResult> => {
    if (!activeDocument || !vaultId || !isTextContextDocument(activeDocument)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      return { ok: false, error: "Comment is required." };
    }
    setAnnotationSaving(true);
    setAnnotationError("");
    try {
      const result = await createAnnotation(vaultId, {
        ...selection,
        path: activeDocument.path,
        comment: trimmedComment,
      });
      const saved = result.annotations[result.annotations.length - 1];
      markAnnotationSaved(result.annotations, saved?.id || null);
      if (saved) {
        activatePage("reader");
        focusReaderMark("annotation", saved.id);
      }
      return { ok: true };
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save annotation";
      setAnnotationError(message);
      return { ok: false, error: message };
    } finally {
      setAnnotationSaving(false);
    }
  };

  const saveBookmarkFromSelection = async (
    selection: ReaderSelection,
    message: string,
    color: BookmarkColor,
  ): Promise<ReaderMarkSaveResult> => {
    if (!activeDocument || !vaultId || !isTextContextDocument(activeDocument)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return { ok: false, error: "Bookmark message is required." };
    }
    setBookmarkSaving(true);
    setBookmarkError("");
    try {
      const result = await createBookmark(vaultId, {
        ...selection,
        path: activeDocument.path,
        message: trimmedMessage,
        color,
      });
      const saved = result.bookmarks[result.bookmarks.length - 1];
      markBookmarkSaved(result.bookmarks, saved?.id || null);
      if (saved) {
        activatePage("reader");
        focusReaderMark("bookmark", saved.id);
      }
      return { ok: true };
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save bookmark";
      setBookmarkError(message);
      return { ok: false, error: message };
    } finally {
      setBookmarkSaving(false);
    }
  };

  const handleSaveAnnotation = async () => {
    if (!pendingSelection) return;
    const result = await saveAnnotationFromSelection(pendingSelection, annotationComment);
    if (result.ok) {
      setReaderRightPanelTab("annotations");
    }
  };

  const handleSaveBookmark = async () => {
    if (!pendingSelection) return;
    const result = await saveBookmarkFromSelection(pendingSelection, bookmarkMessage, bookmarkColor);
    if (result.ok) {
      setReaderRightPanelTab("bookmarks");
    }
  };

  const handleToggleAnnotationResolved = async (annotation: Annotation) => {
    if (!vaultId) return;
    setAnnotationError("");
    try {
      const result = await updateAnnotation(vaultId, annotation.path, annotation.id, { resolved: !annotation.resolved });
      setAnnotations(result.annotations);
    } catch (updateError) {
      setAnnotationError(updateError instanceof Error ? updateError.message : "Could not update annotation");
    }
  };

  const handleDeleteAnnotation = async (annotation: Annotation) => {
    if (!vaultId) return;
    setAnnotationError("");
    try {
      const result = await deleteAnnotation(vaultId, annotation.path, annotation.id);
      setAnnotations(result.annotations);
    } catch (deleteError) {
      setAnnotationError(deleteError instanceof Error ? deleteError.message : "Could not delete annotation");
    }
  };

  const handleUpdateBookmark = async (bookmark: Bookmark, message: string, color: BookmarkColor) => {
    if (!vaultId) return;
    setBookmarkError("");
    try {
      const result = await updateBookmark(vaultId, bookmark.path, bookmark.id, { message: message.trim(), color });
      setBookmarks(result.bookmarks);
      setActiveBookmarkId(bookmark.id);
    } catch (updateError) {
      setBookmarkError(updateError instanceof Error ? updateError.message : "Could not update bookmark");
    }
  };

  const handleDeleteBookmark = async (bookmark: Bookmark) => {
    if (!vaultId) return;
    setBookmarkError("");
    try {
      const result = await deleteBookmark(vaultId, bookmark.path, bookmark.id);
      setBookmarks(result.bookmarks);
      setActiveBookmarkId((previous) => (previous === bookmark.id ? null : previous));
    } catch (deleteError) {
      setBookmarkError(deleteError instanceof Error ? deleteError.message : "Could not delete bookmark");
    }
  };

  const scrollSavedPathTabs = (direction: "left" | "right") => {
    const element = savedPathsRef.current;
    if (!element) return;
    const distance = Math.max(240, Math.floor(element.clientWidth * 0.75));
    element.scrollBy({ left: direction === "left" ? -distance : distance, behavior: "smooth" });
  };

  const openMarkdownLink = async (path: string, headingSlug: string, headingTitle: string) => {
    setError("");
    activatePage("reader");
    try {
      const nextDocument = activeDocument?.path === path ? activeDocument : await openDocument(path);
      const targetHeading =
        headingSlug || headingTitle
          ? nextDocument.headings.find((heading) => heading.slug === headingSlug) || bestHeading(nextDocument.headings, headingTitle)
          : null;
      if (targetHeading) {
        setActiveHeadingKey(headingKey(targetHeading));
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            readerScrollRef.current
              ?.querySelector<HTMLElement>(`#${headingDomId(targetHeading)}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        });
      }
    } catch (linkError) {
      if (isAbortLikeError(linkError)) return;
      setError(linkError instanceof Error ? linkError.message : "Could not open linked document");
    }
  };

  const handleMarkdownClick: MarkdownClickHandler = (event) => {
    if (handleMarkdownCopyClick(event)) return;

    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;

    const imageElement = target.closest<HTMLElement>("[data-image-src]");
    if (imageElement && event.currentTarget.contains(imageElement)) {
      event.preventDefault();
      setImageZoom(1);
      setImageLightbox({
        alt: imageElement.dataset.imageAlt || "Image",
        path: imageElement.dataset.imagePath || imageElement.dataset.imageSrc || "Image",
        src: imageElement.dataset.imageSrc || "",
      });
      return;
    }

    const linkElement = target.closest<HTMLElement>("[data-doc-path]");
    if (linkElement && event.currentTarget.contains(linkElement)) {
      event.preventDefault();
      const path = linkElement.dataset.docPath;
      if (path) {
        void openMarkdownLink(path, linkElement.dataset.headingSlug || "", linkElement.dataset.headingTitle || "");
      }
    }
  };

  const headerFolderTarget = (scanResult?.root || pathInput).trim();
  const readerLayoutFocused = activePage === "reader" && readerFocusMode;
  const commandItems: CommandPaletteItem[] = [
    {
      id: "scan-folder",
      label: "Scan selected folder",
      detail: pathInput.trim() || "No folder selected",
      disabled: !pathInput.trim() || scanStatus === "scanning",
      run: () => void handleScan(),
    },
    {
      id: "search-vault",
      label: query.trim() ? `Search vault for "${query.trim()}"` : "Open Search",
      detail: vaultId ? "Search loaded documents" : "Scan a vault first",
      disabled: !vaultId,
      run: () => (query.trim() ? void handleSearch() : activatePage("search")),
    },
    {
      id: "compare-current",
      label: "Compare current file",
      detail: activeDocument?.path || "No reader file selected",
      disabled: !activeDocument || isViewOnlyDocument(activeDocument),
      run: startCompareFromReader,
    },
    {
      id: "ask-ai",
      label: "Ask AI",
      detail: aiReady ? `${aiIncludedPaths.length} path${aiIncludedPaths.length === 1 ? "" : "s"} included` : "Open a file or compare result first",
      disabled: !aiReady,
      run: () => activatePage("ask"),
    },
    {
      id: "open-current-editor",
      label: "Open current file in editor",
      detail: activeDocument?.path || "No reader file selected",
      disabled: !activeDocument,
      run: () => activeDocument && void handleOpenFile(activeDocument.path),
    },
    {
      id: "reveal-folder",
      label: "Reveal active folder",
      detail: headerFolderTarget || "No folder selected",
      disabled: !headerFolderTarget,
      run: () => void handleOpenFolder(headerFolderTarget),
    },
    {
      id: "toggle-theme",
      label: "Toggle theme",
      detail: dark ? "Switch to light" : "Switch to dark",
      run: toggleTheme,
    },
    ...pinnedDocs
      .filter((path) => documentsByPath[path])
      .slice(0, 8)
      .map((path) => ({
        id: `pin:${path}`,
        label: `Open pinned: ${documentsByPath[path].name}`,
        detail: path,
        run: () => openReaderTab(path),
      })),
    ...recentFiles
      .filter((path) => documentsByPath[path])
      .slice(0, 8)
      .map((path) => ({
        id: `recent:${path}`,
        label: `Open recent: ${documentsByPath[path].name}`,
        detail: path,
        run: () => openReaderTab(path),
      })),
    ...(activeDocument?.headings || []).slice(0, 12).map((heading) => ({
      id: `heading:${heading.line}:${heading.slug}`,
      label: `Jump heading: ${heading.title}`,
      detail: activeDocument?.path || "",
      run: () => scrollToHeading(heading),
    })),
  ];

  return (
    <AIChatProvider workspace={aiWorkspace}>
    <div className="grid h-screen grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
      <CommandPalette
        items={commandItems}
        onClose={closeCommandPalette}
        open={commandPaletteOpen}
        query={commandQuery}
        onQueryChange={setCommandQuery}
      />
      <header className="border-b bg-background">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <div className="mr-2 whitespace-nowrap text-sm font-bold">Docs Workbench</div>
          <div className="flex min-w-[280px] flex-1 items-center gap-2">
            <Input
              list="valid-scan-paths"
              className="min-w-0 flex-1"
              placeholder="/path/to/project, C:/Users/.../docs, or an ai_docs folder"
              value={pathInput}
              onChange={(event) => setPathInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleScan();
              }}
            />
            <Button
              variant="secondary"
              disabled={pickingFolder || scanStatus === "scanning"}
              onClick={() => void handlePickFolder()}
              title="Get folder path"
            >
              {pickingFolder ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Folder className="h-4 w-4" />}
              {pickingFolder ? "Getting path..." : "Get folder path"}
            </Button>
          </div>
          <datalist id="valid-scan-paths">
            {validPaths.map((entry) => (
              <option key={`${entry.path}-${entry.vault_root}`} label={entry.vault_root} value={entry.path} />
            ))}
          </datalist>
          <label className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground">
            <input
              checked={preferAiDocs}
              className="h-4 w-4 accent-primary"
              type="checkbox"
              onChange={(event) => setPreferAiDocs(event.target.checked)}
            />
            Prefer ai_docs
          </label>
          <Button disabled={scanStatus === "scanning" || !pathInput.trim()} onClick={() => void handleScan()} title="Scan selected folder">
            {scanStatus === "scanning" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
            Scan
          </Button>
          <label className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground">
            <input
              checked={watchRefresh}
              disabled={!vaultId}
              className="h-4 w-4 accent-primary"
              type="checkbox"
              onChange={(event) => setWatchRefresh(event.target.checked)}
            />
            Watch
          </label>
          {changedFileCount > 0 && (
            <Button variant="secondary" onClick={handleRefreshChangedFiles} title="Refresh changed files">
              <RefreshCw className="h-4 w-4" />
              {changedFileCount} changed
            </Button>
          )}
          <Button
            variant="secondary"
            size="icon"
            disabled={!headerFolderTarget || openingFolderPath === headerFolderTarget}
            onClick={() => void handleOpenFolder(headerFolderTarget)}
            aria-label="Open folder in Explorer"
            title="Open folder in Explorer"
          >
            {openingFolderPath === headerFolderTarget ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <FolderOpen className="h-4 w-4" />
            )}
          </Button>
          <AIChatTrigger />
          <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
        {validPaths.length > 0 && (
          <div className="flex w-full min-w-0 max-w-full items-center gap-1 overflow-hidden border-t bg-muted/35 px-3 py-1">
            <div
              className="flex h-7 shrink-0 items-center rounded-md border bg-background px-2 text-xs font-semibold text-muted-foreground"
              aria-label={`${validPaths.length} saved scan folders`}
            >
              Folders {validPaths.length}
            </div>
            <button
              aria-label="Scroll saved folders left"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Scroll saved folders left"
              type="button"
              onClick={() => scrollSavedPathTabs("left")}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <div
              ref={savedPathsRef}
              className="flex w-0 min-w-0 flex-1 items-end gap-1 overflow-x-auto overscroll-x-contain pt-1"
              role="group"
              aria-label="Saved scan paths"
            >
              {validPaths.map((entry) => {
                const active = scanResult?.root === entry.vault_root;
                const entryPrefersAiDocs = entry.prefer_ai_docs ?? true;
                return (
                  <div
                    key={`${entry.path}-${entry.vault_root}`}
                    className={cn(
                      "flex h-8 shrink-0 items-center overflow-hidden rounded-t-md border border-b-0 text-xs font-medium",
                      active
                        ? "border-primary border-t-2 bg-background text-foreground shadow-sm"
                        : "bg-muted/60 text-muted-foreground hover:bg-background hover:text-foreground",
                    )}
                  >
                    <button
                      className="h-full max-w-[220px] truncate px-3"
                      title={entry.vault_root}
                      type="button"
                      onClick={() => void handleScan(entry.path, { preserveSavedPathOrder: true, preferAiDocs: entryPrefersAiDocs })}
                    >
                      {quickAccessLabel(entry)}
                    </button>
                    <button
                      aria-label={`${entryPrefersAiDocs ? "Disable" : "Enable"} ai_docs preference for ${quickAccessLabel(entry)}`}
                      aria-pressed={entryPrefersAiDocs}
                      className={cn(
                        "flex h-full items-center border-l border-border px-2 text-[11px] hover:bg-muted",
                        entryPrefersAiDocs ? "bg-primary/10 text-primary" : "text-muted-foreground",
                      )}
                      title={entryPrefersAiDocs ? "ai_docs preferred for this path" : "selected folder preferred for this path"}
                      type="button"
                      onClick={() =>
                        void handleScan(entry.path, {
                          preserveSavedPathOrder: true,
                          preferAiDocs: !entryPrefersAiDocs,
                        })
                      }
                    >
                      ai_docs
                    </button>
                    <button
                      aria-label={`Open saved path ${quickAccessLabel(entry)} in Explorer`}
                      className="flex h-full w-7 items-center justify-center border-l border-border hover:bg-muted"
                      title="Open folder in Explorer"
                      type="button"
                      onClick={() => void handleOpenFolder(entry.vault_root)}
                    >
                      {openingFolderPath === entry.vault_root ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      aria-label={`Remove saved path ${quickAccessLabel(entry)}`}
                      className="flex h-full w-6 items-center justify-center border-l border-border hover:bg-muted"
                      title="Remove saved path"
                      type="button"
                      onClick={() => void handleRemoveValidPath(entry)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              aria-label="Scroll saved folders right"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
              title="Scroll saved folders right"
              type="button"
              onClick={() => scrollSavedPathTabs("right")}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-1 border-t bg-background px-3 py-1.5" role="tablist" aria-label="Workspace pages">
          {[
            { id: "reader" as const, label: "Reader", icon: BookOpen },
            { id: "compare" as const, label: "Compare", icon: GitCompare },
            { id: "search" as const, label: "Search", icon: Search },
            { id: "ask" as const, label: "Ask", icon: MessageSquareText },
          ].map((page) => {
            const Icon = page.icon;
            const active = activePage === page.id;
            return (
              <button
                key={page.id}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                  active && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                )}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => activatePage(page.id)}
              >
                <Icon className="h-4 w-4" />
                {page.label}
              </button>
            );
          })}
        </div>
        <SubjectContextBar subject={currentSubject} viewOnly={Boolean(activeDocument && isViewOnlyDocument(activeDocument))} />
      </header>
      <div
        className={cn(
          "grid min-h-0 grid-cols-1 overflow-hidden",
          readerLayoutFocused
            ? "lg:grid-cols-1"
            : activePage === "ask"
              ? "lg:grid-cols-[300px_minmax(0,1fr)]"
              : "lg:grid-cols-[300px_minmax(0,1fr)_360px]",
        )}
      >
        <aside className={cn("reader-main-scroll min-h-0 overflow-auto border-r bg-muted/35 p-3", readerLayoutFocused && "hidden")}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="text-xs font-semibold uppercase text-muted-foreground">Sources</div>
            <Button
              variant="secondary"
              size="sm"
              disabled={treeFolderKeys.length === 0}
              onClick={collapseAllFolders}
              title="Collapse all folders"
            >
              <Minus className="h-3.5 w-3.5" />
              Collapse all
            </Button>
          </div>
          <div className="mb-3 rounded-md border bg-background p-2 text-xs text-muted-foreground">
            <div>Status: {scanStatus}</div>
            {scanResult && <div className="truncate">Root: {scanResult.root}</div>}
            {openingFilePath && <div className="mt-1 truncate">Opening: {openingFilePath}</div>}
            {error && <div className="mt-1 text-red-600">{error}</div>}
          </div>
          {!scanResult && <p className="text-sm text-muted-foreground">Scan a docs folder, an ai_docs folder, or a project folder that contains ai_docs.</p>}
          <div className="space-y-4">
            {sources.map((source) => {
              const sourceKey = `source:${source}`;
              const sourceLabel = source === "." ? "root" : source;
              const isSourceClosed = closedTreeKeys[sourceKey];
              const isActiveSource = documentsByPath[selectedPath || ""]?.source === source;
              return (
                <section
                  key={source}
                  className={cn(
                    "rounded-md border border-transparent p-1",
                    isActiveSource && "border-primary/20 bg-accent/35",
                  )}
                >
                  <div
                    className={cn(
                      "group mb-1 flex items-center gap-1 rounded-md bg-background",
                      isActiveSource && "border border-primary/20 bg-accent/70",
                    )}
                  >
                    <button
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left text-xs font-bold uppercase text-muted-foreground hover:text-foreground",
                        isActiveSource && "text-accent-foreground",
                      )}
                      type="button"
                      onClick={() => toggleFolder(sourceKey)}
                    >
                      {isSourceClosed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                      <Folder className={cn("h-4 w-4 shrink-0 text-primary", isActiveSource && "fill-primary/15")} />
                      <span className="truncate">{sourceLabel}</span>
                    </button>
                    <button
                      aria-label={isSourceClosed ? `Expand ${sourceLabel}` : `Collapse ${sourceLabel}`}
                      className={cn(
                        "mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground",
                        isActiveSource && "text-accent-foreground/70",
                      )}
                      title={isSourceClosed ? "Expand source" : "Collapse source"}
                      type="button"
                      onClick={() => toggleFolder(sourceKey)}
                    >
                      {isSourceClosed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  {!isSourceClosed && (
                    <TreeItems
                      nodes={treesBySource[source] || []}
                      currentPath={selectedPath}
                      parentKey={sourceKey}
                      closedKeys={closedTreeKeys}
                      onToggleFolder={toggleFolder}
                      onOpen={openReaderTab}
                      onPrefetch={(path) => prefetchDocument(path, "intent", "document-tree-intent")}
                    />
                  )}
                </section>
              );
            })}
          </div>
        </aside>

        <main
          ref={readerScrollRef}
          className={cn(
            "reader-main-scroll min-h-0 overflow-x-hidden p-4",
            activePage === "ask" ? "overflow-hidden" : "overflow-y-auto",
            activePage === "reader" && "pt-0",
            readerLayoutFocused && "lg:mx-auto lg:w-full lg:max-w-5xl",
          )}
          onScroll={activePage === "reader" ? handleReaderScroll : undefined}
        >
          {activePage === "reader" && (
            <ReaderTabs
              activePath={selectedPath}
              focusMode={readerLayoutFocused}
              tabs={openDocumentTabs}
              tabsRef={readerTabsRef}
              onClose={closeReaderTab}
              onCloseAll={closeAllReaderTabs}
              onOpen={openReaderTab}
              onPrefetch={(path) => prefetchDocument(path, "intent", "reader-tab-intent")}
              onToggleFocusMode={() => {
                if (readerLayoutFocused) {
                  setReaderFocusMode(false);
                  return;
                }
                setReaderFocusMode(true);
                activatePage("reader");
              }}
            />
          )}
          {activePage !== "reader" && <LineageNotice lineage={lastHandoff?.toPage === activePage ? lastHandoff : null} />}
          {activePage === "reader" && !scanResult ? (
            <FirstRunState
              pathInput={pathInput}
              scanStatus={scanStatus}
              onPickFolder={() => void handlePickFolder()}
              onScan={() => void handleScan()}
            />
          ) : activePage === "reader" ? (
            <ReaderPage
              activeAnnotationId={activeAnnotationId}
              activeBookmarkId={activeBookmarkId}
              annotationSaving={annotationSaving}
              annotations={annotations}
              bookmarkSaving={bookmarkSaving}
              bookmarks={bookmarks}
              document={activeDocument}
              headerDocument={(selectedPath && documentsByPath[selectedPath]) || activeDocument}
              loadingPath={pendingReaderPath}
              markdownContext={activeMarkdownContext}
              pendingSelection={pendingSelection}
              onCreateAnnotation={saveAnnotationFromSelection}
              onCreateBookmark={saveBookmarkFromSelection}
              onAnnotationSelect={(id) => scrollToAnnotation(id, { focusMark: false })}
              onBookmarkSelect={(id) => scrollToBookmark(id, { focusMark: false })}
              onCancelPendingSelection={cancelPendingSelection}
              onHighlightDeselect={clearActiveHighlight}
              pagination={readerPagination}
              onAsk={() => handoffReaderToAsk()}
              onAskSelection={handoffReaderToAsk}
              onCompare={startCompareFromReader}
              onOpenDocument={openReaderTab}
              onOpenFile={(path) => void handleOpenFile(path)}
              onPrefetchDocument={(path) => prefetchDocument(path, "intent", "reader-pagination-intent")}
              onMarkdownClick={handleMarkdownClick}
              onSearch={() => handoffReaderToSearch()}
              onSearchSelection={handoffReaderToSearch}
              onRevealDocument={handleRevealDocument}
              onTogglePin={togglePinnedDoc}
              pinned={Boolean(activeDocument && pinnedDocs.includes(activeDocument.path))}
              vaultId={vaultId}
            />
          ) : activePage === "compare" ? (
            <ComparePage
              assetsByPath={assetsByPath}
              compareLimit={compareLimit}
              compareMode={compareMode}
              isComparing={isComparing}
              onMarkdownClick={handleMarkdownClick}
              onOpenFile={(path) => void handleOpenFile(path)}
              readiness={compareStatus}
              result={compareResult}
              baseSource={baseCompareSource}
              selectedDocs={selectedCompareDocs}
              selectedFiles={selectedCompareFiles}
              selectedSources={selectedCompareSources}
              sources={compareSources}
              syncScroll={syncScroll}
              targetName={compareTargetName}
              documentsBySource={compareDocumentsBySource}
              documentsByPath={documentsByPath}
              vaultId={vaultId}
              onBaseSourceChange={chooseCompareBase}
              onCompare={() => void handleCompare()}
              onCompareLimitChange={updateCompareLimit}
              onCompareModeChange={updateCompareMode}
              onFileChange={updateCompareFile}
              onSameFilename={() => void handleCompareSameFilename()}
              onSyncScrollChange={setSyncScroll}
              onToggleSource={(source) => toggleCompareSourceSelection(source, compareDocumentsBySource)}
              onRevealDocument={handleRevealDocument}
            />
          ) : activePage === "search" ? (
            <SearchWorkspace
              disabled={!scanResult}
              documents={scanResult?.documents || []}
              isSearching={isSearching}
              query={query}
              results={searchResults}
              scopeSubject={searchScopeSubject}
              onClearScope={clearSearchScope}
              onOpenMatch={(match) => void openSearchMatch(match)}
              onOpenFile={(path) => void handleOpenFile(path)}
              onQueryChange={setQuery}
              onRevealDocument={handleRevealDocument}
              onSearch={() => void handleSearch()}
            />
          ) : (
            <AskWorkspace />
          )}
        </main>

        <aside className={cn("reader-side-scroll min-h-0 overflow-auto border-l bg-muted/30 p-3", (readerLayoutFocused || activePage === "ask") && "hidden")}>
          {activePage === "reader" ? (
            <>
              <div className="sticky top-0 z-20 mb-3 space-y-2 bg-muted/30 pb-2 backdrop-blur">
                <div className="grid grid-cols-2 gap-1 rounded-md border bg-background/95 p-1 shadow-sm" role="tablist" aria-label="Reader side panel">
                  {[
                    { id: "outline" as const, label: "Outline", icon: ListTree, count: activeDocument?.headings.length || 0, countLabel: "headings" },
                    { id: "annotations" as const, label: "Annotations", icon: MessageSquareText, count: annotations.length, countLabel: "annotations" },
                    { id: "bookmarks" as const, label: "Bookmarks", icon: BookmarkIcon, count: bookmarks.length, countLabel: "bookmarks" },
                    { id: "library" as const, label: "Library", icon: Library, count: readerLibraryCount, countLabel: "library items" },
                  ].map((tab) => {
                    const active = readerRightPanelTab === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        aria-label={`${tab.label}${tab.count > 0 ? `, ${tab.count} ${tab.countLabel}` : ""}`}
                        className={cn(
                          "relative flex h-9 min-w-0 items-center justify-center gap-1.5 rounded px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground",
                          active && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                        )}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setReaderRightPanelTab(tab.id)}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 truncate">{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={cn(
                              "absolute right-0.5 top-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4",
                              active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                            )}
                            aria-hidden="true"
                          >
                            {compactCount(tab.count)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <ReaderSectionSummary activeHeading={activeHeading || null} document={activeDocument} />
              </div>
              {readerRightPanelTab === "outline" ? (
                <Outline
                  activeHeadingKey={activeHeadingKey}
                  document={activeDocument}
                  searchResults={searchResults}
                  onHeadingSelect={scrollToHeading}
                />
              ) : readerRightPanelTab === "annotations" ? (
                <>
                  {annotationError && (
                    <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {annotationError}
                    </div>
                  )}
                  <AnnotationsPanel
                    activeAnnotationId={activeAnnotationId}
                    annotations={annotations}
                    comment={annotationComment}
                    document={activeDocument}
                    isSaving={annotationSaving}
                    pendingSelection={pendingSelection}
                    onCancelPending={cancelPendingSelection}
                    onCommentChange={setAnnotationComment}
                    onDelete={(annotation) => void handleDeleteAnnotation(annotation)}
                    onSave={() => void handleSaveAnnotation()}
                    onSelect={(annotation) => void openAndScrollToAnnotation(annotation)}
                    onToggleResolved={(annotation) => void handleToggleAnnotationResolved(annotation)}
                  />
                </>
              ) : readerRightPanelTab === "bookmarks" ? (
                <>
                  {bookmarkError && (
                    <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                      {bookmarkError}
                    </div>
                  )}
                  <BookmarksPanel
                    activeBookmarkId={activeBookmarkId}
                    bookmarks={bookmarks}
                    color={bookmarkColor}
                    document={activeDocument}
                    isSaving={bookmarkSaving}
                    message={bookmarkMessage}
                    pendingSelection={pendingSelection}
                    onCancelPending={cancelPendingSelection}
                    onColorChange={setBookmarkColor}
                    onDelete={(bookmark) => void handleDeleteBookmark(bookmark)}
                    onMessageChange={setBookmarkMessage}
                    onOpenFile={(path) => void handleOpenFile(path)}
                    onReveal={(bookmark) => handleRevealDocument(bookmark.path)}
                    onSave={() => void handleSaveBookmark()}
                    onSelect={(bookmark) => void openAndScrollToBookmark(bookmark)}
                    onUpdate={(bookmark, message, color) => void handleUpdateBookmark(bookmark, message, color)}
                  />
                </>
              ) : (
                <ReaderLibraryPanel
                  activePath={selectedPath}
                  documentsByPath={documentsByPath}
                  pinnedDocs={pinnedDocs}
                  recentFiles={recentFiles}
                  onOpen={openReaderTab}
                  onOpenFile={(path) => void handleOpenFile(path)}
                  onPrefetch={(path) => prefetchDocument(path, "intent", "reader-library-intent")}
                  onReveal={handleRevealDocument}
                  onTogglePin={togglePinnedDoc}
                />
              )}
            </>
          ) : activePage === "compare" ? (
            <ComparePanel
              compareLimit={compareLimit}
              compareMode={compareMode}
              isComparing={isComparing}
              readiness={compareStatus}
              result={compareResult}
              baseSource={baseCompareSource}
              selectedDocs={selectedCompareDocs}
              syncScroll={syncScroll}
              onCompare={() => void handleCompare()}
              onCompareLimitChange={updateCompareLimit}
              onCompareModeChange={updateCompareMode}
              onSameFilename={() => void handleCompareSameFilename()}
              onSyncScrollChange={setSyncScroll}
            />
          ) : activePage === "search" ? (
            <div className="space-y-5">
              <section>
                <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Search</h2>
                <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Results</span>
                    <span className="font-semibold">{searchResults.length}</span>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">{query || "No query"}</div>
                  <Button className="w-full" variant="secondary" disabled={!scanResult || !query.trim()} onClick={() => void handleSearch()}>
                    <Search className="h-4 w-4" />
                    Run search
                  </Button>
                </div>
              </section>
              <section>
                <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Top Matches</h2>
                <div className="space-y-2">
                  {searchResults.slice(0, 5).map((match) => (
                    <button
                      key={`${match.path}-${match.line}-${match.match_kind}`}
                      className="w-full rounded-md border bg-background p-2 text-left text-sm hover:bg-muted"
                      type="button"
                      onClick={() => void openSearchMatch(match)}
                    >
                      <div className="truncate font-medium">{match.path}</div>
                      <div className="text-xs text-muted-foreground">
                        {match.match_kind} · line {match.line}
                      </div>
                    </button>
                  ))}
                  {searchResults.length === 0 && <p className="text-sm text-muted-foreground">No search results yet.</p>}
                </div>
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              <section>
                <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Ask Context</h2>
                <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
                  <div className="rounded-md bg-muted px-2 py-1">{aiMode === "compare" ? "Compare" : "Reader"}</div>
                  {aiIncludedPaths.length > 0 ? (
                    aiIncludedPaths.map((path) => (
                      <div key={path} className="truncate rounded-md border px-2 py-1 text-xs text-muted-foreground">
                        {path}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No active AI context.</p>
                  )}
                </div>
              </section>
            </div>
          )}
        </aside>
      </div>
      <AIChatDrawerHost />
      <ImageLightbox
        image={imageLightbox}
        onClose={() => setImageLightbox(null)}
        onReset={() => setImageZoom(1)}
        onZoomIn={() => setImageZoom((value) => Math.min(4, value + 0.25))}
        onZoomOut={() => setImageZoom((value) => Math.max(0.5, value - 0.25))}
        zoom={imageZoom}
      />
    </div>
    </AIChatProvider>
  );
}
