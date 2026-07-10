import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from "react";

import type { CompareMode, CompareResult, DocumentSummary } from "@/lib/api";
import { normalizeCompareLimit, sourcesForFileName } from "@/lib/workbench";

type CompareState = {
  compareResult: CompareResult | null;
  isComparing: boolean;
  compareLimit: number;
  compareMode: CompareMode;
  compareTargetName: string;
  baseCompareSource: string;
  selectedCompareSources: string[];
  selectedCompareFiles: Record<string, string>;
  // Basket (P-d): the authoritative, ordered list of paths to compare (first =
  // base). When non-empty it overrides the folder-source selection above, which
  // stays as the auto-seed/fallback. ponytail: two selection models coexist;
  // collapse to this one once the folder chips are fully retired.
  selectedComparePaths: string[];
  userClearedSelection: boolean;
  syncScroll: boolean;
};

type CompareRestoreState = {
  compareLimit: number;
  compareMode: CompareMode;
  compareTargetName: string;
  baseCompareSource: string;
  selectedCompareSources: string[];
  selectedCompareFiles: Record<string, string>;
  comparePaths?: string[];
  syncScroll: boolean;
};

type CompareAction =
  | { type: "compare/reset" }
  | { type: "compare/restored"; state: CompareRestoreState }
  | { type: "compare/resultChanged"; result: CompareResult | null }
  | { type: "compare/runningChanged"; value: boolean }
  | { type: "compare/succeeded"; result: CompareResult; baseSource?: string }
  | { type: "limit/changed"; value: number }
  | { type: "mode/changed"; value: CompareMode }
  | {
      type: "selection/scanRefreshed";
      activeDocument: DocumentSummary | null;
      availableSources: string[];
      documentsBySource: Record<string, DocumentSummary[]>;
    }
  | { type: "selection/documentFocused"; document: DocumentSummary }
  | { type: "selection/sourceToggled"; source: string; documentsBySource: Record<string, DocumentSummary[]> }
  | { type: "selection/baseChosen"; source: string }
  | { type: "paths/set"; paths: string[] }
  | { type: "selection/fileChosen"; source: string; path: string; documentsBySource: Record<string, DocumentSummary[]> }
  | {
      type: "selection/fromReader";
      availableSources: string[];
      document: DocumentSummary;
      documentsBySource: Record<string, DocumentSummary[]>;
    }
  | { type: "syncScroll/changed"; value: boolean };

type CompareContextValue = CompareState & {
  chooseCompareBase: (source: string) => void;
  chooseCompareFile: (source: string, path: string, documentsBySource: Record<string, DocumentSummary[]>) => void;
  focusCompareDocument: (document: DocumentSummary) => void;
  markCompareSucceeded: (result: CompareResult, options?: { baseSource?: string }) => void;
  refreshCompareSelection: (payload: {
    activeDocument: DocumentSummary | null;
    availableSources: string[];
    documentsBySource: Record<string, DocumentSummary[]>;
  }) => void;
  resetCompare: () => void;
  restoreCompare: (state: CompareRestoreState) => void;
  selectCompareFromReader: (
    document: DocumentSummary,
    availableSources: string[],
    documentsBySource: Record<string, DocumentSummary[]>,
  ) => void;
  setComparePaths: (paths: string[]) => void;
  setCompareResult: (result: CompareResult | null) => void;
  setIsComparing: (value: boolean) => void;
  setSyncScroll: (value: boolean) => void;
  toggleCompareSource: (source: string, documentsBySource: Record<string, DocumentSummary[]>) => void;
  updateCompareLimit: (value: number) => void;
  updateCompareMode: (value: CompareMode) => void;
};

const CompareContext = createContext<CompareContextValue | null>(null);

function equalStringArrays(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function equalStringRecords(left: Record<string, string>, right: Record<string, string>) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => left[key] === right[key]);
}

function limitSourcesPreservingBase(sources: string[], limit: number, baseSource: string) {
  const nextSources = sources.slice(0, limit);
  if (!baseSource || nextSources.includes(baseSource) || !sources.includes(baseSource)) {
    return nextSources;
  }
  return [...sources.slice(0, Math.max(0, limit - 1)), baseSource];
}

