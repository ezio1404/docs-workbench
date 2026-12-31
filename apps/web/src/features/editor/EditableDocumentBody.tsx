import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { OUTLINE_FOLLOW_MEASURE_KEY, OUTLINE_FOLLOW_TOP_OFFSET_PX } from "@/features/editor/editorConstants";
import { EditorPane } from "@/features/editor/EditorPane";
import { EditorPreview } from "@/features/editor/editorPreview";
import { useEditor } from "@/features/editor/EditorProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import type { Annotation, Bookmark, ReadResult } from "@/lib/api";
import { headingKey, type MarkdownRenderContext } from "@/lib/markdown/shared";
import { cn } from "@/lib/utils";

// Unified editing surface (ADR-010) for an editable (.md/.txt) document, shown
// in place of the read-only Reader body. Three modes:
//  - Editor  : CM6 source only.
//  - Split   : CM6 source + a live rendered preview (in-edit feedback).
//  - Preview : the real Reader surface (annotations/bookmarks/outline anchor
//              here and re-validate on save) — passed in as `preview`.
// Reading never builds an editor: in Preview the CM6 session is opened only
// once the document has been edited or shown in Editor/Split. After that the
// pane stays mounted (hidden) in Preview so unsaved edits survive a mode toggle. In Editor/Split the pane fills the reader body's scroll region
// (min-h-0 flex-1) so CM6 scrolls internally; in Preview the surface flows and
// the reader body scrolls instead. The mode switch + Save button + conflict
// dialog live in the Reader header (EditableDocumentToolbar); this body reads
// mode from context and routes CM6 Ctrl/Cmd+S through context requestSave so it
// hits the same registered save handler.

