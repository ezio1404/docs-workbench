import { useNavigate, useSearch as useRouterSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import { useReader } from "@/features/reader/ReaderProvider";
import { buildAskSearch, compactRouteSearchEqual } from "@/features/url-state/routeSearchBuilders";
import { useRouteUrlWriteGuard } from "@/features/url-state/useRouteUrlWriteGuard";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export function useAskUrlOwnership({ enabled }: { enabled: boolean }) {
  const currentSearch = useRouterSearch({ from: "/ask" }) as CompactRouteSearch;
  const navigate = useNavigate({ from: "/ask" });
  const canWriteUrl = useRouteUrlWriteGuard("/ask");
  const { activeDocument } = useReader();
  const { aiContextMode } = useWorkspace();

  const nextSearch = useMemo(
    () => buildAskSearch({ aiContextMode, doc: activeDocument?.path }),
    [activeDocument?.path, aiContextMode],
  );

  useEffect(() => {
    if (!enabled || !canWriteUrl || compactRouteSearchEqual(currentSearch, nextSearch)) return;
    void navigate({ search: nextSearch, replace: true });
  }, [canWriteUrl, currentSearch, enabled, navigate, nextSearch]);
}
