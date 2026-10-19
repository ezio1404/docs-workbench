import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";

import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { workspacePageFromPath, workspacePathForPage } from "@/lib/urlState";
import type { WorkspacePage } from "@/lib/workbench";
import { routePreloadTargetForWorkspace, runRoutePreload, type WorkspaceRoutePreloadOptions } from "@/routes/routePreload";

export function useWorkspaceRouting() {
  // Pathname only: the full location changes on every ?d= / &h= write, which
  // re-rendered the whole shell controller on each file switch.
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const router = useRouter();
  const { activePage, activatePage } = useWorkspace();
  const routePage = workspacePageFromPath(pathname);

  useEffect(() => {
    if (!routePage || routePage === activePage) return;
    activatePage(routePage);
  }, [activePage, activatePage, routePage]);

  const activateWorkspacePage = useCallback(
    (page: WorkspacePage) => {
      if (workspacePageFromPath(pathname) === page) {
        activatePage(page);
        return;
      }
      const to = workspacePathForPage(page);
      void navigate({ to });
    },
    [activatePage, pathname, navigate],
  );

  const preloadWorkspacePage = useCallback(
    (page: WorkspacePage, options?: WorkspaceRoutePreloadOptions) => {
      runRoutePreload(
        (target) => router.preloadRoute(target),
        routePreloadTargetForWorkspace(page, options),
      );
    },
    [router],
  );

  return { activateWorkspacePage, preloadWorkspacePage };
}
