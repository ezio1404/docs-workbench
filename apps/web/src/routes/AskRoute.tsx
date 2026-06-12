import { AskWorkspace } from "@/components/AskWorkspace.lazy";
import { useAskUrlOwnership } from "@/features/url-state/useAskUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function AskRoute() {
  const { urlSyncReady } = useWorkspaceRouteContext();
  useAskUrlOwnership({ enabled: urlSyncReady });
  return <AskWorkspace />;
}
