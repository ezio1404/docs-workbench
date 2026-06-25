import { SearchWorkspace } from "@/components/SearchWorkspace.lazy";
import { useSearchUrlOwnership } from "@/features/url-state/useSearchUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function SearchRoute() {
  const ctx = useWorkspaceRouteContext();
  useSearchUrlOwnership({ enabled: Boolean(ctx?.urlSyncReady) });
  if (!ctx) return null; // transitioning out of the workspace shell
  return <SearchWorkspace {...ctx.searchWorkspaceProps} />;
}
