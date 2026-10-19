# Zustand + Unified Renderer — Phase Plan

Status: In progress (branch `feat/zustand-unified-renderer`)
Started: 2026-10-18
Why: ZenNotes and Orca feel seamless on the same React and CodeMirror 6 stack
because state is store-owned (Zustand) and rendering is a pluggable pipeline
(unified/remark/rehype). See
`ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md` and
`2026-10-17-product-test-latency-and-category-comparison.md`.

Decisions (owner, 2026-10-18):
- Branch plus checkpoint commit.
- Zustand first, then the renderer.
- "Best of both worlds": a ZenNotes-style owned unified pipeline, plus Orca's
  plugin set (KaTeX, Mermaid, Shiki).

## Track A — Zustand (store-owned state)

| Step | Scope | Status |
|---|---|---|
| A1 | Reader selection store: tree rows and folders subscribe to selection; drop `currentPath` prop-drilling, the DOM scans, `readerIntentPath` and `flushSync`; stable `openReaderTabWithIntent` | **Done** (see closeout 2026-10-19) |
| A2 | `AppShellSourceColumn` re-renders on every switch (~80 ms/click in dev): memo its sections and read the selection from the store | **Done** (see closeout 2026-10-19-source-column-memo) |
| A3 | Move reader tabs, active document and active heading into the store, so the shell controller stops re-rendering on switch | **Re-scoped, first slice done** (closeout 2026-10-19-shell-children-memo): the profile showed the cost was in switch-independent children (header, tabs, perf telemetry), now memoized/buffered. A full store move would not skip the doc-dependent renders that remain, so it is parked unless a profile says otherwise |
| A3b | Render scope, "only what changed": router subscriptions narrowed, heading moved to `readerHeadingStore`, auxiliary state batched, tabs memoized | **Done** (closeout 2026-10-19-render-scope-only-what-changed) |
| A4 | URL mirrors the store (write after paint) plus the link/history setting | **First slice done** (closeout 2026-10-19-url-write-behind): debounced write-behind removes the URL from the click path (it cost ~10%). Push-on-switch for Back is an owner decision |

## Track B — Unified renderer (replaces markdown-it, ~940 lines in `lib/markdown/index.ts`)

| Step | Scope | Status |
|---|---|---|
| B0 | Parity harness (add vitest): snapshot the current renderer's plain text, heading ids, link `data-*` attributes and element counts on every repo `.md`. Annotations anchor on rendered text, so text parity is the gate | Planned |
| B1 | unified core: remark-parse, gfm, frontmatter; custom plugins for lenient links, Obsidian links/embeds, internal-link resolution, read-only task lists, table/code copy buttons, diagram blocks, heading ids from server headings; sanitize. Output HTML string (same integration and cache) | Planned |
| B2 | KaTeX (remark-math + rehype-katex); Shiki (JS regex engine, lazy languages) replacing highlight.js; Mermaid unchanged | Planned |
| B3 | Switch the default behind a setting; remove markdown-it after one soak | Planned |
| B4 | hast → React blocks (react-markdown style) with per-block memo and `content-visibility` | Later |

## Measurement

Use the harness and method from the 2026-10-17 report (prod preview :4173, the
same 8 docs, cold and two warm passes). Record results in each step's closeout.
