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
  // VS Code-style preview tab: at most one open tab is provisional. Visiting a
  // new document reuses this slot instead of appending; editing or an explicit
  // pin promotes it to a permanent tab. null when no provisional tab exists.
  previewTabPath: string | null;
  recentFiles: string[];
  pinnedDocs: string[];
  readerFocusMode: boolean;
  closedTreeKeys: Record<string, boolean>;
  activeHeadingKey: string | null;
  readerRightPanelTab: ReaderUrlPanel;
};

type ReaderAction =
  | { type: "document/opened"; document: ReadResult; pinned: boolean }
  | { type: "document/cleared" }
  | { type: "tabs/restored"; tabs: DocumentSummary[]; recentFiles: string[]; pinnedDocs: string[]; panel: ReaderUrlPanel }
  | { type: "tab/pinned"; path: string }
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
  // `pinned` controls VS Code-style preview tabs: false opens (or reuses) the
  // single provisional tab, true opens a permanent tab. Defaults to true so
  // non-navigation callers (e.g. save refresh) never demote a tab.
  openDocumentInReader: (document: ReadResult, options?: { pinned?: boolean }) => void;
  pinReaderTab: (path: string) => void;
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
    mtime_ns: 0,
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
    previewTabPath: null,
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
      const exists = state.openDocumentTabs.some((item) => item.path === tab.path);
      let openDocumentTabs: DocumentSummary[];
      let previewTabPath = state.previewTabPath;

      if (exists) {
        // Refresh the tab's metadata in place. A pin intent on an existing
        // provisional tab promotes it; otherwise its status is left untouched
        // (a permanent tab stays permanent, the preview tab stays preview).
        openDocumentTabs = state.openDocumentTabs.map((item) => (item.path === tab.path ? tab : item));
        if (action.pinned && previewTabPath === tab.path) previewTabPath = null;
      } else if (action.pinned) {
        // Permanent open: append, leaving any existing provisional tab as-is.
        openDocumentTabs = [...state.openDocumentTabs, tab];
      } else {
        // Preview open: reuse the single provisional slot so browsing does not
        // accumulate tabs. Replace it in place to keep its strip position.
        const slot = previewTabPath;
        const hasSlot = slot != null && state.openDocumentTabs.some((item) => item.path === slot);
        openDocumentTabs = hasSlot
          ? state.openDocumentTabs.map((item) => (item.path === slot ? tab : item))
          : [...state.openDocumentTabs, tab];
        previewTabPath = tab.path;
      }

      return {
        ...state,
        activeDocument: action.document,
        openDocumentTabs,
        previewTabPath,
        recentFiles: uniquePaths([action.document.path, ...state.recentFiles]),
      };
    }
    case "tab/pinned":
      return state.previewTabPath === action.path ? { ...state, previewTabPath: null } : state;
    case "document/cleared":
      return { ...state, activeDocument: null, activeHeadingKey: null };
    case "tabs/restored":
      return {
        ...state,
        activeDocument: null,
        openDocumentTabs: action.tabs,
        previewTabPath: null,
        recentFiles: uniquePaths(action.recentFiles),
        pinnedDocs: uniquePaths(action.pinnedDocs, 100),
        readerRightPanelTab: action.panel,
      };
    case "tab/closed": {
      const openDocumentTabs = state.openDocumentTabs.filter((tab) => tab.path !== action.path);
      const previewTabPath = state.previewTabPath === action.path ? null : state.previewTabPath;
      if (state.activeDocument?.path !== action.path) {
        return {
          ...state,
          openDocumentTabs,
          previewTabPath,
          readerFocusMode: openDocumentTabs.length > 0 ? state.readerFocusMode : false,
        };
      }
      return {
        ...state,
        activeDocument: null,
        activeHeadingKey: null,
        openDocumentTabs,
        previewTabPath,
        readerFocusMode: openDocumentTabs.length > 0 ? state.readerFocusMode : false,
      };
    }
    case "tabs/closedAll":
      return {
        ...state,
        activeDocument: null,
        activeHeadingKey: null,
        openDocumentTabs: [],
        previewTabPath: null,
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

  // Actions close over dispatch/refs only, so their identities never change.
  // Keeping them out of the [state] memo lets consumers (and memoized children
  // like the document tree) stay referentially stable across state churn such
  // as the scroll spy's per-section activeHeadingKey updates.
  const actions = useMemo<Omit<ReaderContextValue, keyof ReaderState>>(
    () => ({
      clearActiveDocument: () => dispatch({ type: "document/cleared" }),
      closeAllReaderTabs: () => dispatch({ type: "tabs/closedAll" }),
      closeReaderTab: (path) => dispatch({ type: "tab/closed", path }),
      collapseFolders: (keys) => dispatch({ type: "tree/collapsed", keys }),
      openDocumentInReader: (document, options) =>
        dispatch({ type: "document/opened", document, pinned: options?.pinned ?? true }),
      pinReaderTab: (path) => dispatch({ type: "tab/pinned", path }),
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
    [],
  );

  const value = useMemo<ReaderContextValue>(() => ({ ...state, ...actions }), [state, actions]);

  return <ReaderContext.Provider value={value}>{children}</ReaderContext.Provider>;
}

export function useReader() {
  const context = useContext(ReaderContext);
  if (!context) {
    throw new Error("useReader must be used inside ReaderProvider");
  }
  return context;
}
