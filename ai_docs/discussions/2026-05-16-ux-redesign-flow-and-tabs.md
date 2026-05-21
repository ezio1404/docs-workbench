# UX Redesign: Flow, Tabs, and Quality-of-Life

Date: 2026-05-16
Author: UX design pass (Claude)
Status: Proposal / discussion

## Decisions

- **2026-05-16 — Retain tab-based navigation.** Reader / Compare / Search / Ask
  (and the proposed Workspace) stay as top-level tabs. Reason: tabs are
  intuitive for the user; flow is added *on top* of tabs via the shared
  context bar, lineage breadcrumb, and handoff actions — not by collapsing
  tabs into a single surface or command palette.

## Implementation note: Flow MVP

Implemented in the first MVP slice:

- Shared browser-local `CurrentSubject` state per vault, restored with workspace
  state and shown in the context bar.
- Leaner top chrome with folder controls, a dedicated Reader / Compare / Search
  / Ask tab strip, and no duplicate global search field in the header.
- Reader handoff actions for Compare, Search, and Ask, plus selection-menu
  actions for `Search this` and `Ask about this`.
- Lightweight lineage notices for Reader-to-Compare, Reader-to-Search, and
  Reader-to-Ask handoffs.
- Search scope chip for Reader handoffs, with selected text prefilled as the
  query when `Search this` is used.
- Ask context tray with removable file chips, current section, selected text,
  memory state, and selected session.

Deferred from this MVP:

- FTS5 / hybrid semantic search, Compare v2 pairing, Settings page, Workspace
  tab, git refs, semantic compare, expanded filetype extraction, and backend
  schema/API changes.

## Current state (2026-05-16)

Grounded in the current UI screenshot, before any redesign:

- **Three-pane layout already exists**: left file tree, center document, right
  outline / TOC. The redesign keeps this.
- **Tabs live *inside* the top bar** (Reader / Compare / Search / Ask are
  segments in the same row as the vault path and share/controls), not on a
  dedicated tab strip below it.
- **No context bar** — the "current subject" is implicit (whatever file is
  open) and is not shared across tabs.
- **No lineage breadcrumb** — switching tabs feels like a teleport.
- **Partial action rail**: the document header already shows a small set of
  actions near the title (Compare visible, plus a couple of others), but the
  set is not consistent across tabs.
- **Settings are scattered** across the top bar; no dedicated Settings page
  and no gear icon.
- **No Workspace tab.**

### What's new in this proposal vs. today

| Area | Today | Proposal |
|---|---|---|
| Tabs | In top bar | Own strip under a slimmer top bar |
| Subject / selection | Implicit per tab | Shared **context bar** across all tabs |
| Tab transitions | Teleport | **Lineage breadcrumb** explains how you got here |
| Action rail | Partial, inconsistent | Full handoff set: `Compare ▾ · Search · Ask · Reveal` |
| Settings | Scattered controls | One **Settings tab** behind a gear icon |
| Synthesis surface | None | New **Workspace** tab |
| Compare scope | Sibling + same name | 5 counterpart modes + N-way + saved sets |
| Search engine | (unknown — see Build order) | SQLite FTS5 now, hybrid w/ sqlite-vec later |

The rest of this document describes the target state. Sections below are
proposals unless explicitly marked "already in place".

## Goal

Improve the docs-workbench reading environment for learning and research:

- Better reading environment that supports most filetypes.
- A real flow that connects Reader → Compare → Search → Ask (and a new Workspace tab) instead of four isolated modes.
- Source-mixing lives in its own tab, not bolted onto Reader or Ask.
- A proper Settings page behind a gear icon.
- Concrete improvements per tab.

## Core idea: flow comes from shared *selection*, not shared chrome

Today the four tabs behave like four isolated apps. The fix is not more
buttons — it is a **persistent "current subject"** that every tab reads from
and writes to. Pick a file in Reader, switch to Compare — it already knows
what you are comparing from. Switch to Search — the query scope defaults to
that file's folder. Switch to Ask — the context is preloaded.

Two persistent UI elements carry the flow:

### Context bar (under the top tab strip, always visible)

```
[📄 prd.md]   in 1-product/   · selection: "north star metric" · 3 bookmarks
```

Click any chip to change the subject. Every tab operates on this.

### Lineage breadcrumb (top-left of each tab, subtle)

```
Reader → Compare    ·    base: prd.md    vs    prd-v1.md    [unpin]
```

Tells you *how you got here* so a tab switch never feels like teleporting.

This is the single biggest QoL change. Everything below builds on it.

---

## Tab-by-tab redesign

### 1. Reader — the home base

Keep: read, annotate, bookmark, outline.

Add (QoL):

- **Action rail** beside the title: `Compare ▾`, `Search here ▾`,
  `Ask about this`, `Reveal in editor`, `Reveal in folder`. These are the
  handoff buttons — each pushes the file into the next tab with context.
