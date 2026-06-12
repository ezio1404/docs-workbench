import { FirstRunState } from "@/components/FirstRunState";
import { ReaderPage } from "@/components/ReaderWorkspace.lazy";
import { useReaderUrlOwnership } from "@/features/url-state/useReaderUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function ReaderRoute() {
  const { reader, urlSyncReady } = useWorkspaceRouteContext();
  useReaderUrlOwnership({
    activeSearchHighlight: reader.pageProps.activeSearchHighlight,
    activePath: reader.activePath,
    enabled: urlSyncReady,
  });
  return reader.showFirstRun ? <FirstRunState {...reader.firstRunProps} /> : <ReaderPage {...reader.pageProps} />;
}
