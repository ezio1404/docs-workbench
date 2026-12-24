# Closeout — Compare annotatable panes (P-e), study-desk slice 1

Date: 2026-07-01
Workstream: NEXT.md near-term page-value spine — P-e (the last unblocked
Compare item; P-a–P-d already landed). Built on the 2026-06-30 coupling spike.

## What shipped

A new **Desk** view mode on the Compare page: the file basket (P-d) opens as a
row of independent, annotatable Reader panes — one column per path, first = Base.
Each pane loads its own doc and highlights/notes are per-path and independent of
the main Reader page. Diff mode (BE-computed comparison) is unchanged; panes are
**added**, not a replacement.

Built on the spike's two recommendations (both accepted verbatim — see
`ai_docs/discussions/2026-07-01-compare-annotatable-panes-decision.md`):

- **Decision 1A** — forked a lean `useComparePaneMarks(doc)` instead of
  parametrizing the hot Reader `useMarksActions`. Save/delete target `doc.path`;
  **no** `activatePage`/`focusReaderMark`/`setReaderRightPanelTab` (the
  reader-page navigation that's wrong for a pane).
- **Decision 2A** — a pane note = an **anchored annotation** (reuse marks engine
  + `.airead` sidecar), not a scratch `.md`. Resolves the open D5. Feeds P-f.

**Slice 2 (same day):** each pane grew a collapsible **Notes (N)** drawer that
reuses the pure-props `AnnotationsPanel` (its save form only renders on a provider
`pendingSelection`, which a pane never sets, so it shows a read/delete/resolve
list). `useComparePaneMarks` gained nav-free `handleDeleteAnnotation` +
`handleToggleAnnotationResolved`. So the "notes" half of P-e is now
create-**and**-manage, not create-only.

## Files

New:
- `apps/web/src/features/compare/useComparePaneMarks.ts` — per-pane save wiring
  (fork of the two `saveFromSelection` fns, no reader-page nav).
- `apps/web/src/components/compare/ComparePane.tsx` — self-contained pane: loads
  its doc (useEffect + `readDocument`, same pattern as `SearchPreviewPane`),
  wraps its own `<MarksProvider activeDocument={doc}>` (nearest-provider-wins
  over the app-level one), renders the `Reader` surface.
- `apps/web/src/components/compare/CompareDesk.tsx` — row of `ComparePane`
  columns + reused ratio scroll-sync from `CompareResultContent`.

Edited:
- `apps/web/src/components/compare/ComparePage.tsx` — Diff/Desk toggle (local
  state, no URL/persist yet) + conditional render; mode `<select>` disabled in
  Desk view.
- `apps/web/src/components/reader/ReaderMenus.tsx` +
  `ReaderDocumentSurface.tsx` — `onAsk`/`onSearch` (and the surface's
  `onAskSelection`/`onSearchSelection`) made **optional**; the selection menu
  hides those buttons when absent, so a pane's menu is just Comment + Bookmark
  (no dead cross-route buttons). Reader page unchanged (still passes both).

No backend changes.

## Verification

- `tsc --noEmit` exit 0; `pnpm run lint:lines` green (had to trim one comment —
  `ReaderDocumentSurface.tsx` was at the 500-line cap).
- In-browser (real dev servers, `ai_docs` vault): added two same-folder,
  differently-named files to the basket → Desk renders two side-by-side panes
  (equal columns, first = Base), each with its own rendered markdown + its own
  `GET /api/annotations|bookmarks` fetch. Selection → context menu shows
  **Comment + Bookmark only** (no Ask/Search). Created an annotation →
  `POST /api/annotations` **200** while staying on `/compare` (no reader-page
  nav), persisted **heading-anchored** (`heading_slug`/`heading_title` filled),
  highlight painted inline. Test annotation deleted afterward (vault left clean).
- Screenshots: `apps/web/playwright/pe-compare-desk-panes.png`,
  `pe-compare-desk-annotated.png`.

## Verification (slice 2)

In-browser, same session: created an annotation in a pane → **Notes (1)** toggle
reflected it; drawer listed the note with its comment + Resolve + Delete; clicking
Delete removed it (`GET /api/annotations` → 0 remaining), all without leaving
`/compare`. Vault left clean. Screenshot:
`apps/web/playwright/pe-compare-desk-notes-drawer.png`.

## Out of scope / deferred

- Per-pane **bookmark** management list (annotations list shipped; bookmarks
  still create-only — same pattern, add if asked). Notes = annotations (2A), so
  the annotations list is the primary "notes" surface.
- Open-tabs seed (D) and search-to-add (B) into the basket.
- Cross-pane connectors, freeform canvas (P7 board), embeddings.
- `ponytail:` N panes = N `MarksProvider`s + N sets of Reader window listeners;
  fine for the 2–12 basket cap, revisit only if a huge desk drags.
- The Reader surface's `pb-[50vh]` scroll-spy padding inflates each pane's
  scrollHeight; ratio sync still tracks (both panes share it), acceptable here.

## Separate findings (not P-e — from the 2026-07-01 QA pass, flagged for owner)

- **QA #1 "`.html` filter returns 0" is NOT a backend defect.** `.html` is a
  `VIEW_ONLY_DOC_EXTENSIONS` type; only `TEXT_DOC_EXTENSIONS = {.md,.txt}` are
  indexed (confirmed: the FTS `chunks` table holds only `.md`). So
  `extension=.html` correctly returns 0 — the real (minor) issue is the filter UI
  offering an unsearchable option. Product call, not a bug fix.
- **QA #6** (Reader outline "· showing 12 of N" not visible) and **#2/#5** (Ask
  citation nav gap, empty-query snap-back) remain open — not touched this session.