function pruneFilesForSources(files: Record<string, string>, sources: string[]) {
  const allowed = new Set(sources);
  return Object.fromEntries(Object.entries(files).filter(([source]) => allowed.has(source)));
}

function chooseBaseSource(previous: string, preferred: string | undefined, sources: string[]) {
  if (previous && sources.includes(previous)) return previous;
  if (preferred && sources.includes(preferred)) return preferred;
  return sources[0] || "";
}

function selectedDocuments(
  sources: string[],
  files: Record<string, string>,
  documentsBySource: Record<string, DocumentSummary[]>,
) {
  return sources
    .map((source) => (documentsBySource[source] || []).find((document) => document.path === files[source]))
    .filter((document): document is DocumentSummary => Boolean(document));
}

function targetNameFromSelection(
  targetName: string,
  sources: string[],
  files: Record<string, string>,
  documentsBySource: Record<string, DocumentSummary[]>,
) {
  const names = new Set(selectedDocuments(sources, files, documentsBySource).map((document) => document.name));
  if (names.size !== 1) return targetName;
  const [selectedName] = [...names];
  return selectedName || targetName;
}

function reconcileSelectedFiles({
  documentsBySource,
  files,
  sources,
  targetName,
  targetNameChanged,
}: {
  documentsBySource: Record<string, DocumentSummary[]>;
  files: Record<string, string>;
  sources: string[];
  targetName: string;
  targetNameChanged: boolean;
}) {
  const next: Record<string, string> = {};
  sources.forEach((source) => {
    const documents = documentsBySource[source] || [];
    const previousPath = files[source];
    const previousDocument = documents.find((document) => document.path === previousPath);
    const sameName = targetName ? documents.find((document) => document.name === targetName) : undefined;
    if (targetNameChanged && sameName) {
      next[source] = sameName.path;
      return;
    }
    next[source] = previousDocument ? previousPath : (sameName || documents[0])?.path || "";
  });
  return next;
}

function selectionFromResult(result: CompareResult, preferredBaseSource?: string) {
  const sources = result.panes.map((pane) => pane.source);
  const files = Object.fromEntries(result.panes.map((pane) => [pane.source, pane.path]));
  const baseSource =
    preferredBaseSource && sources.includes(preferredBaseSource)
      ? preferredBaseSource
      : sources[0] || "";
  return { sources, files, baseSource };
}

function createInitialCompareState({
  compareLimit = 3,
  compareMode = "side-by-side",
  syncScroll = true,
}: {
  compareLimit?: number;
  compareMode?: CompareMode;
  syncScroll?: boolean;
} = {}): CompareState {
  return {
    compareResult: null,
    isComparing: false,
    compareLimit: normalizeCompareLimit(compareLimit),
    compareMode,
    compareTargetName: "",
    baseCompareSource: "",
    selectedCompareSources: [],
    selectedCompareFiles: {},
    selectedComparePaths: [],
    userClearedSelection: false,
    syncScroll,
  };
}

// Dedupe + cap a basket of paths, preserving order (first = base).
function boundComparePaths(paths: string[], limit: number) {
  const next: string[] = [];
  for (const path of paths) {
    if (path && !next.includes(path) && next.length < limit) next.push(path);
  }
  return next;
}

