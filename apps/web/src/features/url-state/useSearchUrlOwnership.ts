import { useNavigate, useSearch as useRouterSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import { useSearch } from "@/features/search/SearchProvider";
import {
  buildSearchSearch,
  compactRouteSearchEqual,
} from "@/features/url-state/routeSearchBuilders";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export function useSearchUrlOwnership({ enabled }: { enabled: boolean }) {
  const currentSearch = useRouterSearch({ from: "/search" }) as CompactRouteSearch;
  const navigate = useNavigate({ from: "/search" });
  const { query } = useSearch();

  const nextSearch = useMemo(() => buildSearchSearch({ query }), [query]);

  useEffect(() => {
    if (!enabled || compactRouteSearchEqual(currentSearch, nextSearch)) return;
    void navigate({ search: nextSearch, replace: true });
  }, [currentSearch, enabled, navigate, nextSearch]);
}
