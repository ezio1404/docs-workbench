import { Outlet } from "@tanstack/react-router";

import { LineageNotice } from "@/components/LineageNotice";
import { ReaderTabs } from "@/components/ReaderTabs";
import { WorkspaceRouteContextProvider, type WorkspaceRouteContextValue } from "@/routes/workspaceRouteContext";
import { cn } from "@/lib/utils";

export type AppShellWorkspaceMainProps = WorkspaceRouteContextValue;

export function AppShellWorkspaceMain({
  activePage,
  comparePageProps,
  handleReaderScroll,
  lastHandoff,
  reader,
  readerLayoutFocused,
  readerScrollRef,
  searchWorkspaceProps,
  urlSyncReady,
}: AppShellWorkspaceMainProps) {
  const routeContext = {
    activePage,
    comparePageProps,
    handleReaderScroll,
    lastHandoff,
    reader,
    readerLayoutFocused,
    readerScrollRef,
    searchWorkspaceProps,
    urlSyncReady,
  };

  return (
    <main
      ref={readerScrollRef}
      className={cn(
        "reader-main-scroll min-h-0 overflow-x-hidden p-4",
        activePage === "ask" ? "overflow-hidden" : "overflow-y-auto",
        activePage === "reader" && "pt-0",
        readerLayoutFocused && "lg:mx-auto lg:w-full lg:max-w-5xl",
      )}
      onScroll={activePage === "reader" ? handleReaderScroll : undefined}
    >
      {activePage === "reader" && (
        <ReaderTabs
          activePath={reader.activePath}
          focusMode={reader.focusMode}
          tabs={reader.tabs}
          tabsRef={reader.tabsRef}
          onClose={reader.onCloseTab}
          onCloseAll={reader.onCloseAll}
          onOpen={reader.onOpenTab}
          onPrefetch={reader.onPrefetchTab}
          onToggleFocusMode={reader.onToggleFocusMode}
        />
      )}
      {activePage !== "reader" && <LineageNotice lineage={lastHandoff?.toPage === activePage ? lastHandoff : null} />}
      <WorkspaceRouteContextProvider value={routeContext}>
        <Outlet />
      </WorkspaceRouteContextProvider>
    </main>
  );
}
