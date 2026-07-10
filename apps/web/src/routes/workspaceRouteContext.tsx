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
    // Open a doc and scroll to a heading on arrival (Ask citations, cross-page
    // jumps). Uses the reader's pending-heading channel, so it works whether or
    // not the doc is already open.
    onOpenTabAtHeading: (path: string, headingSlug: string | null) => void;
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

// Returns null when rendered outside AppShellWorkspaceMain. This happens for one
// frame during a workspace→standalone navigation: the router keeps the leaving
// workspace route mounted while the next (lazy) route loads, but RootLayout has
// already swapped to the bare branch and dropped this provider. The workspace
// route components guard on null and render nothing in that window.
export function useWorkspaceRouteContext(): WorkspaceRouteContextValue | null {
  return useContext(WorkspaceRouteContext);
}
