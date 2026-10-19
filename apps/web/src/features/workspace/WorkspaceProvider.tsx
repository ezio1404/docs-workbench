import { useRouter } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useMemo, useReducer, type ReactNode } from "react";

import { workspacePageFromPath, workspacePathForPage } from "@/lib/urlState";
import type { AIContextMode, CurrentSubject, HandoffLineage, WorkspacePage } from "@/lib/workbench";

type Updater<T> = T | ((previous: T) => T);

type AskPromptPrefill = {
  key: string;
  prompt: string;
};

type WorkspaceState = {
  activePage: WorkspacePage;
  currentSubject: CurrentSubject | null;
  lastHandoff: HandoffLineage | null;
  aiContextMode: AIContextMode;
  askRemovedPaths: string[];
  askPromptPrefill: AskPromptPrefill | null;
};

type WorkspaceAction =
  | { type: "page/activated"; page: WorkspacePage }
  | { type: "handoff/activated"; lineage: HandoffLineage }
  | { type: "subject/changed"; value: Updater<CurrentSubject | null> }
  | { type: "aiContextMode/changed"; value: AIContextMode }
  | { type: "askRemovedPaths/changed"; value: Updater<string[]> }
  | { type: "askPromptPrefill/changed"; value: AskPromptPrefill | null }
  | { type: "workspace/contextReset" };

type WorkspaceContextValue = WorkspaceState & {
  activatePage: (page: WorkspacePage, options?: { navigate?: boolean }) => void;
  activatePageFromHandoff: (lineage: HandoffLineage) => void;
  resetWorkspaceContext: () => void;
  setAiContextMode: (value: AIContextMode) => void;
  setAskPromptPrefill: (value: AskPromptPrefill | null) => void;
  setAskRemovedPaths: (value: Updater<string[]>) => void;
  setCurrentSubject: (value: Updater<CurrentSubject | null>) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function resolveUpdater<T>(previous: T, value: Updater<T>) {
  return typeof value === "function" ? (value as (previous: T) => T)(previous) : value;
}

function modeForPage(page: WorkspacePage, current: AIContextMode): AIContextMode {
  if (page === "reader" || page === "search") return "reader";
  if (page === "compare") return "compare";
  return current;
}

function areStringArraysEqual(left: string[], right: string[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function createInitialWorkspaceState({
  activePage = "reader",
  aiContextMode,
}: {
  activePage?: WorkspacePage;
  aiContextMode?: AIContextMode;
} = {}): WorkspaceState {
  const initialAiContextMode = aiContextMode || (activePage === "compare" ? "compare" : "reader");
  return {
    activePage,
    currentSubject: null,
    lastHandoff: null,
    aiContextMode: modeForPage(activePage, initialAiContextMode),
    askRemovedPaths: [],
    askPromptPrefill: null,
  };
}

function sameSubject(a: CurrentSubject | null, b: CurrentSubject | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (Object.keys(a) as (keyof CurrentSubject)[]).every((key) => a[key] === b[key]) && Object.keys(a).length === Object.keys(b).length;
}

function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "page/activated":
      if (
        state.activePage === action.page &&
        state.lastHandoff === null &&
        state.aiContextMode === modeForPage(action.page, state.aiContextMode)
      ) {
        return state;
      }
      return {
        ...state,
        activePage: action.page,
        lastHandoff: null,
        aiContextMode: modeForPage(action.page, state.aiContextMode),
      };
    case "handoff/activated":
      return {
        ...state,
        activePage: action.lineage.toPage,
        lastHandoff: action.lineage,
        aiContextMode: modeForPage(action.lineage.toPage, state.aiContextMode),
      };
    case "subject/changed": {
      const currentSubject = resolveUpdater(state.currentSubject, action.value);
      // Value-equal, not identity: openers rebuild the same subject object, and
      // each new identity re-rendered the whole shell for nothing.
      return sameSubject(currentSubject, state.currentSubject) ? state : { ...state, currentSubject };
    }
    case "aiContextMode/changed":
      return action.value === state.aiContextMode ? state : { ...state, aiContextMode: action.value };
    case "askRemovedPaths/changed": {
      const askRemovedPaths = resolveUpdater(state.askRemovedPaths, action.value);
      return areStringArraysEqual(askRemovedPaths, state.askRemovedPaths) ? state : { ...state, askRemovedPaths };
    }
    case "askPromptPrefill/changed":
      return Object.is(action.value, state.askPromptPrefill) ? state : { ...state, askPromptPrefill: action.value };
    case "workspace/contextReset":
      if (!state.currentSubject && !state.lastHandoff && state.askRemovedPaths.length === 0 && !state.askPromptPrefill) {
        return state;
      }
      return {
        ...state,
        currentSubject: null,
        lastHandoff: null,
        askRemovedPaths: [],
        askPromptPrefill: null,
      };
    default:
      return state;
  }
}

export function WorkspaceProvider({
  children,
  initialAiContextMode,
  initialPage,
}: {
  children: ReactNode;
  initialAiContextMode?: AIContextMode;
  initialPage?: WorkspacePage;
}) {
  const [state, dispatch] = useReducer(
    workspaceReducer,
    {
      activePage: initialPage,
      aiContextMode: initialAiContextMode,
    },
    createInitialWorkspaceState,
  );

  const router = useRouter();

  // Render follows the route, so activating a page must move the router too
  // (pre-router semantics: "activate" = show it). Scan-restore opts out with
  // navigate:false — a mid-session rescan re-applies snapshot state and must
  // not yank the user off their current page.
  const navigateToPage = useCallback(
    (page: WorkspacePage) => {
      if (workspacePageFromPath(router.state.location.pathname) !== page) {
        void router.navigate({ to: workspacePathForPage(page) });
      }
    },
    [router],
  );
  const activatePage = useCallback(
    (page: WorkspacePage, options: { navigate?: boolean } = {}) => {
      dispatch({ type: "page/activated", page });
      if (options.navigate !== false) navigateToPage(page);
    },
    [navigateToPage],
  );
  const activatePageFromHandoff = useCallback(
    (lineage: HandoffLineage) => {
      dispatch({ type: "handoff/activated", lineage });
      navigateToPage(lineage.toPage);
    },
    [navigateToPage],
  );
  const resetWorkspaceContext = useCallback(() => dispatch({ type: "workspace/contextReset" }), []);
  const setAiContextMode = useCallback((value: AIContextMode) => dispatch({ type: "aiContextMode/changed", value }), []);
  const setAskPromptPrefill = useCallback(
    (value: AskPromptPrefill | null) => dispatch({ type: "askPromptPrefill/changed", value }),
    [],
  );
  const setAskRemovedPaths = useCallback(
    (value: Updater<string[]>) => dispatch({ type: "askRemovedPaths/changed", value }),
    [],
  );
  const setCurrentSubject = useCallback(
    (value: Updater<CurrentSubject | null>) => dispatch({ type: "subject/changed", value }),
    [],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      activatePage,
      activatePageFromHandoff,
      resetWorkspaceContext,
      setAiContextMode,
      setAskPromptPrefill,
      setAskRemovedPaths,
      setCurrentSubject,
    }),
    [
      activatePage,
      activatePageFromHandoff,
      resetWorkspaceContext,
      setAiContextMode,
      setAskPromptPrefill,
      setAskRemovedPaths,
      setCurrentSubject,
      state,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return context;
}
