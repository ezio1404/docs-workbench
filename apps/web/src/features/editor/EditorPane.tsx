import { memo, useEffect, useMemo, useRef } from "react";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Annotation, Compartment } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";

import { useTheme } from "@/features/theme/ThemeProvider";

// Editor chrome (background, gutters, selection, cursor) reads the app's theme
// CSS vars so it tracks family/variant automatically; only the CM6 `dark` flag —
// which governs built-in selection/contrast heuristics — needs swapping per mode,
// done through a Compartment so a theme toggle never recreates the EditorView.
// Lucide chevron paths as alpha-mask data URIs so the fold markers below render
// in the gutter's currentColor (theme-tracking) instead of a fixed stroke.
const CHEVRON_DOWN_MASK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
const CHEVRON_RIGHT_MASK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m9 18 6-6-6-6'/%3E%3C/svg%3E\")";

const editorThemeSpec = {
  // height:100% bounds the editor to its (flex-sized) host so .cm-scroller
  // scrolls internally instead of the whole view growing to the document height.
  "&": {
    // Match the rendered preview pane and Preview-mode reader surface
    // (both bg-background) so Editor / Split / Preview share one background.
    backgroundColor: "hsl(var(--background))",
    color: "hsl(var(--foreground))",
    height: "100%",
    minHeight: "0",
  },
  // CM6's default fold markers are bare unicode glyphs ("⌄" to fold, "›" to
  // unfold) that read as a stray "v" in the gutter. Replace them with themed
  // chevron icons: down = foldable/expanded, right = folded/collapsed. The
  // title attributes ("Fold line"/"Unfold line") are CM6 defaults and stay as
  // the accessible tooltip.
  ".cm-foldGutter span[title='Fold line'], .cm-foldGutter span[title='Unfold line']": {
    display: "inline-block",
    width: "0.9rem",
    height: "0.9rem",
    fontSize: "0",
    verticalAlign: "middle",
    backgroundColor: "currentColor",
    maskRepeat: "no-repeat",
    WebkitMaskRepeat: "no-repeat",
    maskPosition: "center",
    WebkitMaskPosition: "center",
    maskSize: "0.78rem",
    WebkitMaskSize: "0.78rem",
  },
  ".cm-foldGutter span[title='Fold line']": { maskImage: CHEVRON_DOWN_MASK, WebkitMaskImage: CHEVRON_DOWN_MASK },
  ".cm-foldGutter span[title='Unfold line']": { maskImage: CHEVRON_RIGHT_MASK, WebkitMaskImage: CHEVRON_RIGHT_MASK },
  ".cm-content": {
    caretColor: "hsl(var(--primary))",
    // Editor font preset (Settings → Typography); the var is set on the document
    // root, so changing it restyles live without recreating the EditorView.
    fontFamily: "var(--editor-font-family, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)",
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "hsl(var(--primary))" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "hsl(var(--accent))",
  },
  ".cm-activeLine": { backgroundColor: "hsl(var(--muted) / 0.5)" },
  ".cm-gutters": {
    backgroundColor: "hsl(var(--muted))",
    color: "hsl(var(--muted-foreground))",
    border: "none",
  },
  ".cm-activeLineGutter": { backgroundColor: "hsl(var(--muted) / 0.5)" },
};

const lightEditorTheme = EditorView.theme(editorThemeSpec, { dark: false });
const darkEditorTheme = EditorView.theme(editorThemeSpec, { dark: true });

// Hides the line-number column while leaving the fold gutter intact, so the
// "show line numbers" setting can toggle live via a compartment without
// recreating the view (which would drop unsaved edits — see darkRef below).
// CM6's gutter baseTheme forces `.cm-gutter { display: flex !important }`, so the
// selector must out-specify that (`.cm-gutters .cm-lineNumbers` = 2 classes vs
// `.cm-gutter` = 1) and use !important, or the column never hides.
const hideLineNumbersTheme = EditorView.theme({
  ".cm-gutters .cm-lineNumbers": { display: "none !important" },
});

// Source highlight style mirroring the reader's GitHub-derived token palette via
// the shared --syntax-* vars, so the editor recolors with the active theme.
const editorHighlightStyle = HighlightStyle.define([
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: "var(--syntax-comment)", fontStyle: "italic" },
  { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword, t.moduleKeyword], color: "var(--syntax-keyword)" },
  { tag: [t.string, t.special(t.string), t.regexp, t.url], color: "var(--syntax-string)" },
  { tag: [t.number, t.bool, t.null, t.atom, t.literal], color: "var(--syntax-constant)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName)], color: "var(--syntax-entity)" },
  { tag: [t.typeName, t.className, t.namespace], color: "var(--syntax-entity)" },
  { tag: [t.variableName, t.propertyName], color: "var(--syntax-variable)" },
  { tag: [t.tagName, t.angleBracket], color: "var(--syntax-tag)" },
  { tag: [t.heading], color: "var(--syntax-constant)", fontWeight: "bold" },
  { tag: [t.link], color: "var(--syntax-string)" },
  { tag: [t.emphasis], fontStyle: "italic" },
  { tag: [t.strong], fontWeight: "bold" },
  { tag: [t.meta], color: "var(--syntax-comment)" },
]);

