# Discussion: ZenNotes feature gap

Status: reference / for review
Date: 2026-06-15
Source compared: https://zennotes.org/#markdown
Verified against: `apps/web/src`, `apps/api/docs_workbench_api` (grep + deps as of this date)
Context: docs-workbench is currently **reader-first**; the editor is Phase 3 of
zennotes-evolution and not yet built. Most gaps cluster around live editing.

---

## Features ZenNotes has that we don't

| ZenNotes feature | We have it? | Notes |
|---|---|---|
| **Vim-native editing** (motions, registers, macros, ex) | ❌ No | 0 references; CM6 has a vim extension we could add later |
| **Math rendering (KaTeX)** inline + block | ❌ No | 0 references; no math deps installed |
| **Diagrams: TikZ, JSXGraph, function-plot** | ⚠️ Partial | We have **Mermaid** ✅ but none of the other three |
| **Live preview** (render math/diagrams as you type) | ❌ Not yet | We render Mermaid in the *reader*; no live editing preview — editor is Phase 3 |
| **Daily notes** (auto ISO-dated, one keystroke) | ❌ No | 0 references |
| **Zen mode** (distraction-free fullscreen) | ❌ No | 0 references |
| **CLI tool** (capture from pipe, tag/toggle tasks from terminal) | ❌ No | No CLI surface found |
| **Self-hosted Docker image** | ❓ Unverified | We're a local API; no Docker image confirmed in this check |
| **Obsidian vault drop-in compatibility** | ⚠️ Partial | 17 files mention obsidian (awareness/partial), but full out-of-the-box compat not confirmed |

## Features we both have (not gaps)

Mermaid diagrams ✅ · `#tag` tagging ✅ · `[[wikilinks]]` + backlinks ✅ ·
vault-wide task/checkbox tracking ✅ · ripgrep full-text search ✅ ·
fuzzy finder (CommandPalette) ✅ · inline comments / highlight-to-annotate
(annotations + ReaderMarksPanels) ✅ · plain-markdown "vault is a folder" /
no lock-in ✅ · split view (Compare workspace) ✅

## Features we have that ZenNotes doesn't

AI chat + agents · Ask workspace · Compare/diff workspace · git history ·
view-only readers · bookmarks · AI memory/context.

The gap is not one-directional: we've gone deeper on AI and document
comparison; they've gone deeper on the editing experience.

## Honest read

The real gap is the **editor itself**. ZenNotes is a mature Vim/markdown
*editor*; docs-workbench is a strong *reader/AI* workbench whose write path is
still ahead (Phase 3, CM6 already installed). Most of their advantages — vim,
math, live preview, daily notes, zen mode — are editing-surface features that
land naturally once the CM6 editor is built. The genuinely separate bets are the
**CLI tool** and **non-Mermaid diagram engines** (TikZ / JSXGraph / function-plot).

## Verification method (for traceability)

- Web deps: `apps/web/package.json` — confirmed `mermaid`, `codemirror` +
  `@codemirror/*`, `markdown-it`; **no** katex / vim / tikz / jsxgraph / function-plot.
- Repo grep across `apps/web/src` and `apps/api/docs_workbench_api`:
  katex 0, vim 0, "daily note" 0, "zen mode" 0 → confirmed absent;
  mermaid / wikilink / backlink / task / checkbox / tag / fuzzy / ripgrep /
  obsidian / split → present.
