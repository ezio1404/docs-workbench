import { useNavigate, useSearch as useRouterSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import {
  buildCompareSearch,
  compactRouteSearchEqual,
} from "@/features/url-state/routeSearchBuilders";
import { useRouteUrlWriteGuard } from "@/features/url-state/useRouteUrlWriteGuard";
import type { DocumentSummary } from "@/lib/api";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export function useCompareUrlOwnership({
  enabled,
  selectedDocs,
}: {
  enabled: boolean;
  selectedDocs: DocumentSummary[];
}) {
  const currentSearch = useRouterSearch({ from: "/compare" }) as CompactRouteSearch;
  const navigate = useNavigate({ from: "/compare" });
  const canWriteUrl = useRouteUrlWriteGuard("/compare");
  const { baseCompareSource, compareLimit, compareMode, syncScroll } = useCompare();
  const { activeDocument } = useReader();

  const nextSearch = useMemo(
    () =>
      buildCompareSearch({
        baseSource: baseCompareSource,
        compareFiles: selectedDocs.map((document) => document.path),
        compareLimit,
        compareMode,
        doc: activeDocument?.path,
        syncScroll,
      }),
    [activeDocument?.path, baseCompareSource, compareLimit, compareMode, selectedDocs, syncScroll],
  );

  useEffect(() => {
    if (!enabled || !canWriteUrl || compactRouteSearchEqual(currentSearch, nextSearch)) return;
    void navigate({ search: nextSearch, replace: true });
  }, [canWriteUrl, currentSearch, enabled, navigate, nextSearch]);
}
