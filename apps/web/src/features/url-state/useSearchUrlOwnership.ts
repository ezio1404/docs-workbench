import { useNavigate, useSearch as useRouterSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import { useSearch } from "@/features/search/SearchProvider";
import {
  buildSearchSearch,
  compactRouteSearchEqual,
} from "@/features/url-state/routeSearchBuilders";
import { useRouteUrlWriteGuard } from "@/features/url-state/useRouteUrlWriteGuard";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export function useSearchUrlOwnership({ enabled }: { enabled: boolean }) {
  const currentSearch = useRouterSearch({ from: "/search" }) as CompactRouteSearch;
  const navigate = useNavigate({ from: "/search" });
  const canWriteUrl = useRouteUrlWriteGuard("/search");
  const { query } = useSearch();

  const nextSearch = useMemo(() => buildSearchSearch({ query }), [query]);

  useEffect(() => {
    if (!enabled || !canWriteUrl || compactRouteSearchEqual(currentSearch, nextSearch)) return;
    void navigate({ search: nextSearch, replace: true });
  }, [canWriteUrl, currentSearch, enabled, navigate, nextSearch]);
}
