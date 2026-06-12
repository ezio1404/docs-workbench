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
