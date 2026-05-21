import { SearchWorkspace } from "@/components/SearchWorkspace.lazy";
import { useSearchUrlOwnership } from "@/features/url-state/useSearchUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function SearchRoute() {
  const { searchWorkspaceProps, urlSyncReady } = useWorkspaceRouteContext();
  useSearchUrlOwnership({ enabled: urlSyncReady });
  return <SearchWorkspace {...searchWorkspaceProps} />;
}
