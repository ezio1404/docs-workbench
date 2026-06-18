# Ace Editor

> The veteran. Battle-tested and broadly compatible, but the legacy option in 2026.

## What it is

Ace (Ajax.org Cloud9 Editor) is a mature, standalone JavaScript editor dating to
around 2010, long used by Cloud9 IDE and embedded in many older web apps. It is
stable and widely deployed, but its API and architecture predate the modern
module era, and its momentum is the lowest of the three.

## Features

- **Broad language modes** — 100+ syntax highlighters and many themes shipped.
- **Core editing** — multiple cursors/selections, search & replace (regex),
  code folding, autoindent, bracket matching, soft tabs.
- **Autocompletion** — basic local/keyword completion; live autocomplete via
  the language-tools extension.
- **Keybinding presets** — Vim, Emacs, and VS Code-style keymaps available.
- **Themes** — large built-in theme set (TextMate-derived).
- **Worker-based linting** — some modes (JS, JSON, CSS) run syntax checking in a
  web worker.
- **Stable, dependency-light** — no framework required; drops into plain pages.
- **Mature ecosystem** — long history, lots of existing integrations and Q&A.

## Best usage (React + Vite)

Easiest path is `react-ace`, which wraps the editor and handles mode/theme
imports.

```tsx
import AceEditor from "react-ace";
import "ace-builds/src-noconflict/mode-markdown";
import "ace-builds/src-noconflict/theme-github";
import "ace-builds/src-noconflict/ext-language_tools";

export function NotesPane() {
  return (
    <AceEditor
      mode="markdown"
      theme="github"
      width="100%"
      onChange={(value) => console.log(value)}
      name="notes-editor"
      setOptions={{ enableLiveAutocompletion: true, useWorker: false }}
      editorProps={{ $blockScrolling: true }}
    />
  );
}
```

Vanilla setup:

```ts
import ace from "ace-builds";
import "ace-builds/src-noconflict/mode-markdown";
import "ace-builds/src-noconflict/theme-github";

const editor = ace.edit("editor-host");
editor.session.setMode("ace/mode/markdown");
editor.setTheme("ace/theme/github");
editor.setValue("# Notes\n", -1);
```

Best-practice notes:
- Import only the modes/themes you need; the full `ace-builds` set is large.
- Worker paths can be fiddly under bundlers — set `useWorker: false` or
  configure `ace.config.setModuleUrl` if workers misbehave in Vite.
- Treat it as a maintenance/compat choice, not a greenfield default.

## When to use

- You are **maintaining or extending an existing Ace integration**.
- You need a simple, framework-agnostic editor in a non-modern build setup.
- You specifically need an Ace-only feature, keymap, or theme already in use.

## When NOT to use

- **New projects in 2026** — CodeMirror 6 supersedes it on architecture, mobile,
  bundle size, and momentum. Monaco supersedes it on IDE features.
- **Mobile / touch / IME** — weak, like Monaco.
- You want modern modular, tree-shakeable, TypeScript-first code.

## One-line verdict

A solid legacy editor — choose it only to maintain existing Ace code. For a new
markdown notes app like this repo, CodeMirror 6 is the better pick on every axis.
