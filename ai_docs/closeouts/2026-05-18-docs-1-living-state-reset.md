# Docs 1 Living State Reset Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted Docs-1 from the dimension roadmap.
- Refreshed `NOW.md` so it names completed roadmap phases and current next
  lanes instead of pointing at the already-finished implementation-quality
  starter scope.
- Backfilled `CHANGELOG.md` Unreleased entries for reader performance phases
  1-9, the UX flow MVP, view-only readers, AI chat, Search handoff highlighting,
  Compare and Ask cleanup, and implementation-quality decomposition.
- Marked the companion-evidence TODO and policy-gate TODO complete for this
  roadmap cycle.

## Changed Files

- `NOW.md` - current focus, completed phases, next lanes, and checkpoint state.
- `CHANGELOG.md` - real Unreleased backfill replacing scaffold placeholders.
- `TODO.md` - companion evidence and policy-gate items marked complete.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - Docs-1 marked
  complete with closeout evidence.
- `docs/context/current.md` - current verification and source-of-truth pointers
  updated.

## Verification

- `rg -n "Fill in|new features not yet released|changes to existing features|bug fixes" NOW.md CHANGELOG.md` - passed; no stale scaffold placeholders remain in the touched files.
- `rg -n "Docs-1 Reset living state|2026-05-18-docs-1-living-state-reset" ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md docs/context/current.md NOW.md` - passed; roadmap, current context, and NOW point at the closeout.
- `git diff --check` - passed.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the roadmap.
- `NOW.md` is the current project focus.
- `CHANGELOG.md` is the release-history backfill surface.

## Remaining Risk

- `BACKLOG.md` still contains template-era items. It was left out of scope
  because Docs-1 names `NOW.md` and `CHANGELOG.md`.
- `CHANGELOG.md` is a backfill, not a tagged release record; release versioning
  remains a separate follow-up.
