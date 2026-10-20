import { SearchWorkspace } from "@/components/SearchWorkspace.lazy";
import { BOARD_HANDOFF, useArrivalHandoff, type SearchHandoff } from "@/features/board/citation";
import { useSearch } from "@/features/search/SearchProvider";
import { folderPath } from "@/lib/workbench";
import { useSearchUrlOwnership } from "@/features/url-state/useSearchUrlOwnership";
import { useWorkspaceRouteContext } from "@/routes/workspaceRouteContext";

export function SearchRoute() {
  const ctx = useWorkspaceRouteContext();
  useSearchUrlOwnership({ enabled: Boolean(ctx?.urlSyncReady) });
  // Board "Search doc": scope Search to the card's document.
  const { setSearchScopeMode, setSearchScopeSubject } = useSearch();
  useArrivalHandoff<SearchHandoff>(BOARD_HANDOFF.search, Boolean(ctx?.urlSyncReady), ({ path, heading }) => {
    setSearchScopeMode("document");
    setSearchScopeSubject({ path, name: path.split("/").pop() ?? path, source: "", folder: folderPath(path), headingTitle: heading ?? undefined, originPage: "search" });
  });
  if (!ctx) return null; // transitioning out of the workspace shell
  return <SearchWorkspace {...ctx.searchWorkspaceProps} />;
}