function compareReducer(state: CompareState, action: CompareAction): CompareState {
  switch (action.type) {
    case "compare/reset":
      return {
        ...state,
        compareResult: null,
        isComparing: false,
        compareTargetName: "",
        baseCompareSource: "",
        selectedCompareSources: [],
        selectedCompareFiles: {},
        selectedComparePaths: [],
        userClearedSelection: false,
      };
    case "compare/restored": {
      const selectedCompareSources = action.state.selectedCompareSources.slice(0, normalizeCompareLimit(action.state.compareLimit));
      const baseCompareSource = selectedCompareSources.includes(action.state.baseCompareSource)
        ? action.state.baseCompareSource
        : selectedCompareSources[0] || "";
      return {
        ...state,
        ...action.state,
        compareLimit: normalizeCompareLimit(action.state.compareLimit),
        baseCompareSource,
        selectedCompareSources,
        selectedCompareFiles: pruneFilesForSources(action.state.selectedCompareFiles, selectedCompareSources),
        selectedComparePaths: boundComparePaths(action.state.comparePaths || [], normalizeCompareLimit(action.state.compareLimit)),
        compareResult: null,
        isComparing: false,
        userClearedSelection: false,
      };
    }
    case "compare/resultChanged":
      return state.compareResult === action.result ? state : { ...state, compareResult: action.result };
    case "compare/runningChanged":
      return state.isComparing === action.value ? state : { ...state, isComparing: action.value };
    case "compare/succeeded": {
      const selection = selectionFromResult(action.result, action.baseSource || state.baseCompareSource);
      return {
        ...state,
        compareResult: action.result,
        compareTargetName: action.result.name,
        baseCompareSource: selection.baseSource,
        selectedCompareSources: selection.sources,
        selectedCompareFiles: selection.files,
        // Mirror the compared set into the basket so auto-fillers (same filename /
        // versions / from reader) prefill it and the chips show what's rendered.
        selectedComparePaths: action.result.panes.map((pane) => pane.path),
        userClearedSelection: false,
        isComparing: false,
      };
    }
    case "limit/changed": {
      const nextLimit = normalizeCompareLimit(action.value);
      const nextSources = limitSourcesPreservingBase(state.selectedCompareSources, nextLimit, state.baseCompareSource);
      const nextFiles = pruneFilesForSources(state.selectedCompareFiles, nextSources);
      const nextBaseSource = chooseBaseSource(state.baseCompareSource, undefined, nextSources);
      const nextComparePaths = state.selectedComparePaths.slice(0, nextLimit);
      if (
        state.compareLimit === nextLimit &&
        state.compareResult === null &&
        state.baseCompareSource === nextBaseSource &&
        equalStringArrays(state.selectedCompareSources, nextSources) &&
        equalStringArrays(state.selectedComparePaths, nextComparePaths) &&
        equalStringRecords(state.selectedCompareFiles, nextFiles)
      ) {
        return state;
      }
      return {
        ...state,
        compareLimit: nextLimit,
        baseCompareSource: nextBaseSource,
        selectedCompareSources: nextSources,
        selectedCompareFiles: nextFiles,
        selectedComparePaths: nextComparePaths,
        userClearedSelection: nextSources.length === 0 ? state.userClearedSelection : false,
        compareResult: null,
      };
    }
    case "selection/scanRefreshed": {
      const availableSources = action.availableSources.filter((source) => (action.documentsBySource[source] || []).length > 0);
      if (availableSources.length === 0) {
        return {
          ...state,
          compareTargetName: "",
          baseCompareSource: "",
          selectedCompareSources: [],
          selectedCompareFiles: {},
          userClearedSelection: false,
        };
      }
      let targetName = state.compareTargetName;
      let nextSources = limitSourcesPreservingBase(
        state.selectedCompareSources.filter((source) => availableSources.includes(source)),
        state.compareLimit,
        state.baseCompareSource,
      );
      let userClearedSelection = state.userClearedSelection;
      if (nextSources.length > 0) {
        userClearedSelection = false;
      }
      const targetNameChanged = state.compareTargetName !== targetName;
      let nextFiles = reconcileSelectedFiles({
        documentsBySource: action.documentsBySource,
        files: state.selectedCompareFiles,
        sources: nextSources,
        targetName,
        targetNameChanged,
      });
      targetName = targetNameFromSelection(targetName, nextSources, nextFiles, action.documentsBySource);
      if (targetName !== state.compareTargetName && !targetNameChanged) {
        nextFiles = reconcileSelectedFiles({
          documentsBySource: action.documentsBySource,
          files: nextFiles,
          sources: nextSources,
          targetName,
          targetNameChanged: true,
        });
      }
      return {
        ...state,
        compareTargetName: targetName,
        baseCompareSource: chooseBaseSource(state.baseCompareSource, action.activeDocument?.source, nextSources),
        selectedCompareSources: nextSources,
        selectedCompareFiles: nextFiles,
        userClearedSelection,
      };
    }
    case "selection/documentFocused": {
      const sourceIsSelected = state.selectedCompareSources.includes(action.document.source);
      if (!sourceIsSelected) return state;
      return {
        ...state,
        compareTargetName: action.document.name,
        baseCompareSource: action.document.source,
        selectedCompareFiles: { ...state.selectedCompareFiles, [action.document.source]: action.document.path },
      };
    }
    case "selection/sourceToggled": {
      if (state.selectedCompareSources.includes(action.source)) {
        if (action.source === state.baseCompareSource) return state;
        const nextSources = state.selectedCompareSources.filter((source) => source !== action.source);
        return {
          ...state,
          compareResult: null,
          baseCompareSource: chooseBaseSource(state.baseCompareSource, undefined, nextSources),
          selectedCompareSources: nextSources,
          selectedCompareFiles: pruneFilesForSources(state.selectedCompareFiles, nextSources),
          userClearedSelection: nextSources.length === 0,
        };
      }
      if (state.selectedCompareSources.length >= state.compareLimit) return state;
      const nextSources = [...state.selectedCompareSources, action.source];
      const nextFiles = reconcileSelectedFiles({
        documentsBySource: action.documentsBySource,
        files: state.selectedCompareFiles,
        sources: nextSources,
        targetName: state.compareTargetName,
        targetNameChanged: false,
      });
      return {
        ...state,
        compareResult: null,
        baseCompareSource: chooseBaseSource(state.baseCompareSource, action.source, nextSources),
        selectedCompareSources: nextSources,
        selectedCompareFiles: nextFiles,
        userClearedSelection: false,
      };
    }
    case "selection/baseChosen":
      if (!state.selectedCompareSources.includes(action.source)) return state;
      return state.baseCompareSource === action.source && state.compareResult === null
        ? state
        : { ...state, baseCompareSource: action.source, compareResult: null };
    case "paths/set": {
      const nextPaths = boundComparePaths(action.paths, state.compareLimit);
      if (equalStringArrays(state.selectedComparePaths, nextPaths) && state.compareResult === null) return state;
      return { ...state, selectedComparePaths: nextPaths, compareResult: null };
    }
    case "selection/fileChosen": {
      const selectedDocument = (action.documentsBySource[action.source] || []).find((document) => document.path === action.path);
      const targetName = selectedDocument?.name || state.compareTargetName;
      const nextSources = state.selectedCompareSources.includes(action.source)
        ? state.selectedCompareSources
        : state.selectedCompareSources.length < state.compareLimit
          ? [...state.selectedCompareSources, action.source]
          : state.selectedCompareSources;
      const nextFiles = { ...state.selectedCompareFiles, [action.source]: action.path };
      if (selectedDocument?.name) {
        nextSources.forEach((source) => {
          if (source === action.source) return;
          const sameName = action.documentsBySource[source]?.find((document) => document.name === selectedDocument.name);
          if (sameName) nextFiles[source] = sameName.path;
        });
      }
      return {
        ...state,
        compareResult: null,
        compareTargetName: targetName,
        baseCompareSource: chooseBaseSource(state.baseCompareSource, action.source, nextSources),
        selectedCompareSources: nextSources,
        selectedCompareFiles: pruneFilesForSources(nextFiles, nextSources),
        userClearedSelection: false,
      };
    }
    case "selection/fromReader": {
      const targetName = action.document.name;
      const sameNameSources = action.availableSources.filter((source) =>
        action.documentsBySource[source]?.some((document) => document.name === targetName),
      );
      const nextSources = (sameNameSources.length >= 2 ? sameNameSources : action.availableSources).slice(0, state.compareLimit);
      const nextFiles = { [action.document.source]: action.document.path };
      nextSources.forEach((source) => {
        const match = action.documentsBySource[source]?.find((document) => document.name === targetName);
        if (match) nextFiles[source] = match.path;
      });
      return {
        ...state,
        compareResult: null,
        compareTargetName: targetName,
        baseCompareSource: nextSources.includes(action.document.source) ? action.document.source : nextSources[0] || "",
        selectedCompareSources: nextSources,
        selectedCompareFiles: pruneFilesForSources(nextFiles, nextSources),
        userClearedSelection: false,
      };
    }
    case "mode/changed":
      return state.compareMode === action.value && state.compareResult === null
        ? state
        : { ...state, compareMode: action.value, compareResult: null };
    case "syncScroll/changed":
      return state.syncScroll === action.value ? state : { ...state, syncScroll: action.value };
    default:
      return state;
  }
}

