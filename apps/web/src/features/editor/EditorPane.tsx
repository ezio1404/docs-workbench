import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";

import { DOC_CHANGE_DEBOUNCE_MS, SCROLL_RESTORE_MEASURE_KEY } from "@/features/editor/editorConstants";
import {
  applyEditorAppearance,
  BaselineReplace,
  buildEditorExtensions,
  createEditorCompartments,
  type EditorAppearance,
  withEditorAppearance,
} from "@/features/editor/editorExtensions";
import type { EditorSession } from "@/features/editor/EditorProvider";
import { useTheme } from "@/features/theme/ThemeProvider";

// CM6 host. One EditorView lives for the whole lifetime of the pane; switching
// documents swaps the view's EditorState (`view.setState`) instead of destroying
// and rebuilding the view. Each document's state (text, undo history, selection,
// folds) and top visible line are parked on its EditorSession while another
// document is shown, so they survive a switch and come back for free.
// Document changes flow OUT through the (debounced) update listener and IN only
// via view.dispatch / setState — parent re-renders never touch the editor DOM.

export type EditorPaneProps = {
  path: string;
  // Undefined while the document's content is still loading. The pane then
  // keeps its view (hidden by the parent) so the next document reuses it.
  session: EditorSession | undefined;
  // Editor or Split mode (as opposed to Preview).
  active: boolean;
  // Show the CM6 line-number gutter (Settings → Editor). Toggled live via a
  // compartment, so it never recreates the view.
  lineNumbers: boolean;
  onViewChange: (path: string, view: EditorView | null) => void;
  // Fires on every edit, at once: a click right after typing must find the
  // document already marked unsaved and its tab pinned.
  onEdited: (path: string) => void;
  // Debounced: fires with the latest doc text after edits settle.
  onDocChanged: (path: string, content: string, cursorLine: number) => void;
  onSaveKey: () => void;
};

type ShownDocument = {
  path: string;
  session: EditorSession;
};

