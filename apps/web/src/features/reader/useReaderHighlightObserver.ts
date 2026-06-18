import { useEffect, type RefObject } from "react";

import { hasPaintedHighlightIds } from "@/components/reader/readerMarks";

// The reader re-commits its rendered markdown HTML on scroll (active-heading
// tracking re-renders the surface), which wipes the imperatively painted
// highlight <mark>s — the same re-commit the diagram layer guards against
// (useDiagramRendering). The React repaint effect keys off `renderedMarkdown`,
// which is cache-stable across that re-commit, so it does not re-fire and the
// highlights stay gone. This MutationObserver re-applies them the instant the
// subtree is rebuilt, regardless of why the re-commit happened.
//
// It reacts only when an expected highlight has gone missing, so the
// (synchronous) mark insertions of a repaint never re-trigger it. `repaint` and
// the painted-id ref are stable across scroll re-renders (they only change when
// the document or its highlights change), so the observer attaches once per
// document and survives every re-commit on the stable content node — re-attaching
// per re-commit could miss the very mutation it needs to catch.
export function useReaderHighlightObserver(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  paintedIdsRef: RefObject<Set<string>>,
  repaint: () => void,
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled || typeof MutationObserver === "undefined") return undefined;
    let frame: number | null = null;
    const observer = new MutationObserver(() => {
      if (frame !== null) return;
      if (hasPaintedHighlightIds(root, paintedIdsRef.current)) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        repaint();
      });
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [enabled, paintedIdsRef, repaint, rootRef]);
}
