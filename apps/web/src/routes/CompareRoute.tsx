import { ComparePage } from "@/components/CompareWorkspace.lazy";
import { BOARD_HANDOFF, useArrivalHandoff, type CompareHandoff } from "@/features/board/citation";
import { useCompareUrlOwnership } from "@/features/url-state/useCompareUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function CompareRoute() {
  const ctx = useWorkspaceRouteContext();
  useCompareUrlOwnership({
    enabled: Boolean(ctx?.urlSyncReady),
    selectedDocs: ctx?.comparePageProps.selectedDocs ?? [],
  });
  // Board "Compare (n)": the selected cards' documents become the basket.
  useArrivalHandoff<CompareHandoff>(BOARD_HANDOFF.compare, Boolean(ctx?.urlSyncReady), ({ paths }) =>
    ctx?.comparePageProps.onSetComparePaths(paths),
  );
  if (!ctx) return null; // transitioning out of the workspace shell
  return <ComparePage {...ctx.comparePageProps} />;
}
