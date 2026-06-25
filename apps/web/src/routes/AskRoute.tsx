import { AskWorkspace } from "@/components/AskWorkspace.lazy";
import { useAskUrlOwnership } from "@/features/url-state/useAskUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function AskRoute() {
  const ctx = useWorkspaceRouteContext();
  useAskUrlOwnership({ enabled: Boolean(ctx?.urlSyncReady) });
  if (!ctx) return null; // transitioning out of the workspace shell
  return <AskWorkspace />;
}
