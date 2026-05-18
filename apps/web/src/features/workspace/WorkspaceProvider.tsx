import { createContext, useContext, useMemo, useReducer, type ReactNode } from "react";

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
  activatePage: (page: WorkspacePage) => void;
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

function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "page/activated":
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
    case "subject/changed":
      return { ...state, currentSubject: resolveUpdater(state.currentSubject, action.value) };
    case "aiContextMode/changed":
      return { ...state, aiContextMode: action.value };
    case "askRemovedPaths/changed":
      return { ...state, askRemovedPaths: resolveUpdater(state.askRemovedPaths, action.value) };
    case "askPromptPrefill/changed":
      return { ...state, askPromptPrefill: action.value };
    case "workspace/contextReset":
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

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      activatePage: (page) => dispatch({ type: "page/activated", page }),
      activatePageFromHandoff: (lineage) => dispatch({ type: "handoff/activated", lineage }),
      resetWorkspaceContext: () => dispatch({ type: "workspace/contextReset" }),
      setAiContextMode: (value) => dispatch({ type: "aiContextMode/changed", value }),
      setAskPromptPrefill: (value) => dispatch({ type: "askPromptPrefill/changed", value }),
      setAskRemovedPaths: (value) => dispatch({ type: "askRemovedPaths/changed", value }),
      setCurrentSubject: (value) => dispatch({ type: "subject/changed", value }),
    }),
    [state],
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
