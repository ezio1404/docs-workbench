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
  const onOpenTab = ctx?.reader.onOpenTab;
  const readyForPendingOpen = Boolean(ctx?.urlSyncReady && onOpenTab);
  useEffect(() => {
    if (!readyForPendingOpen || !onOpenTab) return;
    const pending = takePendingOpen();
    if (pending) onOpenTab(pending);
  }, [readyForPendingOpen, onOpenTab]);
  useReaderUrlOwnership({
    activeSearchHighlight: ctx?.reader.pageProps.activeSearchHighlight ?? null,
    activePath: ctx?.reader.activePath,
    enabled: Boolean(ctx?.urlSyncReady),
  });
  if (!ctx) return null; // transitioning out of the workspace shell
  const { reader, readerScrollRef, handleReaderScroll, readerMainCapped } = ctx;
  return reader.showFirstRun ? (
    <FirstRunState {...reader.firstRunProps} />
  ) : (
    <ReaderPage
      {...reader.pageProps}
      scrollRef={readerScrollRef}
      onScroll={handleReaderScroll}
      capped={readerMainCapped}
      focusMode={reader.focusMode}
      onToggleFocusMode={reader.onToggleFocusMode}
    />
  );
}