// Tags a programmatic doc swap (conflict "reload theirs") so the change
// listener can tell it apart from a user edit and not flag the tab dirty.
export const BaselineReplace = Annotation.define<boolean>();

// CM6 host per the Phase 3 invariant: the EditorView is created once in an
// effect, held in a ref, and destroyed on unmount. Document changes flow OUT
// through the (debounced) updateListener and IN only via view.dispatch —
// parent re-renders never touch the editor DOM (React.memo + stable props).

const DOC_CHANGE_DEBOUNCE_MS = 250;

export type EditorPaneProps = {
  path: string;
  initialContent: string;
  initialCursorLine: number | null;
  active: boolean;
  // Show the CM6 line-number gutter (Settings → Editor). Toggled live via a
  // compartment, so it never recreates the view.
  lineNumbers: boolean;
  onViewChange: (path: string, view: EditorView | null) => void;
  // Debounced: fires with the latest doc text after edits settle.
  onDocChanged: (path: string, content: string, cursorLine: number) => void;
  onSaveKey: () => void;
};

export const EditorPane = memo(function EditorPane({
  path,
  initialContent,
  initialCursorLine,
  active,
  lineNumbers,
  onViewChange,
  onDocChanged,
  onSaveKey,
}: EditorPaneProps) {
  const { dark } = useTheme();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const debounceRef = useRef<number | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const lineNumbersCompartmentRef = useRef(new Compartment());
  // Read by the view-creation effect (which must not depend on `dark`, or a
  // theme toggle would recreate the editor and drop unsaved edits); the
  // reconfigure effect below keeps the live view in sync.
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const lineNumbersRef = useRef(lineNumbers);
  lineNumbersRef.current = lineNumbers;
  const callbacksRef = useRef({ onDocChanged, onSaveKey, onViewChange });
  callbacksRef.current = { onDocChanged, onSaveKey, onViewChange };

  const extensions = useMemo(
    () => [
      basicSetup,
      markdown({ codeLanguages: languages }),
      syntaxHighlighting(editorHighlightStyle),
      themeCompartmentRef.current.of(darkRef.current ? darkEditorTheme : lightEditorTheme),
      lineNumbersCompartmentRef.current.of(lineNumbersRef.current ? [] : hideLineNumbersTheme),
      EditorView.lineWrapping,
      // VSCode-style breathing room: reserve 30vh of scroll-past-end space so the
      // last line can scroll up instead of bottoming out flush against the edge.
      // 30vh (not CM's full-viewport scrollPastEnd) keeps Editor/Split/Preview
      // uniform — Split's preview pane and Preview mode both use pb-[50vh].
      EditorView.theme({ ".cm-content": { paddingBottom: "50vh" } }),
      keymap.of([
        {
          key: "Mod-s",
          preventDefault: true,
          run: () => {
            callbacksRef.current.onSaveKey();
            return true;
          },
        },
      ]),
      EditorView.updateListener.of((update) => {
        if (!update.docChanged) return;
        // A baseline swap (reload-theirs) matches disk; don't flag it dirty.
        if (update.transactions.some((tr) => tr.annotation(BaselineReplace))) return;
        if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
        debounceRef.current = window.setTimeout(() => {
          debounceRef.current = null;
          const view = viewRef.current;
          if (!view) return;
          const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
          callbacksRef.current.onDocChanged(path, view.state.doc.toString(), cursorLine);
        }, DOC_CHANGE_DEBOUNCE_MS);
      }),
    ],
    [path],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const view = new EditorView({ doc: initialContent, extensions, parent: host });
    if (initialCursorLine && initialCursorLine <= view.state.doc.lines) {
      const anchor = view.state.doc.line(initialCursorLine).from;
      view.dispatch({ selection: { anchor }, scrollIntoView: true });
    }
    viewRef.current = view;
    callbacksRef.current.onViewChange(path, view);
    return () => {
      if (debounceRef.current !== null) {
        // Edited just before the switch: report it now, or the tab looks saved.
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
        const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
        callbacksRef.current.onDocChanged(path, view.state.doc.toString(), cursorLine);
      }
      callbacksRef.current.onViewChange(path, null);
      viewRef.current = null;
      view.destroy();
    };
    // initialContent/initialCursorLine seed the view once; later content
    // changes arrive via view.dispatch (replaceTabBaseline), never props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extensions, path]);

  // Swap only the CM6 dark flag in place when the app theme mode changes; the
  // CSS-var colors handle family/variant without any dispatch.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: themeCompartmentRef.current.reconfigure(dark ? darkEditorTheme : lightEditorTheme),
    });
  }, [dark]);

  // Show/hide the line-number gutter in place when the setting changes.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: lineNumbersCompartmentRef.current.reconfigure(lineNumbers ? [] : hideLineNumbersTheme),
    });
  }, [lineNumbers]);

  useEffect(() => {
    if (active) viewRef.current?.focus();
  }, [active]);

  return (
    <div
      ref={hostRef}
      className="editor-pane min-h-0 flex-1 overflow-hidden bg-background"
      data-editor-path={path}
      style={{ display: active ? undefined : "none" }}
    />
  );
});
