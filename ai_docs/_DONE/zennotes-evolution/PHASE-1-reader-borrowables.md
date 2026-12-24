# Phase 1 — Reader Borrowables (No Editor Dependency)

Status: Closed 2026-06-13 (see `CLOSEOUT-HANDOFF.md`)
Size: M
Depends on: Phase 0
Independent of: Phases 2–5 (touches Reader only)

Highest value-per-effort items from the ZenNotes comparison
(`ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`
§5). All three land in the Reader and commit nothing to the editor track.

## 1. Tags + backlinks UI

The API already serves these with no frontend callers:
`/api/tags`, `/api/tags/{tag}/documents`, `/api/backlinks`,
`/api/links/resolve` (`apps/api/docs_workbench_api/main.py:278-340`).

Steps:

1. New `apps/web/src/features/connections/`:
   - **Tags view**: browse tags, click through to documents (ZenNotes Tags
     view shape).
   - **Connections panel** on reader tabs: backlinks + unresolved links for
     the active document, with hover-preview cards.
2. Hover previews reuse the existing prefetch/cache path
   (`features/reader/useReaderPrefetch.ts`, `features/reader-cache/`) —
   lazy fetch on first hover, cached afterward.
3. Wire palette entries into
   `features/command-palette/useCommandItems.ts` ("Show tags",
   "Show connections").
4. Performance discipline: panel components wrapped in `React.memo`;
   hover-card open state kept local to the card (a hover must not re-render
   the reader pane).

## 2. Keyboard map + help sheet

1. New `apps/web/src/features/keyboard/`: a single registry of bindings
   (id, keys, description, handler). One `window` keydown listener held in a
   `useRef`-stable dispatcher — no per-component listeners.
2. Seed bindings: command palette, next/prev reader tab, outline jump,
   focus search, toggle connections panel, `?` help sheet.
3. `?` opens a shortcuts sheet generated from the registry (single source of
   truth — ZenNotes' which-key lesson: discoverability matters as much as
   the bindings).
4. Registry is designed to feed Electron menu accelerators later (Phase 5).

## 3. Reading typography

1. Extend `features/theme/ThemeProvider.tsx` from one dark-mode boolean to a
   settings object: reading width, font size, line height.
2. Apply as CSS variables on the reader container — changes are render-free
   (no React re-render while dragging a slider).
3. Persist through the existing workspace-restore mechanism
   (`features/persistence/`).
4. Settings UI: a small popover in the reader toolbar (reuse
   `@radix-ui/react-popover`, already a dependency).

## Verification

- `pnpm --dir apps/web lint` (tsc + line-count check).
- Browser verification (`local-browser-verification` skill): tags view lists
  vault tags; connections panel shows backlinks for a wiki-linked doc; hover
  preview appears without layout shift; every registered shortcut fires from
  a reader tab and appears in the `?` sheet; typography changes apply live
  and survive reload.

## Risks

- Backlink/tag endpoints are shipped but unexercised by any UI — expect
  contract gaps; regenerate types via `pnpm typegen:api` and fix server-side
  if shapes are awkward, before building UI around them.
- Keyboard shortcuts must not fire while typing in inputs (and later, in the
  CM6 editor) — the dispatcher needs a focused-element guard from day one.

## Exit criteria

Tags view, connections panel, shortcut registry + help sheet, and typography
settings shipped and verified in the browser. Implementation-ledger row added.
