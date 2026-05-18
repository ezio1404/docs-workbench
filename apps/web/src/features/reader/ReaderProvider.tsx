import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  useRef,
  type MutableRefObject,
  type ReactNode,
} from "react";

import type { DocumentSummary, ReadResult } from "@/lib/api";
import type { ReaderUrlPanel } from "@/lib/urlState";

type ReaderState = {
  activeDocument: ReadResult | null;
  openDocumentTabs: DocumentSummary[];
  recentFiles: string[];
  pinnedDocs: string[];
  readerFocusMode: boolean;
  closedTreeKeys: Record<string, boolean>;
  activeHeadingKey: string | null;
  readerRightPanelTab: ReaderUrlPanel;
};

type ReaderAction =
  | { type: "document/opened"; document: ReadResult }
  | { type: "document/cleared" }
  | { type: "tabs/restored"; tabs: DocumentSummary[]; recentFiles: string[]; pinnedDocs: string[]; panel: ReaderUrlPanel }
  | { type: "tab/closed"; path: string }
  | { type: "tabs/closedAll" }
  | { type: "recent/recorded"; paths: string[] }
  | { type: "pin/toggled"; path: string }
  | { type: "focusMode/changed"; value: boolean }
  | { type: "tree/toggled"; key: string }
  | { type: "tree/collapsed"; keys: string[] }
  | { type: "heading/active"; key: string | null | ((previous: string | null) => string | null) }
  | { type: "panel/changed"; panel: ReaderUrlPanel }
  | { type: "reader/reset" };

type ReaderRestoreState = {
  openTabs: DocumentSummary[];
  recentFiles: string[];
  pinnedDocs: string[];
  scrollByPath: Record<string, number>;
  panel: ReaderUrlPanel;
};

type ReaderContextValue = ReaderState & {
  clearActiveDocument: () => void;
  closeAllReaderTabs: () => void;
  closeReaderTab: (path: string) => void;
  collapseFolders: (keys: string[]) => void;
  openDocumentInReader: (document: ReadResult) => void;
  readerScrollByPathRef: MutableRefObject<Record<string, number>>;
  recordReaderScroll: (path: string, top: number) => Record<string, number>;
  recordRecentFiles: (paths: string[]) => void;
  resetReader: () => void;
  restoreReader: (state: ReaderRestoreState) => void;
  setActiveHeadingKey: (key: string | null | ((previous: string | null) => string | null)) => void;
  setReaderFocusMode: (value: boolean) => void;
  setReaderRightPanelTab: (panel: ReaderUrlPanel) => void;
  toggleFolder: (key: string) => void;
  togglePinnedDoc: (path: string) => void;
};

const ReaderContext = createContext<ReaderContextValue | null>(null);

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

function documentTabFromReadResult(document: ReadResult): DocumentSummary {
  return {
    display_title: document.display_title,
    extension: document.extension,
    has_obsidian: document.has_obsidian,
    headings: document.headings,
    line_count: document.line_count,
    name: document.name,
    pagination: document.pagination,
    path: document.path,
    renderer: document.renderer,
    source: document.source,
    title_source: document.title_source,
  };
}

function createInitialReaderState(panel: ReaderUrlPanel): ReaderState {
  return {
    activeDocument: null,
    openDocumentTabs: [],
    recentFiles: [],
    pinnedDocs: [],
    readerFocusMode: false,
    closedTreeKeys: {},
    activeHeadingKey: null,
    readerRightPanelTab: panel,
  };
}

