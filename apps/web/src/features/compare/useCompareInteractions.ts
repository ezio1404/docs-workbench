import { useCompare } from "@/features/compare/CompareProvider";
import { markRuntimeMetric, measureRuntimeMetric } from "@/features/performance/runtimeMarks";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { subjectFromDocument } from "@/features/workspace/handoffs";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { compareSelected, compareSiblings, compareVersions, type DocumentSummary } from "@/lib/api";
import { isViewOnlyDocument, type compareReadiness } from "@/lib/workbench";

export type UseCompareInteractionsBindings = {
  setError: (message: string) => void;
  selectedCompareDocs: DocumentSummary[];
  compareStatus: ReturnType<typeof compareReadiness>;
  compareDocumentsBySource: Record<string, DocumentSummary[]>;
  compareSources: string[];
  documentsByPath: Record<string, DocumentSummary>;
};

export type CompareInteractions = {
  handleCompare: () => Promise<void>;
  updateCompareFile: (source: string, path: string) => void;
  handleCompareSameFilename: () => Promise<void>;
  handleCompareVersions: () => Promise<void>;
  startCompareFromReader: () => void;
};

export function useCompareInteractions(bindings: UseCompareInteractionsBindings): CompareInteractions {
  const {
    setError,
    selectedCompareDocs,
    compareStatus,
    compareDocumentsBySource,
    compareSources,
    documentsByPath,
  } = bindings;
  const { vaultId } = useVault();
  const {
    compareMode,
    compareLimit,
    syncScroll,
    baseCompareSource,
    setCompareResult,
    setIsComparing,
    markCompareSucceeded,
    chooseCompareFile,
    selectCompareFromReader,
  } = useCompare();
  const { activeDocument } = useReader();
  const { activatePage, activatePageFromHandoff, setAskRemovedPaths, setCurrentSubject } = useWorkspace();

  const handleCompare = async () => {
    if (!compareStatus.ready || !vaultId || selectedCompareDocs.some(isViewOnlyDocument)) return;
    setError("");
    activatePage("compare");
    setCompareResult(null);
    setIsComparing(true);
    markRuntimeMetric("compare:request");
    try {
      const result = await compareSelected(vaultId, selectedCompareDocs.map((document) => document.path), compareMode, syncScroll);
      markCompareSucceeded(result);
      markRuntimeMetric("compare:firstResult");
      measureRuntimeMetric("compare:timeToFirstResult", "compare:request", "compare:firstResult");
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
    markRuntimeMetric("compare:request");
    try {
      const result = await compareSiblings(vaultId, basePath, syncScroll, compareLimit, compareMode);
      markCompareSucceeded(result, { baseSource: result.panes[0]?.source || "" });
      markRuntimeMetric("compare:firstResult");
      measureRuntimeMetric("compare:timeToFirstResult", "compare:request", "compare:firstResult");
      setAskRemovedPaths([]);
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : "Compare same filename failed");
    } finally {
      setIsComparing(false);
    }
  };

  // Same base-path resolution as handleCompareSameFilename, but compares the
  // logical document's dated/versioned siblings (BE H-30 version_pair mode).
  const handleCompareVersions = async () => {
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
    markRuntimeMetric("compare:request");
    try {
      const result = await compareVersions(vaultId, basePath, syncScroll, compareLimit, compareMode);
      markCompareSucceeded(result, { baseSource: result.panes[0]?.source || "" });
      markRuntimeMetric("compare:firstResult");
      measureRuntimeMetric("compare:timeToFirstResult", "compare:request", "compare:firstResult");
      setAskRemovedPaths([]);
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : "Compare versions failed");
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

  return {
    handleCompare,
    updateCompareFile,
    handleCompareSameFilename,
    handleCompareVersions,
    startCompareFromReader,
  };
}
