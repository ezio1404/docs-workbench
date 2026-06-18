import { useEffect, useMemo, type Dispatch, type SetStateAction } from "react";

import { useCompareDerivations } from "@/features/compare/useCompareDerivations";
import { useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";
import type { DocumentSummary } from "@/lib/api";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import {
  buildReaderPagination,
  buildTree,
  collectFolderKeys,
  flattenDocumentTree,
  isTextContextDocument,
  type TreeSortDir,
  type TreeSortMode,
} from "@/lib/workbench";

export type UseScannedVaultDerivationsBindings = {
  selectedSourceFilters: string[];
  setSelectedSourceFilters: Dispatch<SetStateAction<string[]>>;
  sourceOrder: string[];
  treeSortDir: TreeSortDir;
  treeSortMode: TreeSortMode;
};

export function useScannedVaultDerivations(bindings: UseScannedVaultDerivationsBindings) {
  const { selectedSourceFilters, setSelectedSourceFilters, sourceOrder, treeSortDir, treeSortMode } = bindings;
  const readerCache = useReaderResourceCache();
  const {
    activeDocument,
    pinnedDocs,
    recentFiles,
  } = useReader();
  const {
    changedFileCount,
    changedFilePaths,
    scanResult,
    vaultId,
  } = useVault();

  // Apply the user's saved top-level order first (only names that still exist),
  // then append any sources the saved order doesn't know about in scan order, so
  // newly added sources are never dropped.
  const sources = useMemo(() => {
    const scanned = scanResult?.sources.length ? scanResult.sources : [];
    if (!sourceOrder.length) return scanned;
    const known = new Set(scanned);
    const ordered = sourceOrder.filter((source) => known.has(source));
    const remaining = scanned.filter((source) => !ordered.includes(source));
    return [...ordered, ...remaining];
  }, [scanResult, sourceOrder]);
  const selectedSourceSet = useMemo(() => new Set(selectedSourceFilters), [selectedSourceFilters]);
  const visibleSources = useMemo(
    () => (selectedSourceFilters.length > 0 ? sources.filter((source) => selectedSourceSet.has(source)) : sources),
    [selectedSourceFilters.length, selectedSourceSet, sources],
  );

  const treesBySource = useMemo(() => {
    if (!scanResult) return {};
    const emptyDirectories = scanResult.empty_directories || [];
    return Object.fromEntries(
      sources.map((source) => [source, buildTree(scanResult.documents, source, treeSortMode, treeSortDir, emptyDirectories)]),
    );
  }, [scanResult, sources, treeSortDir, treeSortMode]);

  useEffect(() => {
    setSelectedSourceFilters((previous) => {
      const next = previous.filter((source) => sources.includes(source));
      return next.length === previous.length ? previous : next;
    });
  }, [setSelectedSourceFilters, sources]);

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

  const compareDerivations = useCompareDerivations({
    compareDocumentsBySource,
    compareSources,
    documentsByPath,
    scanResult,
  });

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

  const activeMarkdownContext = useMemo<MarkdownRenderContext | undefined>(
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

  const activeReadingOrder = useMemo(
    () => (activeDocument ? flattenDocumentTree(treesBySource[activeDocument.source] || []) : []),
    [activeDocument?.source, treesBySource],
  );

  const readerPagination = useMemo(
    () => buildReaderPagination(activeDocument, activeMarkdownContext, activeReadingOrder),
    [activeDocument, activeMarkdownContext, activeReadingOrder],
  );

  const treeFolderKeys = useMemo(
    () => visibleSources.flatMap((source) => [`source:${source}`, ...collectFolderKeys(treesBySource[source] || [], `source:${source}`)]),
    [visibleSources, treesBySource],
  );

  useEffect(() => {
    if (!vaultId || changedFileCount <= 0) return;
    readerCache.invalidatePaths(vaultId, changedFilePaths);
  }, [changedFileCount, changedFilePaths, readerCache, vaultId]);

  return {
    activeMarkdownContext,
    activeReadingOrder,
    assetsByPath,
    compareDocumentsBySource,
    compareSources,
    documentsByPath,
    documentsBySource,
    readerLibraryCount,
    readerPagination,
    selectedSourceSet,
    sources,
    treeFolderKeys,
    treesBySource,
    visibleSources,
    ...compareDerivations,
  };
}