export const EditorPane = memo(function EditorPane({
  path,
  session,
  active,
  lineNumbers,
  onViewChange,
  onEdited,
  onDocChanged,
  onSaveKey,
}: EditorPaneProps) {
  const { dark } = useTheme();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const shownRef = useRef<ShownDocument | null>(null);
  const debounceRef = useRef<number | null>(null);
  // First visible document position of the shown document, tracked from scroll
  // events so parking a document never has to measure the DOM.
  const topPosRef = useRef(0);
  const scrollTopRef = useRef(0);
  const scrollFrameRef = useRef<number | null>(null);
  const compartmentsRef = useRef(createEditorCompartments());
  // Read by handlers and by state creation, which must not re-run on a theme
  // or settings change (that would drop the view and unsaved edits).
  const appearanceRef = useRef<EditorAppearance>({ dark, lineNumbers });
  appearanceRef.current = { dark, lineNumbers };
  const callbacksRef = useRef({ onDocChanged, onEdited, onSaveKey, onViewChange });
  callbacksRef.current = { onDocChanged, onEdited, onSaveKey, onViewChange };

  // Report the shown document's text now, cancelling the pending debounce.
  // Called before a swap so a late timer can never attribute one document's
  // edits to the next one.
  const flushDocChangeRef = useRef(() => {
    if (debounceRef.current === null) return;
    window.clearTimeout(debounceRef.current);
    debounceRef.current = null;
    const view = viewRef.current;
    const shown = shownRef.current;
    if (!view || !shown) return;
    const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
    callbacksRef.current.onDocChanged(shown.path, view.state.doc.toString(), cursorLine);
  });

  const extensions = useMemo(() => {
    const handleUpdate = (update: ViewUpdate) => {
      if (!update.docChanged) return;
      // A baseline swap (reload-theirs) matches disk; don't flag it dirty.
      if (update.transactions.some((tr) => tr.annotation(BaselineReplace))) return;
      if (shownRef.current) callbacksRef.current.onEdited(shownRef.current.path);
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => flushDocChangeRef.current(), DOC_CHANGE_DEBOUNCE_MS);
    };
    return buildEditorExtensions({
      compartments: compartmentsRef.current,
      appearance: appearanceRef.current,
      onSaveKey: () => callbacksRef.current.onSaveKey(),
      onUpdate: handleUpdate,
    });
  }, []);

  // Park the shown document on its session and detach it from the view.
  const parkShownDocumentRef = useRef(() => {
    const view = viewRef.current;
    const shown = shownRef.current;
    if (!view || !shown) return;
    flushDocChangeRef.current();
    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
    shown.session.state = view.state;
    shown.session.topPos = topPosRef.current;
    callbacksRef.current.onViewChange(shown.path, null);
    shownRef.current = null;
  });

  // Show `session` in the pane's view: restore its parked state, or build one
  // from the loaded content on first visit. Layout effect so the new document
  // is in the DOM for the same paint as the rest of the switch.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || !session) return;
    const shown = shownRef.current;
    if (shown && shown.path === path && shown.session === session) return;
    parkShownDocumentRef.current();

    const restored = session.state;
    const cursorLine = session.initialCursorLine;
    let state = restored ? withEditorAppearance(restored, compartmentsRef.current, appearanceRef.current) : null;
    let anchor: number | null = null;
    if (!state) {
      state = EditorState.create({ doc: session.initialContent, extensions });
      if (cursorLine && cursorLine <= state.doc.lines) {
        anchor = state.doc.line(cursorLine).from;
        state = state.update({ selection: { anchor } }).state;
      }
    }

    let view = viewRef.current;
    if (view) {
      view.setState(state);
    } else {
      view = new EditorView({ state, parent: host });
      viewRef.current = view;
      const created = view;
      const trackTopPos = () => {
        scrollFrameRef.current = null;
        scrollTopRef.current = created.scrollDOM.scrollTop;
        topPosRef.current = created.lineBlockAtHeight(scrollTopRef.current).from;
      };
      created.scrollDOM.addEventListener(
        "scroll",
        () => {
          if (scrollFrameRef.current === null) scrollFrameRef.current = window.requestAnimationFrame(trackTopPos);
        },
        { passive: true },
      );
    }
    // The scroller is shared by every document, so each one is put back where
    // it was parked (or at its remembered cursor line, or the top). The offset
    // is read and written inside CM6's own measure pass: a view.dispatch or a
    // direct scroll here would force a synchronous layout of the new document.
    // Nothing is scheduled for the common case, top of document to top.
    const topPos = Math.min(restored ? session.topPos ?? 0 : anchor ?? 0, state.doc.length);
    if (topPos !== 0 || scrollTopRef.current !== 0) {
      view.requestMeasure({
        key: SCROLL_RESTORE_MEASURE_KEY,
        read: (measured) => (topPos === 0 ? 0 : measured.lineBlockAt(topPos).top),
        write: (top, measured) => {
          measured.scrollDOM.scrollTop = top;
          scrollTopRef.current = top;
        },
      });
    }
    topPosRef.current = topPos;
    session.state = null;
    session.topPos = null;
    shownRef.current = { path, session };
    callbacksRef.current.onViewChange(path, view);
  }, [extensions, path, session]);

  // Destroy the view with the pane, parking the shown document first so its
  // unsaved edits survive the pane unmounting (e.g. leaving the reader).
  useLayoutEffect(
    () => () => {
      parkShownDocumentRef.current();
      if (scrollFrameRef.current !== null) window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
      viewRef.current?.destroy();
      viewRef.current = null;
    },
    [],
  );

  // Swap only the CM6 dark flag / line-number gutter in place when they change;
  // the CSS-var colors handle theme family and variant without any dispatch.
  const appliedAppearanceRef = useRef<EditorAppearance>({ dark, lineNumbers });
  useEffect(() => {
    const applied = appliedAppearanceRef.current;
    if (applied.dark === dark && applied.lineNumbers === lineNumbers) return;
    appliedAppearanceRef.current = { dark, lineNumbers };
    const view = viewRef.current;
    if (view) applyEditorAppearance(view, compartmentsRef.current, { dark, lineNumbers });
  }, [dark, lineNumbers]);

  // Focus the editor when the user switches INTO Editor/Split, not when the
  // pane first mounts or a document loads: a file opened from the tree keeps
  // keyboard focus in the tree.
  const wasActiveRef = useRef(active);
  useEffect(() => {
    if (active && !wasActiveRef.current) viewRef.current?.focus();
    wasActiveRef.current = active;
  }, [active]);

  return (
    <div
      ref={hostRef}
      className="editor-pane min-h-0 flex-1 overflow-hidden bg-background"
      data-editor-path={path}
      style={{ display: active && session ? undefined : "none" }}
    />
  );
});
