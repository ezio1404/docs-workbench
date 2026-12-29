import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { useEditor } from "@/features/editor/EditorProvider";
import {
  readerResourceKey,
  useReaderResourceCache,
} from "@/features/reader-cache/ReaderResourceCacheProvider";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import { useReader } from "@/features/reader/ReaderProvider";
import { ACTIVE_READER_REQUEST_REFERRER } from "@/features/reader/readerConstants";
import { isAbortLikeError, staleRequestError } from "@/features/reader/readerErrors";
import { useRecordRecentDocument } from "@/features/reader/useRecordRecentDocument";
import { useVault } from "@/features/vault/VaultProvider";
import { subjectFromDocument } from "@/features/workspace/handoffs";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { DocumentSummary, ReadResult } from "@/lib/api";
import { isEditablePath, type WorkspacePage } from "@/lib/workbench";

type ReadDocumentRequest = {
  cacheKey: string;
  id: number;
  path: string;
  vaultId: string;
};

type ReaderOpenOptions = {
  documentSummary?: DocumentSummary;
  originPage?: WorkspacePage;
  // Force a permanent (pinned) tab. Omitted/false opens a provisional preview
  // tab when preview tabs are enabled; ignored (always permanent) when off.
  pin?: boolean;
};

type CancelReaderRequestOptions = {
  clearPending?: boolean;
};

export type UseReaderLifecycleBindings = {
  setActiveSearchHighlight: (next: null) => void;
  setError: (message: string) => void;
  setPendingReaderPath: Dispatch<SetStateAction<string | null>>;
};

export type ReaderLifecycle = {
  cancelReaderRequest: (options?: CancelReaderRequestOptions) => void;
  closeAllReaderTabs: () => void;
  closeReaderTab: (path: string) => void;
  openDocument: (path: string, selectedVaultId?: string, options?: ReaderOpenOptions) => Promise<ReadResult>;
  openReaderTab: (path: string, options?: { pin?: boolean }) => void;
};