- **Reading modes toggle**: `Focus` (hide rails), `Study` (rails + outline +
  annotations), `Skim` (collapsed bookmarks/highlights only).
- **Selection menu**: highlight text → floating menu offers
  `Annotate · Bookmark · Search this · Compare this · Ask about this`.
  This is where flow becomes physical.
- **Heading anchors** in the outline are jump targets *and* drop targets for
  Ask (drag a heading into Ask to scope the question to that section).

### 2. Compare — fix the "sibling + same name" restriction

This is the weakest constraint in the current product. Replace it with a
pairing model:

- **Base picker** (left): current file by default; can be any file, any
  folder, any vault, or a git ref.
- **Counterpart picker** (right): four discovery modes —
  - **Sibling** (current behavior, kept as one option)
  - **Version history** (same path, earlier git commits)
  - **By name across vaults** (find `prd.md` everywhere)
  - **By similarity** (AI-ranked closest documents; great for research)
  - **Manual** (any file)
- **N-way compare**: allow 3 columns when researching across sources. Most
  diff tools refuse this and it is a real gap for learning.
- **View mode toggle**: `Inline diff` / `Side-by-side` / `Structural`
  (headings only) / `Semantic` (AI-summarized "what changed in meaning").
- **Save as comparison set**: pin a base + counterparts under a name
  (e.g., "PRD revisions"). Reopens with one click.
- **Handoff from Reader**: the `Compare ▾` button on the Reader title
  pre-fills the base. Menu offers the four counterpart modes above.

### 3. Search — engine choice + flow

#### Engine recommendation (Python equivalents of pg_search / Elasticsearch)

| Engine | Fit | Why |
|---|---|---|
| **SQLite FTS5** | ✅ default | Embedded, zero ops, ranks well, BM25 built in, perfect for a local workbench. Ship this first. |
| **Tantivy** (`tantivy-py`) | ✅ scale-up | Rust-backed, very fast, true full-text engine, still embedded. Drop-in upgrade if FTS5 hits limits. |
| **Meilisearch** | maybe | Excellent typo tolerance & ranking, but a separate process. Worth it if you want "Algolia-feel" search. |
| **Whoosh** | ❌ | Pure Python, slow at scale. Skip. |
| **Elasticsearch** | ❌ | Operational overhead is wrong for a desktop research tool. |
| **+ sqlite-vec** | later | Pair with FTS5 for semantic/keyword hybrid search when ready. |

**Pick: SQLite FTS5 now, hybrid with sqlite-vec later.** Same file as the
app DB, no daemon, BM25 ranking built in.

#### Search UX upgrades

- **Scope chips** at the top:
  `Vault · Folder · Current file · Bookmarks · Compare set`. Scope follows
  the context bar by default.
- **Filters rail**: filetype, modified date, has-annotation, has-bookmark,
  tag.
- **Result card**: title, breadcrumb path, heading context, snippet with
  highlighted matches, line number, actions
  (`Open · Reveal · Compare · Ask`).
- **Ranking**: title hit > heading hit > body hit > annotation/bookmark hit.
  Show *why* each result ranked where it did (small chip).
- **Saved searches** as left-rail items — research often means revisiting
  the same query.
- **Handoff**: click a result → Reader opens at that line with the match
  flashed. Shift-click → opens in Compare against current Reader file.

### 4. Ask — keep the drawer, promote a full tab

Keep: large composer, opened-file context, memory, sidecar.

Add:

- **Context tray** at the top of the Ask tab: chips for every source feeding
  the model — `prd.md · selected text · 3 bookmarks · folder: 2-architecture · compare diff`.
  Each chip is removable. This makes context transparent, which is the #1
  trust issue with AI tabs.
- **Prompt presets** as a left rail: "Summarize", "Explain like I'm new",
  "Extract claims & evidence", "Quiz me", "Find contradictions across these
  files", "Generate study notes". Editable presets live in Settings.
- **Session history** per vault, named, replayable, exportable.
- **Inline citations** that link back to the exact line in Reader (closing
  the loop).
- **Handoff in**: from Reader/Compare/Search, any "Ask about this" pushes
  the source as a context chip and you are already typing.

---

## New tab: Workspace (the source-mixing tab)

Source-mixing belongs in its own tab. Call it **Workspace** (Notebook / Desk
are alternatives, but Workspace reads cleanest for learning + research).

**What it is:** a canvas where you stack *cards* drawn from anywhere:

- File cards (full or excerpted)
- Highlight / annotation cards
- Search result sets
- Compare deltas
- Ask answers (with their citations)
- Free Markdown notes you write yourself

**Why separate from Ask:** Ask is conversational and ephemeral. Workspace
is *persistent synthesis* — the thing you are building toward (a study
note, a research summary, a literature review).

