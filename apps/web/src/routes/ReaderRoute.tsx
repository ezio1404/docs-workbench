import { useEffect } from "react";

import { FirstRunState } from "@/components/FirstRunState";
import { ReaderPage } from "@/components/ReaderWorkspace.lazy";
import { takePendingOpen } from "@/features/persistence/workspaceStorage";
import { useReaderUrlOwnership } from "@/features/url-state/useReaderUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function ReaderRoute() {
  const ctx = useWorkspaceRouteContext();
  // Consume a one-shot open request from a standalone route (e.g. Board's
  // "Open in Reader"). take() clears it, so re-renders are no-ops.
  const onOpenTabAtHeading = ctx?.reader.onOpenTabAtHeading;
  const readyForPendingOpen = Boolean(ctx?.urlSyncReady && onOpenTabAtHeading);
  useEffect(() => {
    if (!readyForPendingOpen || !onOpenTabAtHeading) return;
    const pending = takePendingOpen();
    if (pending) onOpenTabAtHeading(pending.path, pending.headingSlug);
  }, [readyForPendingOpen, onOpenTabAtHeading]);
  if (!ctx) return null; // transitioning out of the workspace shell
  const { reader, readerScrollRef, handleReaderScroll, readerMainCapped } = ctx;
  const urlSync = (
    <ReaderUrlSync
      activeSearchHighlight={reader.pageProps.activeSearchHighlight ?? null}
      activePath={reader.activePath}
      enabled={Boolean(ctx.urlSyncReady)}
    />
  );
  return reader.showFirstRun ? (
    <>
      {urlSync}
      <FirstRunState {...reader.firstRunProps} />
    </>
  ) : (
    <>
      {urlSync}
      <ReaderPage
        {...reader.pageProps}
        scrollRef={readerScrollRef}
        onScroll={handleReaderScroll}
        capped={readerMainCapped}
        focusMode={reader.focusMode}
        onToggleFocusMode={reader.onToggleFocusMode}
      />
    </>
  );
}

// Renders nothing: the URL sync subscribes to the active heading, and doing that
// in ReaderRoute re-rendered the whole ReaderPage on every heading change.
function ReaderUrlSync(props: Parameters<typeof useReaderUrlOwnership>[0]) {
  useReaderUrlOwnership(props);
  return null;
}