export function EditableDocumentBody({
  document,
  preview,
  markdownContext,
  splitHighlights,
}: {
  document: ReadResult;
  preview: ReactNode;
  markdownContext?: MarkdownRenderContext;
  // Saved annotations/bookmarks for the read-only Split preview highlights
  // (opt-in via Settings). Selecting one routes through the same side-panel
  // handlers the Reader uses.
  splitHighlights: {
    annotations: Annotation[];
    bookmarks: Bookmark[];
    activeAnnotationId: string | null;
    activeBookmarkId: string | null;
    onAnnotationSelect: (id: string) => void;
    onBookmarkSelect: (id: string) => void;
  };
}) {
  const path = document.path;
  const {
    getMode,
    openEditorTab,
    getSession,
    registerView,
    requestSave,
    markTabDirty,
    recordCursorLine,
    lineNumbersEnabled,
    splitPreviewHighlightsEnabled,
    tabs,
  } = useEditor();
  const { pinReaderTab, setActiveHeadingKey } = useReader();

  const mode = getMode(path);
  const [previewContent, setPreviewContent] = useState("");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const previewRef = useRef<HTMLDivElement | null>(null);

  // Open (and activate) the editor tab for the active document. No seed: the
  // fetch path carries the precision-safe mtime token (ReadResult.mtime_ns is a
  // rounded number, unsafe as the save concurrency token). Skipped in Preview
  // until the document already has a session, so reading costs no extra fetch
  // and no CodeMirror work.
  useEffect(() => {
    if (mode === "preview" && !getSession(path)) return;
    openEditorTab(path);
  }, [getSession, mode, openEditorTab, path]);

  // Seed the live split preview when entering Split or switching documents;
  // keystrokes stream in through handleDocChanged below.
  useEffect(() => {
    if (mode !== "split") return;
    const session = getSession(path);
    const liveState = session?.view?.state ?? session?.state;
    setPreviewContent(liveState ? liveState.doc.toString() : session?.initialContent ?? document.content);
  }, [document.content, getSession, mode, path]);

  const handleEdited = useCallback(
    (editedPath: string) => {
      markTabDirty(editedPath);
      // Editing a provisional preview tab promotes it to permanent (VS Code
      // behavior); harmless no-op when it is already a permanent tab.
      pinReaderTab(editedPath);
    },
    [markTabDirty, pinReaderTab],
  );

  const handleDocChanged = useCallback(
    (changedPath: string, content: string, cursorLine: number) => {
      recordCursorLine(changedPath, cursorLine);
      if (modeRef.current === "split" && changedPath === path) setPreviewContent(content);
    },
    [path, recordCursorLine],
  );

  // Proportional scroll-sync between the CM6 source and the rendered preview in
  // Split mode. Markdown lines don't map 1:1 to rendered blocks, so we sync by
  // scroll fraction; a one-frame guard breaks the source<->target feedback loop.
  // Re-runs when content reflows the preview height (previewContent) and waits
  // for the CM6 view to mount via rAF.
  useEffect(() => {
    if (mode !== "split") return undefined;
    const preview = previewRef.current;
    let editorScroller: HTMLElement | null = null;
    let frame = 0;
    let syncing = false;

    const sync = (source: HTMLElement, target: HTMLElement) => {
      if (syncing) return;
      syncing = true;
      const range = source.scrollHeight - source.clientHeight;
      const fraction = range > 0 ? source.scrollTop / range : 0;
      target.scrollTop = fraction * (target.scrollHeight - target.clientHeight);
      requestAnimationFrame(() => {
        syncing = false;
      });
    };
    const onEditorScroll = () => editorScroller && preview && sync(editorScroller, preview);
    const onPreviewScroll = () => editorScroller && preview && sync(preview, editorScroller);

    const attach = () => {
      editorScroller = getSession(path)?.view?.scrollDOM ?? null;
      if (!editorScroller || !preview) {
        frame = requestAnimationFrame(attach);
        return;
      }
      editorScroller.addEventListener("scroll", onEditorScroll, { passive: true });
      preview.addEventListener("scroll", onPreviewScroll, { passive: true });
    };
    attach();

    return () => {
      cancelAnimationFrame(frame);
      editorScroller?.removeEventListener("scroll", onEditorScroll);
      preview?.removeEventListener("scroll", onPreviewScroll);
    };
  }, [getSession, mode, path, previewContent]);

  // Outline "follow" in Editor + Split. The reader DOM scroll-spy
  // (useReaderScroll) tracks the active heading only in Preview, where the
  // rendered surface is the scroller; in Editor/Split the CM6 view scrolls
  // instead, so mirror that scroll-spy here. Map the line at the top of the CM6
  // viewport to the nearest preceding heading and publish it as the active
  // heading, so the Outline panel highlights the current section in all three
  // modes. Re-attaches when the CM6 view mounts (rAF) and re-syncs on every
  // scroll frame; Preview falls through to the reader DOM spy and is skipped.
  const headings = document.headings;
  useEffect(() => {
    if (mode !== "source" && mode !== "split") return undefined;
    if (headings.length === 0) return undefined;
    let scroller: HTMLElement | null = null;
    let attachFrame = 0;
    let updateFrame = 0;

    const publishTopLine = (topLine: number) => {
      let activeKey = headingKey(headings[0]);
      for (const heading of headings) {
        if (heading.line <= topLine) activeKey = headingKey(heading);
        else break;
      }
      setActiveHeadingKey((previous) => (previous === activeKey ? previous : activeKey));
    };
    const update = () => {
      updateFrame = 0;
      const view = getSession(path)?.view;
      if (!view) return;
      // Read inside CM6's own measure pass. Measuring here directly forced a
      // synchronous layout on every document switch.
      view.requestMeasure({
        key: OUTLINE_FOLLOW_MEASURE_KEY,
        read: (measured) => {
          // A few px below the top edge so a heading scrolled flush to the top
          // still reads as the active section (mirrors the reader spy's top
          // threshold).
          const top = measured.scrollDOM.getBoundingClientRect().top + OUTLINE_FOLLOW_TOP_OFFSET_PX;
          const block = measured.lineBlockAtHeight(top - measured.documentTop);
          return measured.state.doc.lineAt(block.from).number;
        },
        write: publishTopLine,
      });
    };
    const onScroll = () => {
      if (updateFrame) return;
      updateFrame = window.requestAnimationFrame(update);
    };

    const attach = () => {
      scroller = getSession(path)?.view?.scrollDOM ?? null;
      if (!scroller) {
        attachFrame = window.requestAnimationFrame(attach);
        return;
      }
      scroller.addEventListener("scroll", onScroll, { passive: true });
      update();
    };
    attach();

    return () => {
      window.cancelAnimationFrame(attachFrame);
      if (updateFrame) window.cancelAnimationFrame(updateFrame);
      scroller?.removeEventListener("scroll", onScroll);
    };
  }, [getSession, headings, mode, path, setActiveHeadingKey]);

  const tab = tabs.find((item) => item.path === path);
  const session = getSession(path);
  // Keep the pane (and its single CM6 view) mounted while the next document's
  // content loads, so the view is reused instead of rebuilt.
  const showEditorPane = mode !== "preview" || Boolean(session);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {tab?.status === "error" && (
        <div className="shrink-0 rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">{tab.error}</div>
      )}

      {/* Editor + Split panes. Hidden (not unmounted) in Preview so the CM6 view
          and unsaved edits survive a mode toggle. The reader body already breaks
          out of the `<main>` px-4, so these panes just fill it — borderless for a
          Notion-like edge-to-edge surface. */}
      <div
        className={cn(
          "min-h-0 overflow-hidden bg-background",
          mode === "preview" ? "hidden" : "flex min-h-0 flex-1",
        )}
      >
        <div className={cn("flex min-h-0 min-w-0 flex-col", mode === "split" ? "flex-1" : "w-full")}>
          {showEditorPane && (
            <EditorPane
              active={mode !== "preview"}
              session={session}
              lineNumbers={lineNumbersEnabled}
              path={path}
              onDocChanged={handleDocChanged}
              onEdited={handleEdited}
              onSaveKey={requestSave}
              onViewChange={registerView}
            />
          )}
          {!session && mode !== "preview" && (
            <div className="flex min-h-32 flex-1 items-center justify-center rounded-lg border bg-muted/35 text-sm text-muted-foreground">
              Loading editor…
            </div>
          )}
        </div>
        {mode === "split" && (
          <EditorPreview
            ref={previewRef}
            content={previewContent}
            context={markdownContext}
            obsidian={document.renderer === "obsidian"}
            highlights={{ enabled: splitPreviewHighlightsEnabled, ...splitHighlights }}
          />
        )}
      </div>

      {/* Scroll-past-end allowance: matches the Split preview's pb-[50vh] (and the
          Editor pane's 50vh .cm-content padding) so all three modes scroll the
          last lines up to a comfortable reading position instead of bottoming out
          flush against the footer. Scoped to Preview (and only for editable docs)
          so read-only surfaces are unaffected. */}
      {mode === "preview" && <div className="flex min-h-0 flex-1 flex-col pb-[50vh]">{preview}</div>}
    </div>
  );
}