export function CompareProvider({
  children,
  initialCompareLimit,
  initialCompareMode,
  initialSyncScroll,
}: {
  children: ReactNode;
  initialCompareLimit?: number;
  initialCompareMode?: CompareMode;
  initialSyncScroll?: boolean;
}) {
  const [state, dispatch] = useReducer(
    compareReducer,
    {
      compareLimit: initialCompareLimit,
      compareMode: initialCompareMode,
      syncScroll: initialSyncScroll,
    },
    createInitialCompareState,
  );

  const chooseCompareBase = useCallback((source: string) => {
    dispatch({ type: "selection/baseChosen", source });
  }, []);

  const chooseCompareFile = useCallback((source: string, path: string, documentsBySource: Record<string, DocumentSummary[]>) => {
    dispatch({ type: "selection/fileChosen", source, path, documentsBySource });
  }, []);

  const focusCompareDocument = useCallback((document: DocumentSummary) => {
    dispatch({ type: "selection/documentFocused", document });
  }, []);

  const markCompareSucceeded = useCallback((result: CompareResult, options: { baseSource?: string } = {}) => {
    dispatch({ type: "compare/succeeded", result, baseSource: options.baseSource });
  }, []);

  const refreshCompareSelection = useCallback(
    (payload: {
      activeDocument: DocumentSummary | null;
      availableSources: string[];
      documentsBySource: Record<string, DocumentSummary[]>;
    }) => {
      dispatch({ type: "selection/scanRefreshed", ...payload });
    },
    [],
  );

  const resetCompare = useCallback(() => {
    dispatch({ type: "compare/reset" });
  }, []);

  const restoreCompare = useCallback((nextState: CompareRestoreState) => {
    dispatch({ type: "compare/restored", state: nextState });
  }, []);

  const selectCompareFromReader = useCallback(
    (document: DocumentSummary, availableSources: string[], documentsBySource: Record<string, DocumentSummary[]>) => {
      dispatch({ type: "selection/fromReader", document, availableSources, documentsBySource });
    },
    [],
  );

  const setComparePaths = useCallback((paths: string[]) => {
    dispatch({ type: "paths/set", paths });
  }, []);

  const setCompareResult = useCallback((result: CompareResult | null) => {
    dispatch({ type: "compare/resultChanged", result });
  }, []);

  const setIsComparing = useCallback((value: boolean) => {
    dispatch({ type: "compare/runningChanged", value });
  }, []);

  const setSyncScroll = useCallback((value: boolean) => {
    dispatch({ type: "syncScroll/changed", value });
  }, []);

  const toggleCompareSource = useCallback((source: string, documentsBySource: Record<string, DocumentSummary[]>) => {
    dispatch({ type: "selection/sourceToggled", source, documentsBySource });
  }, []);

  const updateCompareLimit = useCallback((value: number) => {
    dispatch({ type: "limit/changed", value });
  }, []);

  const updateCompareMode = useCallback((value: CompareMode) => {
    dispatch({ type: "mode/changed", value });
  }, []);

  const value = useMemo<CompareContextValue>(
    () => ({
      ...state,
      chooseCompareBase,
      chooseCompareFile,
      focusCompareDocument,
      markCompareSucceeded,
      refreshCompareSelection,
      resetCompare,
      restoreCompare,
      selectCompareFromReader,
      setComparePaths,
      setCompareResult,
      setIsComparing,
      setSyncScroll,
      toggleCompareSource,
      updateCompareLimit,
      updateCompareMode,
    }),
    [
      chooseCompareBase,
      chooseCompareFile,
      focusCompareDocument,
      markCompareSucceeded,
      refreshCompareSelection,
      resetCompare,
      restoreCompare,
      selectCompareFromReader,
      setComparePaths,
      setCompareResult,
      setIsComparing,
      setSyncScroll,
      state,
      toggleCompareSource,
      updateCompareLimit,
      updateCompareMode,
    ],
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) {
    throw new Error("useCompare must be used inside CompareProvider");
  }
  return context;
}
