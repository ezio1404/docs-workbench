import { forwardRef, useCallback, useMemo, useRef, type MouseEvent as ReactMouseEvent } from "react";

import { useDiagramRendering } from "@/features/reader/useDiagramRendering";
import { useReadonlyHighlights } from "@/features/reader/useReadonlyHighlights";
import { useTheme } from "@/features/theme/ThemeProvider";
import type { Annotation, Bookmark } from "@/lib/api";
import { renderMarkdownWithMetadata } from "@/lib/markdown";
import { hasMermaidFence, type MarkdownRenderContext } from "@/lib/markdown/shared";

// Frontmatter stays visible in the source pane but is stripped from the rendered
// preview, matching what the Reader shows.
export function stripFrontmatter(content: string) {
  // Files saved by Windows tools (e.g. snapshots on the OneDrive vault) carry a
  // leading UTF-8 BOM (U+FEFF). It defeats `startsWith("---")` and the `^---`
  // anchor, so the frontmatter leaks into the rendered Split preview as text.
  if (content.charCodeAt(0) === 0xfeff) content = content.slice(1);
  if (!content.startsWith("---")) return content;
  const match = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\r?\n?/.exec(content);
  return match ? content.slice(match[0].length) : content;
}

type EditorPreviewProps = {
  content: string;
  context?: MarkdownRenderContext;
  obsidian?: boolean;
  // Read-only highlights (opt-in via Settings). The Split preview renders the
  // live, unsaved buffer, so these anchor by text and may drift mid-edit; a click
  // selects the mark in the side panel (no create/edit affordances here).
  highlights?: {
    enabled: boolean;
    annotations: Annotation[];
    bookmarks: Bookmark[];
    activeAnnotationId: string | null;
    activeBookmarkId: string | null;
    onAnnotationSelect: (id: string) => void;
    onBookmarkSelect: (id: string) => void;
  };
};

// Live rendered preview of a CM6 buffer (Split's right pane), reusing the
// Reader's markdown pipeline + diagram rendering — so images resolve against the
// vault (via `context`) and Mermaid fences render exactly as in Preview mode.
// The CM6 source pane stays text-only; visualizations live here and in Preview.
// Ref-forwarded so the split surface can drive proportional scroll-sync against
// the CM6 scroller. pb-[50vh] gives the same VSCode-style scroll-past-end space
// as the editor pane (whose .cm-content also carries 50vh) so the two panes stay
// aligned at the bottom, uniform with Preview mode.
export const EditorPreview = forwardRef<HTMLDivElement, EditorPreviewProps>(
  function EditorPreview({ content, context, obsidian = false, highlights }, ref) {
    const body = useMemo(() => stripFrontmatter(content), [content]);
    const hasMermaid = useMemo(() => hasMermaidFence(body), [body]);
    const bionicReading = useTheme().chrome.bionicReading;
    const html = useMemo(
      // mermaid: render diagrams on load (not click-to-render) so the layout is
      // already at full height and toggling never shifts content — matches zennotes.
      () => renderMarkdownWithMetadata(body, obsidian, [], context, { diagramControls: hasMermaid, mermaid: hasMermaid, bionicReading }).html,
      [body, context, hasMermaid, obsidian, bionicReading],
    );
    // React 19 re-assigns innerHTML whenever the dangerouslySetInnerHTML object
    // identity changes (it does not compare __html), so memoize the wrapper to
    // keep it stable across scroll re-renders and avoid wiping the rendered
    // subtree (which destroys diagram SVGs and fights the scroll).
    const htmlProps = useMemo(() => ({ __html: html }), [html]);

    // The forwarded ref drives scroll-sync; an internal ref feeds the diagram
    // renderer and the read-only highlight painter, so all share the same node.
    const innerRef = useRef<HTMLDivElement | null>(null);
    const setRef = useCallback(
      (node: HTMLDivElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );
    const handleDiagramClick = useDiagramRendering(innerRef, hasMermaid, body);

    useReadonlyHighlights(innerRef, {
      annotations: highlights?.annotations ?? [],
      bookmarks: highlights?.bookmarks ?? [],
      activeAnnotationId: highlights?.activeAnnotationId ?? null,
      activeBookmarkId: highlights?.activeBookmarkId ?? null,
      enabled: Boolean(highlights?.enabled),
      renderKey: html,
    });

    const handleClick = useCallback(
      (event: ReactMouseEvent<HTMLDivElement>) => {
        if (highlights?.enabled) {
          const target = event.target instanceof HTMLElement ? event.target : null;
          const mark = target?.closest<HTMLElement>("[data-annotation-id], [data-bookmark-id]");
          if (mark && event.currentTarget.contains(mark)) {
            const annotationId = mark.dataset.annotationId;
            const bookmarkId = mark.dataset.bookmarkId;
            if (annotationId) {
              event.preventDefault();
              highlights.onAnnotationSelect(annotationId);
              return;
            }
            if (bookmarkId) {
              event.preventDefault();
              highlights.onBookmarkSelect(bookmarkId);
              return;
            }
          }
        }
        handleDiagramClick(event);
      },
      [handleDiagramClick, highlights],
    );

    return (
      <div
        ref={setRef}
        className="markdown-body reader-main-scroll min-h-0 flex-1 overflow-y-auto border-l bg-background p-6 pb-[30vh]"
        onClick={handleClick}
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={htmlProps}
      />
    );
  },
);
