# Monaco Editor

> The editor that powers VS Code, extracted for the browser. Maximum IDE power,
> maximum weight.

## What it is

Monaco is Microsoft's open-source editor — the same core that runs inside VS Code.
It is built for editing **code files** with IDE-grade features: rich language
services, IntelliSense, a diff editor, and multi-cursor. It is powerful but heavy
and desktop-oriented.

## Features

- **Best-in-class IntelliSense** — autocomplete, parameter hints, hover docs,
  signature help, go-to-definition, quick fixes — built in for JS/TS, JSON, CSS,
  HTML out of the box.
- **Language Server Protocol (LSP) friendly** — pair with
  `monaco-languageclient` to wire real language servers for any language.
- **Diff editor** — side-by-side and inline diff is a first-class component.
- **Rich code-editing UX** — multi-cursor, column selection, minimap, code
  folding, bracket colorization, sticky scroll, find/replace with regex.
- **TypeScript/JavaScript built-in** — ships a TS language service in a web
  worker, giving real type checking in the browser with no server.
- **Web-worker architecture** — heavy work (tokenizing, language services) runs
  off the main thread. This is why setup needs worker configuration.
- **Theming** — VS Code theme JSON is largely compatible; define custom themes
  via `monaco.editor.defineTheme`.
- **Tokenization** — Monarch (declarative) tokenizer for custom languages, plus
  TextMate grammar support via add-ons.
- **Command & keybinding system** — VS Code-style command palette primitives.

## Best usage (React + Vite)

Monaco needs its web workers wired up. In Vite, use a plugin or the official
React wrapper, which handles most of it.

With `@monaco-editor/react` (least friction):

```tsx
import Editor from "@monaco-editor/react";

export function CodePane() {
  return (
    <Editor
      height="60vh"
      defaultLanguage="typescript"
      defaultValue={`function hello() {\n  return "hi";\n}`}
      theme="vs-dark"
      onChange={(value) => console.log(value)}
      options={{ minimap: { enabled: false }, fontSize: 14 }}
    />
  );
}
```

Vite worker config (when not using the wrapper) — add `vite-plugin-monaco-editor`
so worker bundles resolve:

```ts
// vite.config.ts
import monacoEditorPlugin from "vite-plugin-monaco-editor";
export default defineConfig({
  plugins: [monacoEditorPlugin({ languageWorkers: ["typescript", "json"] })],
});
```

Custom theme:

```ts
import * as monaco from "monaco-editor";
monaco.editor.defineTheme("notes", {
  base: "vs-dark",
  inherit: true,
  rules: [{ token: "comment", foreground: "6a9955", fontStyle: "italic" }],
  colors: { "editor.background": "#1e1e1e" },
});
```

Best-practice notes:
- Only register the language workers you actually use — each adds significant
  weight.
- Disable the minimap and other IDE chrome for a notes/prose context.
- Lazy-load the editor (dynamic import / route split) so it doesn't bloat the
  initial bundle.

## When to use

- You are building an **IDE-like** surface: a code playground, an in-app code
  editor, a config editor with validation, a SQL/query workbench.
- You want **real type checking / IntelliSense** in the browser with little work.
- You need a **diff editor** component.
- You target **desktop / Electron** primarily (it is VS Code's native habitat).

## When NOT to use

- Markdown / prose / notes editing — it is the wrong altitude and far too heavy.
- **Mobile or touch** audiences — weak touch and IME support.
- Bundle size is a constraint — it is by far the heaviest of the three.
- You want zero bundler ceremony — it needs worker plumbing.

## One-line verdict

Unbeatable when you need an IDE in the browser; overkill and heavy for a markdown
notes app. Not recommended for this repo's reader/editor use case.
