# Rewrite options and where to start next

Date: 2026-12-28 (Asia/Manila)
Status: Discussion only since the [`<doc-view>` closeout](2026-12-27-doc-view-element.md). No rewrite code exists. **The rewrite
stack is not decided, and nothing from this session is committed.**

## Start here tomorrow

1. **Decide: build the small trial or not?** Suggested stack: Tauri + Rust + Svelte 5, in a new folder, with today's app left alone.
2. **If yes,** build only this: open a folder, read a `.md` file, search. Then compare it with today's app (numbers below).
3. **If no or not yet,** the queue is unchanged: N2, then N3 in [`NEXT.md`](../../NEXT.md).
4. **Either way,** decide whether to commit the `<doc-view>` work. It is only in the working folder.

## What the owner asked for

> "the standalone application I want to revamp and rewrite it with better tools and languages. I don't want to be hindered."

This changes the direction of the [2026-12-27 discussion](../discussions/2026-12-27-framework-free-stack-and-reuse.md), which advised
against a rewrite because that is the least work. Its parts about `<doc-view>` and the other projects still hold.

## Options shown

| Option | Good side | Cost |
|---|---|---|
| **Tauri: Rust + Svelte** (suggested) | One small app; the document code carries over | Rust to learn; Windows and Linux use different browser engines |
| Go + Svelte (Wails) | Easier language, fast builds | Sources disagree on whether Wails 3 is stable |
| All TypeScript + Svelte | One language, one Markdown parser | Still needs Electron or a server |
| Native Rust (GPUI) | Could be the fastest | Rebuild reader, editor, PDF view and Board; pre-1.0 |
| Flutter | Desktop and phone from one codebase | Same rebuild; text editors vary by platform |
| Python + Svelte | Least work | Still runs a Python server |

In the suggested option, `<doc-view>`, CodeMirror, PDF.js, Mermaid and mydraw stay in TypeScript, storage stays files + SQLite, and
Docling (Python) becomes an optional add-on for scanned PDFs.

## Rules for the trial

- Same `.md` files and the same saved highlights (`.airead/annotations/`), so nothing is converted and today's app keeps working.
- Reading a file must not write to disk. Today `GET /api/read` takes 18.2 ms, and 16.7 ms of that is saving the recent-files list
  ([audit](../performance/2026-12-23-windows-native-switch-latency-audit.md)). A new language alone would not fix that.
- Keep a small local API so myharness can still connect.
- Test files on Windows and in WSL. Crossing between them is slow.
- Numbers to beat (native Windows, built app, Editor mode, p50): 24 ms to reopen a file, 89 ms the first time.

**Setup on this PC:** in WSL, Rust 1.100.1, Node 24 and the WebKitGTK, GTK and librsvg libraries are installed; the Tauri
command-line tool is not. That builds a Linux app. A Windows app needs Rust on Windows, which I did not find in the usual
place (`C:\Users\<name>\.cargo\bin`).

## Changed files

| File | What |
|---|---|
| This closeout | New |
| `NOW.md` | Points here |
| `ai_docs/discussions/2026-12-27-framework-free-stack-and-reuse.md` | Status line notes the new direction |

Waiting to be committed from 2026-12-27: `packages/doc-view/`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `Dockerfile`, `DECISIONS.md`,
`.agents/rules/overall-architecture/RULE.md`, the discussion and its closeout. `docs/README.md` and
`docs/2-architecture/rendering-methods.{html,css}` were already uncommitted before this session, so review those separately.

## Verification

No code changed since the `<doc-view>` closeout, so its checks were not rerun. To see the sample again:
`cd packages/doc-view && pnpm sample`, then open http://127.0.0.1:5190. Its test is `pnpm check`.

## Other open choices

- Fix the missing numbers on numbered lists in the Reader (one rule in `apps/web/src/index.css`).
- Use `<doc-view>` in myharness's attached-file window, which shows Markdown as plain text today.
- Show docs-workbench highlights in myharness, with a "Use in chat" button; adding highlights from myharness comes after.

## Remaining risk

- Not measured: Tauri against Electron, any Rust document reader against Docling, and `<doc-view>` inside Tauri.
- Most web code has no tests, so a rewrite can lose behaviour unnoticed. Move one feature at a time.

## Source of truth

Queue: [`NEXT.md`](../../NEXT.md). Focus: [`NOW.md`](../../NOW.md). Goals: [`GOALS.md`](../../GOALS.md). The rewrite is in none of them as
planned work until the owner decides.
