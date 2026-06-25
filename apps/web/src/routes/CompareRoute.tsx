import { ComparePage } from "@/components/CompareWorkspace.lazy";
import { useCompareUrlOwnership } from "@/features/url-state/useCompareUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function CompareRoute() {
  const ctx = useWorkspaceRouteContext();
  useCompareUrlOwnership({
    enabled: Boolean(ctx?.urlSyncReady),
    selectedDocs: ctx?.comparePageProps.selectedDocs ?? [],
  });
  if (!ctx) return null; // transitioning out of the workspace shell
  return <ComparePage {...ctx.comparePageProps} />;
}
