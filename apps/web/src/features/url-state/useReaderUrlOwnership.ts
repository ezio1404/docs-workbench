import { useNavigate, useSearch as useRouterSearch } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";

import type { ReaderSearchHighlight } from "@/components/ReaderWorkspace";
import { useMarks } from "@/features/marks/MarksProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { compactSearchMatchKind } from "@/features/search/searchHelpers";
import {
  buildReaderSearch,
  compactRouteSearchEqual,
} from "@/features/url-state/routeSearchBuilders";
import { useRouteUrlWriteGuard } from "@/features/url-state/useRouteUrlWriteGuard";
import { headingKey } from "@/lib/markdown/shared";
import type { CompactRouteSearch } from "@/routes/searchValidators";

export function useReaderUrlOwnership({
  activeSearchHighlight,
  activePath,
  enabled,
}: {
  activeSearchHighlight: ReaderSearchHighlight | null;
  activePath?: string;
  enabled: boolean;
}) {
  const currentSearch = useRouterSearch({ from: "/reader" }) as CompactRouteSearch;
  const navigate = useNavigate({ from: "/reader" });
  const canWriteUrl = useRouteUrlWriteGuard("/reader");
  const { activeAnnotationId, activeBookmarkId } = useMarks();
  const { activeDocument, activeHeadingKey, readerRightPanelTab } = useReader();

  const nextSearch = useMemo(() => {
    const urlPath = activePath || activeDocument?.path;
    const loadedPathMatchesUrl = Boolean(urlPath && activeDocument?.path === urlPath);
    const activeHeading = loadedPathMatchesUrl
      ? activeDocument?.headings.find((heading) => headingKey(heading) === activeHeadingKey)
      : undefined;
    const activeHighlight = loadedPathMatchesUrl ? activeSearchHighlight : null;
    return buildReaderSearch({
      annotation: loadedPathMatchesUrl ? activeAnnotationId : null,
      bookmark: loadedPathMatchesUrl ? activeBookmarkId : null,
      doc: urlPath,
      heading: activeHeading?.slug,
      panel: readerRightPanelTab,
      query: activeHighlight?.query,
      searchHit: activeHighlight
        ? {
            line: activeHighlight.line,
            matchKind: compactSearchMatchKind(activeHighlight.matchKind),
            highlightIndex: activeHighlight.highlightIndex,
          }
        : null,
    });
  }, [
    activeAnnotationId,
    activeBookmarkId,
    activeDocument,
    activeHeadingKey,
    activePath,
    activeSearchHighlight,
    readerRightPanelTab,
  ]);

  useEffect(() => {
    if (!enabled || !canWriteUrl || compactRouteSearchEqual(currentSearch, nextSearch)) return;
    void navigate({ search: nextSearch, replace: true });
  }, [canWriteUrl, currentSearch, enabled, navigate, nextSearch]);
}
