import type {
  Dispatch,
  MutableRefObject,
  SetStateAction,
} from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { loadWorkspaceState, saveLastWorkspaceVault } from "@/features/persistence/workspaceStorage";
import { useMarks } from "@/features/marks/MarksProvider";
import type { PendingUrlHeading } from "@/features/marks/useMarkNavigation";
import { useReader } from "@/features/reader/ReaderProvider";
import type { ReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { useSearch } from "@/features/search/SearchProvider";
import {
  headingFromSearchMatch,
  matchesSearchHitUrl,
  readerSearchHighlightFromMatch,
} from "@/features/search/searchHelpers";
import { useVault } from "@/features/vault/VaultProvider";
import { subjectFromDocument } from "@/features/workspace/handoffs";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import {
  compareSelected,
  compareSiblings,
  getValidPaths,
  getVaultFingerprint,
  type DocumentSummary,
  type ReadResult,
  type ScanResult,
  type SearchMatch,
} from "@/lib/api";
import type { CompactUrlState, SearchHitUrlState } from "@/lib/urlState";
import { isTextContextDocument, normalizeCompareLimit } from "@/lib/workbench";

export type ScanRestoreOptions = {
  preserveSavedPathOrder?: boolean;
  preferAiDocs?: boolean;
};

export type HandleScan = (
  requestedPath?: string,
  options?: ScanRestoreOptions,
) => Promise<void>;

export type UseScanRestoreBindings = {
  readerLifecycle: Pick<ReaderLifecycle, "cancelReaderRequest" | "openDocument">;
  searchRestore: {
    scrollToSearchMatch: (document: ReadResult, match: SearchMatch) => void;
  };
  shellState: {
    setActiveSearchHighlight: (next: ReturnType<typeof readerSearchHighlightFromMatch> | null) => void;
    setError: (message: string) => void;
    setPendingReaderPath: Dispatch<SetStateAction<string | null>>;
    setWorkspaceHydrated: (value: boolean) => void;
  };
  urlRefs: {
    pendingInitialUrlStateRef: MutableRefObject<CompactUrlState | null>;
    pendingUrlAnnotationRef: MutableRefObject<string | null>;
    pendingUrlBookmarkRef: MutableRefObject<string | null>;
    pendingUrlHeadingRef: MutableRefObject<PendingUrlHeading | null>;
  };
  urlSync: {
    setUrlSyncReady: (value: boolean) => void;
  };
};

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

export function useScanRestore(bindings: UseScanRestoreBindings): { handleScan: HandleScan } {
  const {
    readerLifecycle,
    searchRestore,
    shellState,
    urlRefs,
    urlSync,
  } = bindings;
  const {
    setActiveSearchHighlight,
    setError,
    setPendingReaderPath,
    setWorkspaceHydrated,
  } = shellState;
  const {
    pendingInitialUrlStateRef,
    pendingUrlAnnotationRef,
    pendingUrlBookmarkRef,
    pendingUrlHeadingRef,
  } = urlRefs;
  const { setUrlSyncReady } = urlSync;
  const readerCache = useReaderResourceCache();
  const { resetMarks } = useMarks();
  const { recordRecentFiles, resetReader, restoreReader } = useReader();
  const {
    beginScan,
    failScan,
    finishScan,
    loadValidPaths,
    pathInput,
    preferAiDocs,
    runScan,
    setChangedFileCount,
    setScannedVault,
    setVaultFingerprint,
  } = useVault();
  const {
    markCompareSucceeded,
    resetCompare,
    restoreCompare,
    setIsComparing,
  } = useCompare();
  const {
    resetSearch,
    runSearch,
    searchLimit,
    searchScopeMode,
    searchScopeSubject,
    setIsSearching,
    setQuery,
  } = useSearch();
  const {
    activatePage,
    resetWorkspaceContext,
    setCurrentSubject,
  } = useWorkspace();

  const handleScan: HandleScan = async (
    requestedPath = pathInput,
    options = {},
  ) => {
    const scanPath = requestedPath.trim();
    if (!scanPath) return;
    const scanPreferAiDocs = options.preferAiDocs ?? preferAiDocs;
    beginScan(scanPath, scanPreferAiDocs);
    setError("");
    // Scan first, reset after: the current workspace stays on screen (dimmed by
    // the loading overlay) and survives a failed scan, instead of going blank
    // up front and leaving only an error behind.
    let result: ScanResult;
    try {
      result = await runScan({ path: scanPath, preferAiDocs: scanPreferAiDocs });
    } catch (scanError) {
      failScan(scanPath, scanError instanceof Error ? scanError.message : "Scan failed");
      return;
    }
    setWorkspaceHydrated(false);
    resetSearch();
    setActiveSearchHighlight(null);
    resetCompare();
    setPendingReaderPath(null);
    readerLifecycle.cancelReaderRequest();
    readerCache.clearAll();
    resetWorkspaceContext();
    resetReader();
    resetMarks();
    try {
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
      const restoredActivePath =
        urlDocument?.path ||
        urlCompareDocs[0]?.path ||
        (restored?.activePath && resultDocumentsByPath[restored.activePath]
          ? restored.activePath
          : restoredTabs[0]?.path || result.documents[0]?.path || "");
      const nextCompareSources = urlCompareSources.slice(0, nextCompareLimit);
      const nextCompareFiles = urlCompareSources.length > 0 ? urlCompareFiles : {};
      const nextBaseCompareSource = urlBaseSource;
      const nextCompareState = {
        compareLimit: nextCompareLimit,
        compareMode: nextCompareMode,
        compareTargetName: urlCompareDocs[0]?.name || "",
        baseCompareSource: nextBaseCompareSource,
        selectedCompareSources: nextCompareSources,
        selectedCompareFiles: nextCompareFiles,
        // Basket (P-d): the URL's `f` list is the authoritative ordered basket —
        // it preserves same-folder / differently-named pairs the source/file
        // reconstruction above can't represent.
        comparePaths: urlCompareDocs.map((document) => document.path),
        syncScroll: nextSyncScroll,
      };
      const nextActivePage = urlState?.page || restored?.activePage || "reader";
      if (urlState?.query !== undefined) {
        setQuery(urlState.query);
      }
      pendingUrlHeadingRef.current = urlState?.heading ? { slug: urlState.heading } : null;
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
      const savedPaths = await getValidPaths();
      loadValidPaths(savedPaths.paths, { preserveOrder: options.preserveSavedPathOrder });
      finishScan(result);
      let restoredDocument: ReadResult | null = null;
      if (restoredActivePath) {
        restoredDocument = await readerLifecycle.openDocument(restoredActivePath, result.vault_id, {
          documentSummary: resultDocumentsByPath[restoredActivePath],
        });
        restoreCompare(nextCompareState);
      }
      if (restoredSubject) {
        setCurrentSubject(restoredSubject);
      }
      if (restoredActivePath) {
        recordRecentFiles([restoredActivePath, ...restoredRecent]);
      }
      activatePage(nextActivePage, { navigate: false });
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
      const shouldRestoreSearch =
        Boolean(urlState?.query?.trim()) && (nextActivePage === "search" || (nextActivePage === "reader" && Boolean(urlState?.searchHit)));
      if (shouldRestoreSearch && urlState?.query?.trim()) {
        setIsSearching(true);
        try {
          const restoredSearchPage = await runSearch({
            vaultId: result.vault_id,
            query: urlState.query,
            options: {
              limit: nextActivePage === "reader" ? 200 : searchLimit,
              offset: 0,
              // "notebook" is FE-only and can't survive a reload (paths live in
              // provider state) — degrade to vault scope on restore.
              scope:
                nextActivePage === "reader" && restoredDocument
                  ? "document"
                  : searchScopeMode === "notebook"
                    ? "vault"
                    : searchScopeMode,
              scopePath: nextActivePage === "reader" ? restoredDocument?.path : searchScopeSubject?.path,
              scopeFolder: nextActivePage === "search" && searchScopeMode === "folder" ? searchScopeSubject?.folder : null,
            },
          });
          if (nextActivePage === "reader" && urlState.searchHit && restoredDocument) {
            const restoredMatch = restoredSearchPage.items.find((match) =>
              matchesSearchHitUrl(match, restoredDocument.path, urlState.searchHit as SearchHitUrlState),
            );
            if (restoredMatch) {
              const heading = headingFromSearchMatch(restoredDocument, restoredMatch);
              setCurrentSubject(subjectFromDocument(restoredDocument, "search", { heading }));
              setActiveSearchHighlight(
                readerSearchHighlightFromMatch(restoredMatch, restoredDocument, urlState.query, urlState.searchHit.highlightIndex),
              );
              searchRestore.scrollToSearchMatch(restoredDocument, restoredMatch);
            }
          }
        } catch (searchError) {
          setError(searchError instanceof Error ? searchError.message : "Could not restore search URL");
        } finally {
          setIsSearching(false);
        }
      }
    } catch (restoreError) {
      // The scan succeeded but restoring the workspace failed part-way.
      setWorkspaceHydrated(false);
      failScan(scanPath, restoreError instanceof Error ? restoreError.message : "Could not restore the workspace");
    }
  };

  return { handleScan };
}