function readerReducer(state: ReaderState, action: ReaderAction): ReaderState {
  switch (action.type) {
    case "document/opened": {
      const tab = documentTabFromReadResult(action.document);
      return {
        ...state,
        activeDocument: action.document,
        openDocumentTabs: state.openDocumentTabs.some((item) => item.path === tab.path)
          ? state.openDocumentTabs.map((item) => (item.path === tab.path ? tab : item))
          : [...state.openDocumentTabs, tab],
        recentFiles: uniquePaths([action.document.path, ...state.recentFiles]),
      };
    }
    case "document/cleared":
      return { ...state, activeDocument: null, activeHeadingKey: null };
    case "tabs/restored":
      return {
        ...state,
        activeDocument: null,
        openDocumentTabs: action.tabs,
        recentFiles: uniquePaths(action.recentFiles),
        pinnedDocs: uniquePaths(action.pinnedDocs, 100),
        readerRightPanelTab: action.panel,
      };
    case "tab/closed": {
      const openDocumentTabs = state.openDocumentTabs.filter((tab) => tab.path !== action.path);
      if (state.activeDocument?.path !== action.path) {
        return { ...state, openDocumentTabs, readerFocusMode: openDocumentTabs.length > 0 ? state.readerFocusMode : false };
      }
      return {
        ...state,
        activeDocument: null,
        activeHeadingKey: null,
        openDocumentTabs,
        readerFocusMode: openDocumentTabs.length > 0 ? state.readerFocusMode : false,
      };
    }
    case "tabs/closedAll":
      return {
        ...state,
        activeDocument: null,
        activeHeadingKey: null,
        openDocumentTabs: [],
        readerFocusMode: false,
      };
    case "recent/recorded":
      return { ...state, recentFiles: uniquePaths([...action.paths, ...state.recentFiles]) };
    case "pin/toggled":
      return {
        ...state,
        pinnedDocs: state.pinnedDocs.includes(action.path)
          ? state.pinnedDocs.filter((item) => item !== action.path)
          : uniquePaths([action.path, ...state.pinnedDocs], 100),
      };
    case "focusMode/changed":
      return { ...state, readerFocusMode: action.value };
    case "tree/toggled":
      return { ...state, closedTreeKeys: { ...state.closedTreeKeys, [action.key]: !state.closedTreeKeys[action.key] } };
    case "tree/collapsed":
      return { ...state, closedTreeKeys: Object.fromEntries(action.keys.map((key) => [key, true])) };
    case "heading/active": {
      const nextKey = typeof action.key === "function" ? action.key(state.activeHeadingKey) : action.key;
      return state.activeHeadingKey === nextKey ? state : { ...state, activeHeadingKey: nextKey };
    }
    case "panel/changed":
      return { ...state, readerRightPanelTab: action.panel };
    case "reader/reset":
      return {
        ...createInitialReaderState("outline"),
        readerRightPanelTab: "outline",
      };
    default:
      return state;
  }
}

export function ReaderProvider({
  children,
  initialRightPanelTab = "outline",
}: {
  children: ReactNode;
  initialRightPanelTab?: ReaderUrlPanel;
}) {
  const [state, dispatch] = useReducer(readerReducer, initialRightPanelTab, createInitialReaderState);
  const readerScrollByPathRef = useRef<Record<string, number>>({});

  const value = useMemo<ReaderContextValue>(
    () => ({
      ...state,
      clearActiveDocument: () => dispatch({ type: "document/cleared" }),
      closeAllReaderTabs: () => dispatch({ type: "tabs/closedAll" }),
      closeReaderTab: (path) => dispatch({ type: "tab/closed", path }),
      collapseFolders: (keys) => dispatch({ type: "tree/collapsed", keys }),
      openDocumentInReader: (document) => dispatch({ type: "document/opened", document }),
      readerScrollByPathRef,
      recordReaderScroll: (path, top) => {
        const nextScroll = {
          ...readerScrollByPathRef.current,
          [path]: top,
        };
        readerScrollByPathRef.current = nextScroll;
        return nextScroll;
      },
      recordRecentFiles: (paths) => dispatch({ type: "recent/recorded", paths }),
      resetReader: () => {
        readerScrollByPathRef.current = {};
        dispatch({ type: "reader/reset" });
      },
      restoreReader: (nextState) => {
        readerScrollByPathRef.current = nextState.scrollByPath;
        dispatch({
          type: "tabs/restored",
          tabs: nextState.openTabs,
          recentFiles: nextState.recentFiles,
          pinnedDocs: nextState.pinnedDocs,
          panel: nextState.panel,
        });
      },
      setActiveHeadingKey: (key) => dispatch({ type: "heading/active", key }),
      setReaderFocusMode: (value) => dispatch({ type: "focusMode/changed", value }),
      setReaderRightPanelTab: (panel) => dispatch({ type: "panel/changed", panel }),
      toggleFolder: (key) => dispatch({ type: "tree/toggled", key }),
      togglePinnedDoc: (path) => dispatch({ type: "pin/toggled", path }),
    }),
    [state],
  );

  return <ReaderContext.Provider value={value}>{children}</ReaderContext.Provider>;
}

export function useReader() {
  const context = useContext(ReaderContext);
  if (!context) {
    throw new Error("useReader must be used inside ReaderProvider");
  }
  return context;
}