export function useReaderLifecycle(bindings: UseReaderLifecycleBindings): ReaderLifecycle {
  const {
    setActiveSearchHighlight,
    setError,
    setPendingReaderPath,
  } = bindings;
  const readerCache = useReaderResourceCache();
  const { vaultId } = useVault();
  const {
    activeDocument,
    clearActiveDocument,
    closeAllReaderTabs: closeAllReaderTabsState,
    closeReaderTab: closeReaderTabState,
    openDocumentInReader,
    openDocumentTabs,
    pinReaderTab,
  } = useReader();
  const { getMode, previewTabsEnabled, warmEditorContent } = useEditor();
  const { focusCompareDocument, setCompareResult, setIsComparing } = useCompare();
  const { activatePage, setAskRemovedPaths, setCurrentSubject } = useWorkspace();
  const activeDocumentRef = useRef<ReadResult | null>(null);
  const readDocumentRequestRef = useRef<ReadDocumentRequest | null>(null);
  const readDocumentRequestIdRef = useRef(0);

  useEffect(() => {
    activeDocumentRef.current = activeDocument;
  }, [activeDocument]);

  useRecordRecentDocument(vaultId, activeDocument?.path);

  const cancelReaderRequest = useCallback(
    (options: CancelReaderRequestOptions = {}) => {
      if (options.clearPending) {
        setPendingReaderPath(null);
      }
      const request = readDocumentRequestRef.current;
      if (!request) return;
      readerCache.releaseInFlight(
        "document",
        request.vaultId,
        request.path,
        ACTIVE_READER_REQUEST_REFERRER,
      );
      readDocumentRequestRef.current = null;
    },
    [readerCache, setPendingReaderPath],
  );

  const openDocument = useCallback(
    async (
      path: string,
      selectedVaultId = vaultId,
      options: ReaderOpenOptions = {},
    ) => {
      if (!selectedVaultId) throw new Error("Scan a docs folder first");
      const openStartedAt = performance.now();
      // Preview tabs off => every open is permanent. On => provisional unless
      // the caller forced a pin (double-click, edit, command palette open).
      const pinned = !previewTabsEnabled || options.pin === true;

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
        });
      };

      const updateAuxiliaryReaderState = (document: ReadResult) => {
        setCurrentSubject(subjectFromDocument(document, options.originPage || "reader"));
        setAskRemovedPaths([]);
        setCompareResult(null);
        setIsComparing(false);
        focusCompareDocument(document);
      };

      const applyOpenedDocument = (document: ReadResult, reason: string) => {
        openDocumentInReader(document, { pinned });
        recordDocumentPaint(document, reason);
        // Same batch as the document, not a rAF later: the open already
        // re-renders the shell, and a separate commit re-rendered the whole
        // reader area a second time for a few auxiliary fields.
        updateAuxiliaryReaderState(document);
      };

      // Editor/Split also need the file's raw text. Start that read now, next
      // to the document read, rather than after the document has rendered.
      if (isEditablePath(path) && getMode(path) !== "preview") warmEditorContent(path);

      setError("");

      const cacheKey = readerResourceKey(selectedVaultId, path);
      const previousRequest = readDocumentRequestRef.current;
      if (previousRequest && previousRequest.cacheKey !== cacheKey) {
        cancelReaderRequest();
      }

      const cachedDocument = readerCache.getDocument(selectedVaultId, path);
      if (cachedDocument) {
        setPendingReaderPath(null);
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

      setPendingReaderPath(path);
      readerCache.cancelLowPriorityDocumentPrefetches({ vaultId: selectedVaultId, path });

      const requestId = readDocumentRequestIdRef.current + 1;
      readDocumentRequestIdRef.current = requestId;
      readDocumentRequestRef.current = { cacheKey, id: requestId, path, vaultId: selectedVaultId };

      try {
        const document = await readerCache.loadDocument(selectedVaultId, path, {
          referrer: ACTIVE_READER_REQUEST_REFERRER,
        });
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
      } finally {
        if (readDocumentRequestRef.current?.id === requestId) {
          cancelReaderRequest();
          setPendingReaderPath((current) => (current === path ? null : current));
        }
      }
    },
    [
      cancelReaderRequest,
      focusCompareDocument,
      getMode,
      openDocumentInReader,
      previewTabsEnabled,
      readerCache,
      setAskRemovedPaths,
      setCompareResult,
      setCurrentSubject,
      setError,
      setIsComparing,
      setPendingReaderPath,
      vaultId,
      warmEditorContent,
    ],
  );

  const openReaderTab = useCallback(
    (path: string, options: { pin?: boolean } = {}) => {
      activatePage("reader");
      if (activeDocument?.path === path) {
        // Already showing it: a pin gesture (double-click) still promotes the
        // tab; otherwise just re-anchor the existing view.
        if (options.pin) pinReaderTab(path);
        setPendingReaderPath(null);
        setAskRemovedPaths([]);
        setCurrentSubject(subjectFromDocument(activeDocument, "reader"));
        return;
      }
      void openDocument(path, undefined, { pin: options.pin }).catch((openError) => {
        if (isAbortLikeError(openError)) return;
        setError(openError instanceof Error ? openError.message : "Could not open tab");
      });
    },
    [
      activatePage,
      activeDocument,
      openDocument,
      pinReaderTab,
      setAskRemovedPaths,
      setCurrentSubject,
      setError,
      setPendingReaderPath,
    ],
  );

  const closeReaderTab = useCallback(
    (path: string) => {
      const index = openDocumentTabs.findIndex((tab) => tab.path === path);
      if (index < 0) return;

      const remaining = openDocumentTabs.filter((tab) => tab.path !== path);
      closeReaderTabState(path);

      if (activeDocument?.path !== path) return;
      const fallback = remaining[Math.min(index, remaining.length - 1)];
      if (!fallback) {
        setPendingReaderPath(null);
        setCurrentSubject(null);
        return;
      }

      void openDocument(fallback.path).catch((openError) => {
        if (isAbortLikeError(openError)) return;
        clearActiveDocument();
        setError(openError instanceof Error ? openError.message : "Could not open next tab");
      });
    },
    [
      activeDocument?.path,
      clearActiveDocument,
      closeReaderTabState,
      openDocument,
      openDocumentTabs,
      setCurrentSubject,
      setError,
      setPendingReaderPath,
    ],
  );

  const closeAllReaderTabs = useCallback(() => {
    cancelReaderRequest({ clearPending: true });
    closeAllReaderTabsState();
    setActiveSearchHighlight(null);
    setCurrentSubject(null);
    setAskRemovedPaths([]);
  }, [
    cancelReaderRequest,
    closeAllReaderTabsState,
    setActiveSearchHighlight,
    setAskRemovedPaths,
    setCurrentSubject,
  ]);

  return {
    cancelReaderRequest,
    closeAllReaderTabs,
    closeReaderTab,
    openDocument,
    openReaderTab,
  };
}
