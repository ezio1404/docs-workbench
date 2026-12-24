# Compare annotatable panes (P-e) — build decisions

**2026-07-01.** P-e's coupling spike
([`ai_docs/discussions/2026-06-30-compare-annotatable-panes-spike.md`](2026-06-30-compare-annotatable-panes-spike.md))
surfaced two decisions that gated the actual build. This session **proceeded on
the spike's recommended options** (both were RECOMMENDED there). This file records
what was chosen and the reversible alternative, so you can override later.

> You asked to "use the recommended approach always" and to leave a decision file
> for review. Both picks below are the spike's own recommendation — nothing new
> was invented. If you disagree, each is cheap to flip (see "To reverse").

---

## Decision 1 — per-pane save wiring → **Option A (chosen)**

Fork a lean `useComparePaneMarks(doc)` hook instead of parametrizing the live
Reader `useMarksActions`.

- **Why:** the Reader save path is load-bearing and hot; forking ~40 lines keeps
  it untouched (zero regression risk) vs. editing it to serve two callers. Lazy =
  smallest *risk-adjusted* diff.
- **Cost:** ~40 lines duplicated between `useComparePaneMarks` and `useMarksActions`.
- **To reverse:** if the duplication ever bites, collapse both into a
  parametrized `useMarksActions(document?, onSaved?)` — but only once a second
  real divergence appears (YAGNI until then).

## Decision 2 — notes storage → **Option A (chosen)**

A pane "note" = an **anchored annotation** (reuse the marks engine + `.airead`
sidecar), not a free-form scratch `.md`.

- **Why:** ships with Decision 1, nothing new to persist, and anchored notes are
  exactly what P-f ("notes as a retrievable source") will index. Answers the open
  D5 ("Compare notes — storage") in favor of anchored.
- **To reverse:** if a desk-level free-form scratch pad is actually requested,
  add Option B (scratch `.md` + reuse the editor) as a *second* notes affordance
  alongside anchored annotations — it's additive, not a replacement.

---

## What shipped this session

The recommended build slice from the spike:

1. `useComparePaneMarks(doc)` — save/delete/update annotations + bookmarks bound
   to `doc.path`, **no** reader-page navigation.
2. `ComparePane` — `<MarksProvider activeDocument={doc}>` + `useComparePaneMarks`
   + the `Reader` surface, fed one basket path (read via existing `readDocument`).
   Self-contained (pulls `vaultId` internally) so no new props thread through the
   line-capped `useAppShellController.ts`.
3. A **"Desk"** view mode on the Compare page: renders the basket paths as a row
   of `ComparePane` columns (reuses the existing `syncScroll` ratio mechanism).
   The existing BE diff/side-by-side result stays as the other mode — panes are
   **added**, not a replacement.

Out of scope (unchanged from the spike): cross-pane connectors, the freeform P7
board, embeddings.
