# Closeout — Compare file-first basket (P-d)

Date: 2026-06-30
Workstream: page-value near-term ([[PAGE-VALUE-DISCUSSION-2026-06-28]], NEXT.md P-d).
Decision: [[COMPARE-BASKET-PICKER-DECISION-2026-06-30]] — Option A (reuse file tree).
Depends on: nothing — agreed D3 ("drop the same-filename framing").

## Goal

Compare any N chosen files as columns, dropping the same-filename/sibling-folder
gating that drops Compare to zero on real vaults (PAGE-VALUE §2). Keep the
sibling/version flows as auto-fillers.

## What shipped

- **BE contract relaxed.** `vault.compare_selected` no longer enforces
  same-name/sibling-folder — `validate_sibling_selection` was **deleted** and
  replaced with a minimal `≥2` + distinct-paths guard (`safe_path` still keeps it
  text-only, ≤12 still capped). `compare_siblings`/`compare_versions` keep their
  own auto-discovery rules. 4 tests flipped to the relaxed contract
  (`test_vault.py` ×3, `test_ai_workflow.py` ×1).
- **Basket model (override layer).** `selectedComparePaths: string[]` added to
  `CompareProvider` (`paths/set` action + `setComparePaths`). When non-empty it
  is the authoritative, ordered selection (first = base); when empty the existing
  folder-source model is the auto-seed/reader-handoff fallback. `compare/succeeded`
  mirrors result panes into the basket so auto-fillers prefill it.
- **Basket-aware derivations.** `selectedCompareDocs` reads the basket when
  present; new `compareBasketReadiness` (≥2 text files, no same-name rule) drives
  `compareStatus` in basket mode.
- **ComparePage UI.** Folder chips + per-folder dropdowns replaced with removable
  path chips (Base / "Set base" reorders / × removes) + an inline **"Add files"**
  tree popover reusing `TreeItems` + `buildTree`. Right-rail `ComparePanel`
  relabeled to file/basket language (index-0 = Base).
- **Restore.** `useScanRestore` seeds `comparePaths` from the URL `f` list (the
  authoritative ordered basket — preserves same-folder / differently-named pairs
  the source/file reconstruction can't represent).

## Lazy / scope notes (ponytail)

- **Override layer, not a rewrite.** A clean single-model rewrite would touch
  ~11 files incl. persistence schema, AI-title, reader-focus, restore. The basket
  rides on top of the dormant folder model instead: 5 FE files + the BE relax. A
  `ponytail:` comment marks the two-model debt — collapse once folder chips are
  fully retired.
- **No persistence touch.** Compare selection restores from the URL (`f`), not the
  localStorage snapshot, so the snapshot's folder fields stay write-only and
  untouched.
- **Decision-doc correction.** That doc claimed "no backend change"; wrong — the
  BE enforced the gate. Corrected in place + in NEXT.md P-d.

## Verification

- `pytest` (apps/api): 493 passed, 2 skipped (docling). `tsc --noEmit` green;
  `check-web-file-lines.cjs` green (components ≤500, features ≤900;
  `useAppShellController.ts` net shrank, stayed under the 900 cap).
- In-browser (chrome-devtools, real `ai_docs` vault): the live dev API had been
  started without `--reload` so it held the pre-edit validator and returned 400 —
  restarted with `--reload`; then two **same-folder, differently-named** files
  (`_ONGOING/metadata-model/CLOSEOUT-HANDOFF.md` + `CHECKLIST.md`) compared into
  two panes (old contract → 400). Screenshots:
  `apps/web/playwright/pd-compare-basket-empty.png`,
  `pd-compare-basket-result.png`, `pd-compare-basket-panes.png`.

## Remaining

- Options **B (search-to-add)** and **D (compare-open-tabs seed)** are fast-follows
  on the same basket model — not built.
- Reader→Compare handoff still seeds the folder fallback (not the basket
  directly); it renders correctly via fallback, but seeding the basket would let
  it drop the dormant model. Minor.
- Two-model debt (basket overrides folder model) tracked by the `ponytail:`
  comment in `CompareProvider.tsx`.
