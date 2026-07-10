import { useEffect, useMemo } from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import type { DocumentSummary, ScanResult } from "@/lib/api";
import { compareBasketReadiness, compareReadiness } from "@/lib/workbench";

export type UseCompareDerivationsBindings = {
  compareDocumentsBySource: Record<string, DocumentSummary[]>;
  compareSources: string[];
  documentsByPath: Record<string, DocumentSummary>;
  scanResult: ScanResult | null;
};

export type CompareDerivations = {
  selectedCompareDocs: DocumentSummary[];
  searchSavedSetPaths: string[];
  compareStatus: ReturnType<typeof compareReadiness>;
};

export function useCompareDerivations(bindings: UseCompareDerivationsBindings): CompareDerivations {
  const {
    compareDocumentsBySource,
    compareSources,
    documentsByPath,
    scanResult,
  } = bindings;
  const { activeDocument } = useReader();
  const {
    baseCompareSource,
    compareResult,
    refreshCompareSelection,
    resetCompare,
    selectedCompareFiles,
    selectedComparePaths,
    selectedCompareSources,
  } = useCompare();

  // Basket-first: the page reads as a basket unless a folder selection is live
  // (only the reader→compare handoff seeds that path now). Empty + no folder
  // selection → basket readiness ("Add at least 2 files"), not folder language.
  const basketActive = selectedComparePaths.length > 0 || selectedCompareSources.length === 0;

  const selectedCompareDocs = useMemo(
    () => {
      // Basket (P-d) is authoritative when present; it already encodes order
      // (first = base) and can hold same-folder / differently-named files.
      if (selectedComparePaths.length > 0) {
        return selectedComparePaths
          .map((path) => documentsByPath[path])
          .filter((document): document is DocumentSummary => Boolean(document));
      }
      const documents = selectedCompareSources
        .map((source) => documentsByPath[selectedCompareFiles[source]])
        .filter((document): document is DocumentSummary => Boolean(document));
      if (!baseCompareSource) return documents;
      return [
        ...documents.filter((document) => document.source === baseCompareSource),
        ...documents.filter((document) => document.source !== baseCompareSource),
      ];
    },
    [baseCompareSource, documentsByPath, selectedCompareFiles, selectedComparePaths, selectedCompareSources],
  );
  const searchSavedSetPaths = useMemo(
    () => compareResult?.panes.map((pane) => pane.path) || selectedCompareDocs.map((document) => document.path),
    [compareResult?.panes, selectedCompareDocs],
  );

  const compareStatus = useMemo(
    () => (basketActive ? compareBasketReadiness(selectedCompareDocs) : compareReadiness(selectedCompareDocs, baseCompareSource)),
    [basketActive, baseCompareSource, selectedCompareDocs],
  );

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

  return {
    selectedCompareDocs,
    searchSavedSetPaths,
    compareStatus,
  };
}
