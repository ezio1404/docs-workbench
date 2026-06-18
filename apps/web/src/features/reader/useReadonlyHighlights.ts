import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

import { applyReaderHighlights } from "@/components/reader/readerMarks";
import { useReaderHighlightObserver } from "@/features/reader/useReaderHighlightObserver";
import type { Annotation, Bookmark } from "@/lib/api";

type ReadonlyHighlightArgs = {
  annotations: Annotation[];
  bookmarks: Bookmark[];
  activeAnnotationId: string | null;
  activeBookmarkId: string | null;
  enabled: boolean;
  // Bump whenever the rendered HTML is re-committed (e.g. the markdown string)
  // so the painter re-applies marks the React commit just wiped.
  renderKey: string;
};

// Read-only highlight painting for surfaces that show saved annotations/bookmarks
// without the Reader's selection/create affordances — the Split preview. It
// reuses the Reader's offset-or-text-anchored painter (so stale anchors fall back
// to text matching) and the same MutationObserver resilience the Reader uses to
// survive scroll/edit HTML re-commits. When disabled it clears any existing marks.
export function useReadonlyHighlights(rootRef: RefObject<HTMLElement | null>, args: ReadonlyHighlightArgs) {
  const { annotations, bookmarks, activeAnnotationId, activeBookmarkId, enabled, renderKey } = args;
  const paintedIdsRef = useRef<Set<string>>(new Set());

  const repaint = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    paintedIdsRef.current = applyReaderHighlights(
      root,
      enabled ? annotations : [],
      enabled ? bookmarks : [],
      enabled ? activeAnnotationId : null,
      enabled ? activeBookmarkId : null,
    );
  }, [activeAnnotationId, activeBookmarkId, annotations, bookmarks, enabled, rootRef]);

  useLayoutEffect(() => {
    repaint();
  }, [renderKey, repaint]);

  useReaderHighlightObserver(rootRef, enabled, paintedIdsRef, repaint);
}
