import { useCallback, useEffect, useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import {
  useReaderResourceCache,
  type DocumentPrefetchPriority,
} from "@/features/reader-cache/ReaderResourceCacheProvider";
import { prefetchReaderMarks } from "@/features/reader-cache/readerMarksPrefetch";
import { useReader } from "@/features/reader/ReaderProvider";
import { VISIBLE_LIBRARY_PREFETCH_LIMIT } from "@/features/reader/readerConstants";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { routePreloadTargetForReaderDocument, runRoutePreload } from "@/routes/routePreload";
import type { DocumentSummary } from "@/lib/api";
import type { buildReaderPagination } from "@/lib/workbench";

export type UseReaderPrefetchBindings = {
  documentsByPath: Record<string, DocumentSummary>;
  readerPagination: ReturnType<typeof buildReaderPagination>;
};

export type ReaderPrefetch = {
  prefetchDocument: (path: string, priority?: DocumentPrefetchPriority, reason?: string) => void;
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

export function useReaderPrefetch(bindings: UseReaderPrefetchBindings): ReaderPrefetch {
  const { documentsByPath, readerPagination } = bindings;
  const readerCache = useReaderResourceCache();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { vaultId, scanStatus } = useVault();
  const { activePage } = useWorkspace();
  const {
    activeDocument,
    openDocumentTabs,
    pinnedDocs,
    readerRightPanelTab,
    recentFiles,
  } = useReader();

  const prefetchDocument = useCallback(
    (path: string, priority: DocumentPrefetchPriority = "visible", reason = "reader") => {
      if (!vaultId || scanStatus === "scanning") return;
      const document = documentsByPath[path];
      if (!document) return;
      const preloadTarget = routePreloadTargetForReaderDocument(document);
      runRoutePreload((target) => router.preloadRoute(target), preloadTarget?.route || null);
      if (!preloadTarget?.prefetchBody) return;
      readerCache.prefetchDocument(vaultId, path, { priority, reason });
      if (priority === "intent") {
        prefetchReaderMarks(queryClient, readerCache, vaultId, path);
      }
    },
    [documentsByPath, queryClient, readerCache, router, scanStatus, vaultId],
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
    visibleLibraryPrefetchPaths.forEach((path) => prefetchDocument(path, "visible", "visible-reader-library"));
  }, [prefetchDocument, visibleLibraryPrefetchPaths]);

  return { prefetchDocument };
}
