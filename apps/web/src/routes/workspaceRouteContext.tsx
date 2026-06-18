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
    onCloseTabsToRight: (path: string) => void;
    onCloseTabsToLeft: (path: string) => void;
    onCloseOtherTabs: (path: string) => void;
    onOpenTab: (path: string) => void;
    onPinTab: (path: string) => void;
    onPrefetchTab: (path: string) => void;
    onToggleFocusMode: () => void;
    // scrollRef/onScroll/capped are injected by ReaderRoute from the top-level
    // context (the reader body owns the scroll region), not by the upstream
    // pageProps builder.
    pageProps: Omit<ComponentProps<typeof ReaderPage>, "scrollRef" | "onScroll" | "capped" | "focusMode" | "onToggleFocusMode">;
    // Path of the provisional preview tab, if any (rendered italic in the strip).
    previewPath?: string;
    showFirstRun: boolean;
    tabs: DocumentSummary[];
    tabsRef: RefObject<HTMLDivElement | null>;
  };
  readerLayoutFocused: boolean;
  readerMainCapped: boolean;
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
