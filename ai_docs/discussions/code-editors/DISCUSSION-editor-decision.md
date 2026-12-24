# Discussion: Editor choice for docs-workbench

Status: proposal / for review
Date: 2026-06-15
Scope: which in-browser editor powers the write path (Phase 2/3 of zennotes-evolution)
Related: [codemirror-6.md](./codemirror-6.md), [monaco.md](./monaco.md), [ace.md](./ace.md)

---

## Part 1 — Decision: stay on CodeMirror 6 (CM6 vs Monaco vs Ace)

### Context

The repo already ships CodeMirror 6 in `apps/web` (`codemirror`,
`@codemirror/state`, `@codemirror/view`, `@codemirror/lang-markdown`) on
React 19 + Vite + TanStack Router, with an Electron shell planned (Phase 5).
The product is a **markdown reader/notes** workbench, not an IDE.

So the real question is not "pick one from scratch" but "is there a reason to
leave CM6 for Monaco or Ace?"

### Options considered

| Axis | CodeMirror 6 | Monaco | Ace |
|---|---|---|---|
| Bundle weight | Lightest, tree-shakeable | Heaviest (VS Code core) | Middle, monolithic |
| Mobile / touch / IME | Best | Poor | Weak |
| Markdown / prose fit | Excellent (`lang-markdown`) | Overkill (code files) | Adequate, dated |
| IDE features (LSP, IntelliSense, diff) | Add via extensions | Best-in-class, built in | Basic |
| React 19 + Vite fit | Clean, no bundler config | Needs worker plumbing | Workable, dated |
| Momentum (2026) | Active, modern | Active (tracks VS Code) | Legacy |
| Already integrated here | **Yes** | No | No |

### Decision

**Keep CodeMirror 6.** It is the best fit for a lightweight, mobile-correct
markdown editor, it is already wired in, and switching would be a large,
non-surgical change that trades away bundle size and mobile quality for IDE
features the product does not need.

- Choose **Monaco** only if the product pivots to an IDE-like surface (code
  playground, query workbench, diff editor) — not the current direction.
- Choose **Ace** only to maintain pre-existing Ace code — not applicable here.

### Consequences

- No migration work; continue investing in CM6 extensions for the write path.
- If an IDE-style sub-feature appears later (e.g. an embedded code/query pane),
  it can use Monaco in isolation without replacing CM6 for prose.
- If this hardens into an architecture decision, promote to an ADR under
  `docs/2-architecture/` per the repo's ADR policy.

---

## Part 2 — The real Phase 3 fork: source editor vs rich editor

CM6 vs Monaco/Ace answers "which **source-with-syntax-highlighting** editor."
But Phase 3 ("Editor") has a prior, more consequential product decision:

> Do users edit **markdown source** (a textarea that highlights syntax), or do
> they get a **rich/WYSIWYG** surface (bold renders as bold, headings look like
> headings, checkboxes are clickable)?

If the answer is "rich," the competitor set is **not** Monaco/Ace — it is
ProseMirror / Tiptap / Lexical. This is a CPO decision before a CTO one.

### The two models

- **Source-highlighting (CM6):** the document *is* markdown text; CM6 colors it.
  Closest to Obsidian's "source mode," iA Writer, most developer note tools.
- **Rich / WYSIWYG (ProseMirror family):** the document is a structured model
  rendered as formatted content; markdown is an import/export format, not the
  live buffer. Closest to Notion, Typora's live preview, Google Docs.

A middle path exists: CM6 with inline decorations/widgets gives a *hybrid*
"live preview" (markdown that styles itself in place) without a full rich-text
model — this is how Obsidian Live Preview works, and CM6 supports it natively.

### Rich-editor options

| | ProseMirror | Tiptap | Lexical |
|---|---|---|---|
| What | Low-level rich-text toolkit (Marijn Haverbeke) | Headless framework **on top of ProseMirror** | Meta's rich-text framework |
| Abstraction | Lowest; you build the editor | High; batteries-included extensions | Mid; plugin/node API |
| React fit | Wrappers exist | First-class React support | React-first (by Meta) |
| Markdown | Via schema + serializer (manual) | `@tiptap/extension-markdown`-style add-ons | Markdown plugin available |
| Collaboration | Strong (Yjs ecosystem) | Strong (Yjs via Tiptap) | Yjs binding available |
| Maturity | Very mature, stable | Mature, large ecosystem | Newer, fast-moving |
| Effort to ship | High | Low–medium | Medium |
| Best when | Need full control / custom doc model | Want Notion-like fast | React-heavy app, Meta-style needs |

Notes:
- **Tiptap is the pragmatic rich-text choice** — it gives ProseMirror's power
  with far less boilerplate and good React + markdown support.
- **ProseMirror raw** only if you need a bespoke document model and accept the
  build cost. Same author lineage as CM6, so concepts transfer.
- **Lexical** is attractive in a React-first app; smaller markdown ecosystem
  than the ProseMirror world today.

### Recommendation for Phase 3

1. **Default: CM6 + Live Preview (hybrid).** Keep markdown as the source of
   truth, add inline decorations/widgets for headings, emphasis, links, and
   clickable checkboxes. Lowest risk, reuses what's installed, mobile-correct,
   and matches a "workbench for docs" mental model. (Karpathy: simplest thing
   that meets the need.)
2. **If product wants true Notion-style WYSIWYG: adopt Tiptap** for the editor
   surface, and treat markdown as import/export. This is a real second editor,
   not a CM6 extension — scope it deliberately.
3. **Avoid Monaco/Ace for the write path entirely** — wrong altitude for prose.

### Open questions for the CPO decision

- Is markdown the *storage* format only, or must users *see and edit* markdown
  syntax directly? (Determines source vs rich.)
- How important is mobile/touch editing? (Favors CM6 / hybrid.)
- Is real-time collaboration on the roadmap? (Both CM6 and Tiptap/Yjs support
  it; affects architecture either way.)
- Do embeds, tables, and clickable tasks need to render live in the editor, or
  only in the read view? (Live rendering in-editor pushes toward Tiptap or a
  richer CM6 decoration layer.)

### Suggested next step

Resolve the source-vs-rich question with the product owner, then either (a) keep
this as the standing decision and implement CM6 Live Preview in Phase 3, or
(b) promote the chosen direction to an ADR under `docs/2-architecture/`.
