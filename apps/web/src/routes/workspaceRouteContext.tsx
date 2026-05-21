import { createContext, useContext, type ComponentProps, type ReactNode, type RefObject } from "react";

import type { ComparePage } from "@/components/CompareWorkspace.lazy";
import type { FirstRunState } from "@/components/FirstRunState";
import type { ReaderPage } from "@/components/ReaderWorkspace.lazy";
import type { SearchWorkspace } from "@/components/SearchWorkspace.lazy";
import type { DocumentSummary } from "@/lib/api";
import type { HandoffLineage, WorkspacePage } from "@/lib/workbench";

export type WorkspaceRouteContextValue = {
  activePage: WorkspacePage;
  comparePageProps: ComponentProps<typeof ComparePage>;
  handleReaderScroll: () => void;
  lastHandoff: HandoffLineage | null;
  reader: {
    activePath?: string;
    firstRunProps: ComponentProps<typeof FirstRunState>;
    focusMode: boolean;
    onCloseAll: () => void;
    onCloseTab: (path: string) => void;
    onOpenTab: (path: string) => void;
    onPrefetchTab: (path: string) => void;
    onToggleFocusMode: () => void;
    pageProps: ComponentProps<typeof ReaderPage>;
    showFirstRun: boolean;
    tabs: DocumentSummary[];
    tabsRef: RefObject<HTMLDivElement | null>;
  };
  readerLayoutFocused: boolean;
  readerScrollRef: RefObject<HTMLElement | null>;
  searchWorkspaceProps: ComponentProps<typeof SearchWorkspace>;
  urlSyncReady: boolean;
};

const WorkspaceRouteContext = createContext<WorkspaceRouteContextValue | null>(null);

export function WorkspaceRouteContextProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: WorkspaceRouteContextValue;
}) {
  return <WorkspaceRouteContext.Provider value={value}>{children}</WorkspaceRouteContext.Provider>;
}

export function useWorkspaceRouteContext() {
  const context = useContext(WorkspaceRouteContext);
  if (!context) {
    throw new Error("Workspace route context is only available inside AppShellWorkspaceMain");
  }
  return context;
}