**Flow into it:** every tab has an `Add to Workspace` action. Reader sends
selections, Compare sends diffs, Search sends result sets, Ask sends answers
+ citations. Workspace becomes the natural destination — which is what
"flow" really means.

**Export:** Markdown, PDF, or back into the vault as a new note.

---

## Settings page (gear icon, top-right)

Single page, left rail of sections, no modal. Opens as a full tab so deep
links work. Sections in order:

1. **Vaults & Sources** — registered folders, default vault, ignore
   patterns, watcher on/off.
2. **Reader** — font family/size, line height, theme, density, default
   reading mode, rendered-vs-source default per filetype.
3. **Compare** — default view mode, counterpart preference
   (sibling/version/similar), diff algorithm.
4. **Search** — engine (FTS5 / Tantivy / Meilisearch), index status with
   `Reindex` button, ranking weights (title/heading/body sliders), excluded
   paths.
5. **AI** — model, temperature, memory on/off, sidecar location, default
   prompt presets, redaction rules.
6. **Keybindings** — searchable list, conflict warnings, reset.
7. **Appearance** — theme, accent, focus-mode behavior.
8. **Performance & Index** — index size, rebuild, cache clear.
9. **About** — version, paths, log location.

Gear icon top-right, beside the AI Chat button.

---

## Filetype support for "most filetypes"

Treat the Reader as a **renderer registry**. One pipeline per type:

| Type | Renderer | Annotate? | Search? |
|---|---|---|---|
| Markdown / MDX | rich | ✅ | ✅ |
| Plain text / code | mono + syntax highlight (`tree-sitter` or `pygments`) | ✅ | ✅ |
| PDF | `PyMuPDF` text layer + canvas overlay for highlights | ✅ | ✅ |
| ePub | `ebooklib` → reflow as HTML | ✅ | ✅ |
| Jupyter `.ipynb` | `nbformat` → render cells | ✅ on markdown cells | ✅ |
| CSV / TSV | table view + raw toggle | bookmark rows | ✅ |
| JSON / YAML / TOML | tree view + raw toggle | path-bookmarks | ✅ |
| HTML | sanitized render + source toggle | ✅ | ✅ |
| Images | viewer + caption/alt; OCR optional later | caption notes | OCR text |
| Org / RST / AsciiDoc | normalize to Markdown internally | ✅ | ✅ |

**Priority order for the next release:** PDF, ePub, notebooks, code/text
with highlighting. Those four cover ~95% of "learning/research" files.

---

## Wireframe of the new chrome

> Proposed state. Today the tabs sit *inside* the top bar and the context bar
> / lineage line do not exist yet — see "Current state (2026-05-16)" above.

```
┌────────────────────────────────────────────────────────────────────────┐
│  vault ▾   /path/to/vault                          🔍   🤖   ⚙   👤    │  ← top bar (lean)
├────────────────────────────────────────────────────────────────────────┤
│  Reader  │  Compare  │  Search  │  Ask  │  Workspace                    │  ← tabs
├────────────────────────────────────────────────────────────────────────┤
│  📄 prd.md  ·  in 1-product/  ·  sel: "north star"  ·  ★ 3              │  ← context bar
├──────────┬───────────────────────────────────────────────┬──────────────┤
│          │  Reader → (from Search: "north star metric")  │              │
│  tree    │  ─────────────────────────────────────────    │  outline     │
│          │                                                │              │
│  files   │      [document content]                       │  headings    │
│          │                                                │              │
│          │      actions: Compare ▾ · Search · Ask        │  annotations │
│          │                                                │              │
└──────────┴───────────────────────────────────────────────┴──────────────┘
```

Same surfaces, but: the context bar carries the subject, the lineage line
tells you where you came from, and the action rail is the handoff to other
tabs. The top bar slims down because mode-switching moves into the tab
strip and the gear absorbs the scattered controls.

---

## Build order

1. **Context bar + selection model** — the flow spine; nothing else flows
   without it.
2. **Action rail on Reader** — `Compare ▾ / Search / Ask / Reveal`.
3. **Settings page + gear icon** — collect scattered controls before adding
   more.
4. **Search v2** — FTS5, scopes, highlighting, ranked snippets.
5. **Compare counterpart picker** — kill the sibling restriction.
6. **PDF + ePub + notebooks** in Reader.
7. **Workspace tab** — the synthesis surface.
8. **Ask context tray + presets**.

Each step makes the next one feel obvious, which is what "flow" really is
from the user's side.

---

## Related documents

- `ai_docs/discussions/workspace-tabs-strategy.md`
- `ai_docs/discussions/supported-file-types-strategy.md`
- `ai_docs/discussions/session-summary-recall-retrieval-strategy.md`
- `ai_docs/reviews/2026-05-14-codex-cto-cpo-cfo-review.md`
- `ai_docs/case-studies/2026-05-16-daily-use-workspace-completion-case-study.md`
