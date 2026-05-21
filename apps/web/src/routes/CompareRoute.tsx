import { ComparePage } from "@/components/CompareWorkspace.lazy";
import { useCompareUrlOwnership } from "@/features/url-state/useCompareUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function CompareRoute() {
  const { comparePageProps, urlSyncReady } = useWorkspaceRouteContext();
  useCompareUrlOwnership({
    enabled: urlSyncReady,
    selectedDocs: comparePageProps.selectedDocs,
  });
  return <ComparePage {...comparePageProps} />;
}
