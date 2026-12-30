import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Annotation, Compartment, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { basicSetup } from "codemirror";

// CM6 configuration for the source pane. Kept apart from EditorPane (the React
// host) so the pane file holds only the view lifecycle.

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
    // VSCode-style breathing room: reserve scroll-past-end space so the last
    // line can scroll up instead of bottoming out flush against the edge. Matches
    // the Split preview pane and Preview mode, which both use pb-[50vh].
    paddingBottom: "50vh",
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
// recreating the view. CM6's gutter baseTheme forces
// `.cm-gutter { display: flex !important }`, so the selector must out-specify
// that (`.cm-gutters .cm-lineNumbers` = 2 classes vs `.cm-gutter` = 1) and use
// !important, or the column never hides.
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

// Path-independent and built once per page: every document's EditorState
// shares these, so opening a file never re-creates the language support.
const SHARED_EXTENSIONS: Extension = [
  basicSetup,
  markdown({ codeLanguages: languages }),
  syntaxHighlighting(editorHighlightStyle),
  EditorView.lineWrapping,
];

export type EditorAppearance = {
  dark: boolean;
  lineNumbers: boolean;
};

export type EditorCompartments = {
  theme: Compartment;
  lineNumbers: Compartment;
};

export function createEditorCompartments(): EditorCompartments {
  return { theme: new Compartment(), lineNumbers: new Compartment() };
}

function themeExtension(dark: boolean): Extension {
  return dark ? darkEditorTheme : lightEditorTheme;
}

function lineNumbersExtension(lineNumbers: boolean): Extension {
  return lineNumbers ? [] : hideLineNumbersTheme;
}

/** Extensions for one pane. Handlers must read "latest" values through refs. */
export function buildEditorExtensions(options: {
  compartments: EditorCompartments;
  appearance: EditorAppearance;
  onSaveKey: () => void;
  onUpdate: (update: ViewUpdate) => void;
}): Extension {
  const { compartments, appearance, onSaveKey, onUpdate } = options;
  return [
    SHARED_EXTENSIONS,
    compartments.theme.of(themeExtension(appearance.dark)),
    compartments.lineNumbers.of(lineNumbersExtension(appearance.lineNumbers)),
    keymap.of([
      {
        key: "Mod-s",
        preventDefault: true,
        run: () => {
          onSaveKey();
          return true;
        },
      },
    ]),
    EditorView.updateListener.of(onUpdate),
  ];
}

function appearanceEffects(compartments: EditorCompartments, appearance: EditorAppearance) {
  return [
    compartments.theme.reconfigure(themeExtension(appearance.dark)),
    compartments.lineNumbers.reconfigure(lineNumbersExtension(appearance.lineNumbers)),
  ];
}

/** Reconfigure a live view when the theme mode or line-number setting changes. */
export function applyEditorAppearance(view: EditorView, compartments: EditorCompartments, appearance: EditorAppearance) {
  view.dispatch({ effects: appearanceEffects(compartments, appearance) });
}

/**
 * Return `state` with the current appearance. A parked EditorState carries the
 * appearance it was captured with; this updates it before it is shown, without
 * a view dispatch (which would force a synchronous DOM update and layout).
 */
export function withEditorAppearance(state: EditorState, compartments: EditorCompartments, appearance: EditorAppearance) {
  return state.update({ effects: appearanceEffects(compartments, appearance) }).state;
}
