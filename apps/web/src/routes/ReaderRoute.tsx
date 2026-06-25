import { FirstRunState } from "@/components/FirstRunState";
import { ReaderPage } from "@/components/ReaderWorkspace.lazy";
import { useReaderUrlOwnership } from "@/features/url-state/useReaderUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function ReaderRoute() {
  const ctx = useWorkspaceRouteContext();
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
