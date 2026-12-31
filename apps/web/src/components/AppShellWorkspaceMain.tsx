import { Outlet } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { LineageNotice } from "@/components/LineageNotice";
import { ReaderTabs } from "@/components/ReaderTabs";
import { WorkspaceRouteContextProvider, type WorkspaceRouteContextValue } from "@/routes/workspaceRouteContext";
import { cn } from "@/lib/utils";

const BoardRoute = lazy(() => import("@/routes/BoardRoute").then((module) => ({ default: module.BoardRoute })));

export type AppShellWorkspaceMainProps = WorkspaceRouteContextValue;

export function AppShellWorkspaceMain({
  activePage,
  comparePageProps,
  handleReaderScroll,
  lastHandoff,
  reader,
  readerLayoutFocused,
  readerMainCapped,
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
    readerMainCapped,
    readerScrollRef,
    searchWorkspaceProps,
    urlSyncReady,
  };

  // Reader owns its own scroll region now: the column is a fixed-header /
  // scrolling-body / fixed-footer flex stack (see ReaderPage), so `<main>` must
  // NOT scroll for the reader and the scroll ref/handler move onto the reader
  // body. Compare/Search/Ask keep `<main>` itself as their scroller.
  const isReader = activePage === "reader";
  const isBoard = activePage === "board";
  // Board keep-alive: mounted on first visit, then only hidden (not unmounted)
  // so the canvas, camera and undo history survive tab switches. Not <Activity>:
  // hiding through it runs effect cleanups, and tldraw disposes its editor there.
  const [boardMounted, setBoardMounted] = useState(isBoard);
  if (isBoard && !boardMounted) setBoardMounted(true);
  return (
    <main
      ref={isReader ? undefined : readerScrollRef}
      className={cn(
        "min-h-0 overflow-x-hidden max-lg:flex-1",
        // `reader-main-scroll` carries scrollbar styling + `scrollbar-gutter: stable`.
        // In reader mode `<main>` does not scroll (the inner body does), so applying
        // it here would reserve a phantom gutter on the right and leave a gap; only
        // attach it to the pages where `<main>` itself is the scroller.
        isReader
          ? "flex flex-col overflow-hidden px-4 pt-0"
          : isBoard
            ? "flex flex-col overflow-hidden"
            : cn("reader-main-scroll p-4", activePage === "ask" ? "overflow-hidden" : "overflow-y-auto"),
      )}
    >
      {activePage === "reader" && (
        <ReaderTabs
          activePath={reader.activePath}
          focusMode={reader.focusMode}
          previewPath={reader.previewPath}
          tabs={reader.tabs}
          tabsRef={reader.tabsRef}
          onClose={reader.onCloseTab}
          onCloseAll={reader.onCloseAll}
          onCloseToRight={reader.onCloseTabsToRight}
          onCloseToLeft={reader.onCloseTabsToLeft}
          onCloseOthers={reader.onCloseOtherTabs}
          onOpen={reader.onOpenTab}
          onPin={reader.onPinTab}
          onPrefetch={reader.onPrefetchTab}
        />
      )}
      {!isReader && !isBoard && <LineageNotice lineage={lastHandoff?.toPage === activePage ? lastHandoff : null} />}
      <WorkspaceRouteContextProvider value={routeContext}>
        <Outlet />
      </WorkspaceRouteContextProvider>
      {boardMounted ? (
        <div className={cn("min-h-0 flex-1", !isBoard && "hidden")}>
          <Suspense fallback={null}>
            <BoardRoute active={isBoard} />
          </Suspense>
        </div>
      ) : null}
    </main>
  );
}
