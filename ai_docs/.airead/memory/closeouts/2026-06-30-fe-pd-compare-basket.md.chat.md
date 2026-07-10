---
doc: closeouts/2026-06-30-fe-pd-compare-basket.md
doc_sha: "e38d08c255ea6c01ed38c0fa827ac5858cb339fe5fb24ca06bcac455af2183ae"
created: 2026-07-01T06:13:15Z
memory_schema: airead.v1
---

## 2026-07-01 06:13 - cc - current-section: Whole file

**User:** What is the compare basket feature and how does it work?

**Claude Code:** # The Compare Basket Feature

## What it is

The Compare basket is a way to pick **any set of files** — not just siblings with matching names in matching folders — and line them up as columns in Compare. Before this change, Compare only worked if your files followed a strict same-filename/sibling-folder pattern, which the closeout notes meant Compare "drops to zero on real vaults" (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *Goal*). The basket removes that gate: you build a list, first item is your base, and Compare renders whatever you've chosen.

## How it works, in three layers

**1. Backend — the gate got relaxed, not removed.**
`vault.compare_selected` used to run `validate_sibling_selection`, enforcing same-name/sibling-folder pairing. That validator was deleted outright and replaced with a much smaller check: at least 2 files, distinct paths, still capped at 12, still restricted to text via `safe_path` (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *What shipped*). Worth noting: the two auto-discovery flows, `compare_siblings` and `compare_versions`, kept their own stricter rules — they're still useful for "find me the version history of this file" style comparisons, they just don't gate the *manual* picker anymore.

**2. Frontend state — a basket sitting on top of the old model.**
This is the part worth understanding as a pattern: rather than rewriting `CompareProvider`'s existing folder-based selection model, the team added `selectedComparePaths: string[]` as an **override layer**. When that array is non-empty, it's authoritative — ordered, first entry = base. When it's empty, the old folder-source logic still runs underneath as a fallback for auto-seeding and reader handoffs (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *What shipped*). A new derivation, `compareBasketReadiness`, checks basket-mode readiness (≥2 text files, no same-name rule) instead of the old sibling logic.

**3. UI — chips instead of folder dropdowns.**
`ComparePage` swapped folder chips + per-folder dropdowns for removable path chips, a "Set base" action to reorder, and an "Add files" tree popover (reusing the existing `TreeItems`/`buildTree` components rather than building a new picker) (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *What shipped*).

**Restore** reads the ordered basket back out of the URL's `f` parameter — deliberately *not* the localStorage snapshot — because the URL can represent things the folder-reconstruction model can't, like two same-folder files with different names (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *What shipped*, *Lazy / scope notes*).

## The pattern worth naming: override layer over rewrite

This is a good example of scoping a change to avoid a much bigger one. A "clean" single-model rewrite would have touched ~11 files, including persistence schema, AI-title generation, and reader-focus logic. Instead, the basket rides on top of the dormant folder model as an additive layer — 5 frontend files plus the backend relax — and the two-model overlap is marked with a `ponytail:` comment as tracked debt to collapse later, once folder chips are fully retired (`closeouts/2026-06-30-fe-pd-compare-basket.md` — *Lazy / scope notes*). That's the kind of debt worth doing deliberately and *naming*, rather than either rewriting everything now or leaving a silent workaround.

## What's still open

- **Search-to-add** and **compare-open-tabs seeding** were designed as fast-follows but aren't built yet.
- Reader→Compare handoff still seeds the old folder fallback, not the basket directly — it renders fine via the fallback, but doesn't get you off the dormant model.
(`closeouts/2026-06-30-fe-pd-compare-basket.md` — *Remaining*)

**One concrete next step if you want to dig further:** look at the `ponytail:` comment in `CompareProvider.tsx` mentioned in the closeout — that's the marked seam between the two models, and it's the natural place to start if/when the folder-chip model gets retired.
