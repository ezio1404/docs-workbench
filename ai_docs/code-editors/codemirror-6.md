# CodeMirror 6

> In-browser code/text editor. Modern, modular, mobile-first. **Already used in this repo** (`codemirror`, `@codemirror/state`, `@codemirror/view`, `@codemirror/lang-markdown`).

## What it is

CodeMirror 6 is a ground-up rewrite by Marijn Haverbeke (also the author of
ProseMirror). It is not a single library but a set of small packages you compose.
State is immutable and transaction-based; the view is a thin layer over the DOM.
It is TypeScript-first and tree-shakeable, so you ship only what you import.

## Features

- **Modular architecture** — `@codemirror/state`, `@codemirror/view`,
  `@codemirror/commands`, `@codemirror/language`, language packages, themes. Pull
  in only what you use.
- **Immutable, transactional state** — every change is a `Transaction`; you can
  inspect, filter, or reshape edits deterministically. Great for collaborative
  editing, undo, and custom commands.
- **First-class mobile / touch / IME** — correct composition handling for CJK and
  on-screen keyboards. The strongest of the three here.
- **Language support via Lezer** — incremental parser; `@codemirror/language-data`
  lazy-loads grammars. Official `@codemirror/lang-markdown`, plus JS/TS, Python,
  HTML, CSS, SQL, JSON, etc.
- **Decorations & widgets** — inline/line decorations, replace-with-widget,
  block widgets. This is how you render checkboxes, embeds, or styled markdown
  inline.
- **Extension system** — facets and `StateField`/`ViewPlugin` let you add
  behavior without forking. Composable, ordered, and overridable.
- **Theming** — `EditorView.theme()` produces scoped CSS-in-JS; `@codemirror/theme-one-dark`
  ships as an example. Light/dark via reconfiguration.
- **Built-in editing features** — multiple selections/cursors, autocompletion
  (`@codemirror/autocomplete`), search/replace (`@codemirror/search`), linting
  (`@codemirror/lint`), bracket matching, code folding, indentation.
- **Accessibility** — sensible ARIA, screen-reader-aware, keyboard-first.
- **Collaboration-ready** — `@codemirror/collab` operational-transform helpers.

## Best usage (React 19 + Vite, this repo's stack)

CodeMirror has no required bundler config in Vite — just import. For React, either
use the official `@uiw/react-codemirror` wrapper or a thin `useEffect` mount.

Minimal hand-rolled mount (no extra deps):

```tsx
import { useEffect, useRef } from "react";
import { EditorView, basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";

export function MarkdownEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);

  useEffect(() => {
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
      ],
    });
    const v = new EditorView({ state, parent: host.current! });
    view.current = v;
    return () => v.destroy();
    // mount once; sync external value separately if needed
  }, []);

  return <div ref={host} />;
}
```

Best-practice notes:
- Create the state once and apply external updates via `view.dispatch(...)`,
  not by recreating the editor.
- Keep `basicSetup` for a quick start, but for a tuned notes editor assemble
  extensions explicitly so you control bundle size and behavior.
- Lazy-load language grammars with `@codemirror/language-data` when supporting
  many file types.

Custom theme example:

```ts
import { EditorView } from "@codemirror/view";

const notesTheme = EditorView.theme({
  "&": { fontSize: "15px" },
  ".cm-content": { fontFamily: "ui-serif, Georgia, serif", lineHeight: "1.7" },
  "&.cm-focused": { outline: "none" },
});
```

Inline widget (e.g. render a styled marker) sketch:

```ts
import { Decoration, ViewPlugin, DecorationSet, EditorView } from "@codemirror/view";
// Build a DecorationSet over ranges, return from a ViewPlugin, and CodeMirror
// renders them without you touching the DOM directly.
```

## When to use

- Markdown / prose / notes editors (this repo's case).
- Mobile or touch targets, or any CJK/IME-heavy audience.
- When bundle size matters — it is the lightest of the three.
- When you want fine control over edits (collab, custom commands, validation).
- React + Vite apps that want zero bundler ceremony.

## When NOT to use

- You need a full IDE surface (LSP, rich IntelliSense, diff editor) out of the
  box with minimal work → Monaco is faster to that goal.
- You actually want **rich WYSIWYG** rather than source-with-highlighting → look
  at ProseMirror / Tiptap / Lexical instead. (Relevant to this repo's Phase 3.)

## One-line verdict

The right default for a lightweight, mobile-correct markdown/notes editor — and
already wired into this project. Stay here unless you specifically need an IDE.
