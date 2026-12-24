# Phase 3 — Editor Workspace (CodeMirror 6)

Status: Not started
Size: L
Depends on: Phase 2 (write endpoint)
Parallel-safe with: Phase 4

A new sibling workspace next to Reader/Search/Compare/Ask. The Reader is not
touched: no edit toggle, no dirty state, no CM6 import anywhere under
`features/reader/`.

## CTO decisions

- **Separation invariant:** Editor state (tabs, dirty flags, view layout)
  lives in a new `EditorProvider`, with its own persistence slice. Nothing
  is added to `ReaderProvider` or `App.tsx`.
- **CM6 is imperative; React must respect that.** One `EditorView` per open
  editor tab:
  - created once in an effect, held in a `useRef`, destroyed on unmount;
  - the pane component wrapped in `React.memo` so parent re-renders never
    touch the editor DOM;
  - extensions array built with `useMemo` keyed on settings (theme, vim
    toggle later);
  - document changes flow **out** via an `updateListener` debounced into
    React state (dirty flag, word count), and **in** only via
    `view.dispatch` — never by re-rendering with new props.
- Preview rendering reuses the existing markdown pipeline
  (`useReaderMarkdownRender` and friends) as a read-only component — one
  renderer in the app, two consumers.

## Steps

1. Dependencies in `apps/web/package.json` (document why, per the
   overall-architecture rule): `codemirror`, `@codemirror/lang-markdown`,
   `@codemirror/language-data`. Vim (`@replit/codemirror-vim`) is a
   follow-up toggle, not v1.
2. New `apps/web/src/features/editor/`:
   - `EditorProvider.tsx` — open tabs, active tab, dirty flags, layout mode.
   - `EditorPane.tsx` — the ref/memo CM6 host described above.
   - `editorPersistence.ts` — restore slice (open tabs, layout, cursor line)
     registered with `features/persistence/`.
3. Editor workspace route (TanStack Router, alongside existing workspace
   routes) with its own tab strip; **Source / Split** layout toggle — Split
   = CM6 left, rendered preview right. Scroll-sync between panes is a later
   pass, not v1.
4. Entry points (explicit, never default):
   - Reader tab menu → "Edit in Workbench" (opens/focuses an Editor tab on
     the same file).
   - Document tree context menu.
   - Command palette entry.
   - Markdown/text files only; the action is absent on office-format tabs.
5. Save loop:
   - `Mod+S` (registered through the Phase 1 keyboard registry, with the
     CM6-focus guard) → `POST /api/files/write` with tracked `mtime`.
   - 409 → conflict dialog: reload theirs / overwrite with mine / cancel.
   - Dirty dot on the tab; warn on closing a dirty tab.
6. Cross-workspace freshness: on successful save, invalidate the
   reader-cache entry for that path (TanStack Query invalidation) so an open
   Reader tab refetches; Search is already fresh via Phase 2 incremental
   indexing.

## CM6 extensions to leverage

CM6's value is its extension ecosystem; prefer leveraging maintained packages
over hand-rolling. Pull extensions **à la carte** (not `basicSetup`) so the
`useMemo` array stays explicit and settings-keyed per the CTO decision above.
Anything reconfigurable at runtime (theme, vim, line-wrap) goes through an
`@codemirror/state` `Compartment` — reconfigure live, never recreate the view.

Already in `apps/web/package.json` (core; wire à la carte):

- `@codemirror/view` — `lineNumbers`, `highlightActiveLine(Gutter)`,
  `drawSelection`, `dropCursor`, `rectangularSelection`, `keymap.of([...])`,
  `EditorView.lineWrapping` (prose), and `EditorView.updateListener.of(...)`
  (the debounced dirty-flag / word-count out-channel from the CTO decision).
- `@codemirror/state` — `EditorState`, `Compartment` (runtime reconfig).
- `@codemirror/language` — `syntaxHighlighting`, `defaultHighlightStyle`,
  `bracketMatching`, `foldGutter`, `indentOnInput`, `HighlightStyle` (custom
  markdown token theming, kept independent from preview marks).
- `@codemirror/lang-markdown` + `@codemirror/language-data` —
  `markdown({ codeLanguages: languages })` for fenced-code highlighting;
  `extensions:` for GFM tables/strikethrough/tasklists via `@lezer/markdown`.

Add explicitly (transitive or not yet present), document the why per the
overall-architecture rule:

- `@codemirror/commands` — `history`/`historyKeymap`, `defaultKeymap`,
  `indentWithTab`.
- `@codemirror/search` — `search`, `searchKeymap`, `highlightSelectionMatches`
  (in-document find/replace).
- `@codemirror/autocomplete` — `autocompletion`, `closeBrackets`; a custom
  `CompletionSource` is the natural home for `[[wikilink]]` / `#tag` completion
  against the vault index (strong fit with the existing backlinks/tags backend).

Feature-specific:

- Vim (Phase 3 follow-up, not v1) — `@replit/codemirror-vim`, wrapped in a
  `Compartment` for the live toggle.
- `[[wikilink]]` / `#tag` decorations + click-to-navigate — hand-rolled
  `ViewPlugin` + `Decoration` (no maintained off-the-shelf plugin).
- Theme — custom `EditorView.theme()` matching the reader design tokens
  (preferred over `@codemirror/theme-one-dark`, which is only a quick start).

Cautions:

- **Save binding precedence.** `Mod+S` already routes through the Phase 1
  keyboard registry (Step 5). Do **not** also register it as a CM6 `keymap`
  entry, or the conflict dialog fires twice. If it must live in CM6 instead,
  use `Prec.high` + `preventDefault` and drop the registry binding — pick one.
- **Source marks stay a decoration layer.** The markdown Lezer tree gives
  syntax nodes; concealing/styling marks (hiding `**` etc.) is a separate
  `ViewPlugin` decoration layer, independent from preview marks (deferred
  "Phase 2 CM6 source marks" work). No maintained Obsidian-style live-preview
  plugin exists in core — that part is custom, consistent with ADR A's
  accepted no-live-preview trade-off.

## Verification

- `pnpm --dir apps/web lint`; `just smoke` (vite build).
- Browser verification (`local-browser-verification` skill):
  1. Open `.md` in Reader → "Edit in Workbench" → Editor tab opens at the
     file.
  2. Type, see dirty dot; `Mod+S`; dot clears.
  3. Switch to the open Reader tab → content is fresh.
  4. Search for the newly typed text → found.
  5. Touch the file externally, edit + save in-app → conflict dialog.
  6. Open a PDF → no edit affordance anywhere.
  7. Typing latency stays smooth on a large (multi-thousand-line) doc —
     confirms the memo/ref isolation is holding (no React re-render per
     keystroke; check with React DevTools profiler).

## Risks

- The known `App.tsx` decomposition debt (PRD Should-Have): Phase 3 must not
  add to it — all new state behind `EditorProvider`. If wiring forces
  `App.tsx` growth, stop and do the decomposition first.
- Feature-flag the workspace (simple settings boolean) so the Editor can
  ship dark and the Reader is provably unaffected.
- Accepted trade-off (recorded in ADR A): no ZenNotes-style live-preview
  editing in place; there is always an explicit Reader → Editor hop.

## Exit criteria

Editor workspace shipped behind its flag, browser verification checklist
green, ledger row added, `docs/context/current.md` updated.
