# Compare annotatable panes — coupling spike (P-e)

**2026-06-30.** The ~30-min coupling spike NEXT.md gated P-e behind
(`ReaderDocumentSurface` ↔ single-active-doc `ReaderProvider`). Done. This is
the sizing answer + the two decisions that block the actual build.

## Question

P-e wants the Compare study-desk: a row of **independent annotatable Reader
panes** — open any N basket paths as columns, each with its own
highlights + notes. Today Compare renders a **BE-computed read-only diff**
(`CompareResultContent` ← `/api/compare`), not live reader panes. How tightly
is the marks/reader stack tied to "one active doc", and how big is the lift?

## Coupling map

| Layer | Pane-ready? | Why |
|---|---|---|
| `Reader` (`ReaderDocumentSurface.tsx`) | ✅ yes | Pure props (`document`, `annotations`, `bookmarks`, save callbacks, `vaultId`). Consumes **no** provider. Manages its own selection/context-menu state. Only quirk: it attaches **window-level** `selectionchange`/`mouseup`/`keyup`/`pointerdown`/`keydown` listeners — N instances = N listeners, but each scopes its work to its own `contentRef`, so off-pane selections no-op. Escape/outside-click dismissal is global-ish but benign (clears every pane's menu). |
| Marks API (`createAnnotation(vaultId, {path,…})`) | ✅ yes | Target path is an explicit arg. |
| Mark cache + query keys (`readerCache`, `qk.reader.annotations(vaultId, path)`) | ✅ yes | Already keyed by `(vaultId, path)`. No collision across panes. |
| `MarksProvider` | ◐ per-instance | Flattens to one active doc (`activeDocument` prop → one `annotations`/`bookmarks`/`pendingSelection`/`activeAnnotationId`). But the cache **under** it is per-path, so one `<MarksProvider>` **per pane** gives independent state for free — no multi-doc reducer needed. |
| `useMarksActions` | ✗ coupled | Reads `useReader().activeDocument` for the save target path, and on every save runs `activatePage("reader")` + `focusReaderMark()` + `setReaderRightPanelTab()` — i.e. **navigates to the Reader page**. Wrong for a pane. |
| `ReaderProvider` | ✗ not reused | Tab strip + scroll-by-path + single active doc. Panes don't need tabs. |

## Bottom line

**Small-to-medium, not a rewrite.** The pane surface, the cache, and the save
API are all already path-scoped. The only new wiring is: per basket path, read
the doc and render `<MarksProvider activeDocument={doc}><Pane/></MarksProvider>`
with a save path bound to `doc.path` and **no reader-page navigation**. We do
**not** generalize the providers to a multi-doc model (YAGNI — the per-path
cache already is the multi-doc store).

---

## Decision 1 — per-pane save wiring

`useMarksActions` is the single coupled piece. Two ways to give a pane working
save/delete without the reader-page jump:

- **Option A — fork a lean `useComparePaneMarks(doc)` (RECOMMENDED).** ~60 lines:
  the two `saveFromSelection` fns + delete/update, calling
  `createAnnotation/createBookmark(vaultId, {…selection, path: doc.path})`
  directly, no `activatePage`/`focusReaderMark`/`setReaderRightPanelTab`. Clean
  separation; the load-bearing Reader save path is untouched (zero regression
  risk). Cost: ~40 lines duplicated with `useMarksActions`.
- **Option B — parametrize `useMarksActions`.** Add optional `document?` +
  `onSaved?` so one hook serves both Reader and Compare. Less duplication, but
  edits the live Reader save path — every Reader save regression-tests against
  this change. Not worth the blast radius for ~40 saved lines.

**Recommended: A.** Lazy = smallest *risk-adjusted* diff; forking 40 lines beats
touching the hot Reader save path.

## Decision 2 — notes storage (the open question, blocks P-e's "notes" half)

NEXT.md Open Questions already flags this (D5 / "Compare notes — storage").
The **highlight** half of P-e ships on existing marks (per-pane annotations +
bookmarks, the sidecar `.airead` store). The **notes column** half has no home
yet:

- **Option A — notes = anchored annotations (RECOMMENDED).** A pane "note" is
  just an annotation with a source anchor — reuse the marks engine and sidecar
  storage as-is. Ships with Decision 1; nothing new to persist. Notes are
  per-source, retrievable later (feeds P-f "notes as a retrievable source").
- **Option B — scratch `.md` per desk + reuse the editor.** A free-form notes
  doc not anchored to any source. More flexible, but needs a new sidecar
  location + lifecycle, and doesn't feed retrieval. Defer until a desk-level
  "scratch pad" is actually asked for.

**Recommended: A** — reuses the marks engine, no new storage, and the anchored
notes are exactly what P-f wants to index. Defer B (YAGNI: no scratch-pad ask).

---

## Recommended build slice (once decisions land)

1. `ComparePane` = `<MarksProvider activeDocument={doc}>` + `useComparePaneMarks(doc)`
   + `<Reader …/>`, fed one basket path (read via existing `readDocument`).
2. A "Desk" view mode on the Compare page: render the basket paths as a row of
   `ComparePane` columns (reuse `syncScroll`). Keep the existing BE diff result
   as the other mode — **add** panes, don't replace the diff.
3. Highlights land immediately (Decision 2A); notes = anchored annotations.

Out of scope for the first slice: cross-pane connectors, the freeform canvas
(that's the P7 board, which grows *from* these panes — see NEXT.md), and
embeddings.
