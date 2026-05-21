import { useEffect, useMemo } from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import type { DocumentSummary, ScanResult } from "@/lib/api";
import { compareReadiness } from "@/lib/workbench";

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
    selectedCompareSources,
  } = useCompare();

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
  const searchSavedSetPaths = useMemo(
    () => compareResult?.panes.map((pane) => pane.path) || selectedCompareDocs.map((document) => document.path),
    [compareResult?.panes, selectedCompareDocs],
  );

  const compareStatus = useMemo(() => compareReadiness(selectedCompareDocs, baseCompareSource), [baseCompareSource, selectedCompareDocs]);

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
