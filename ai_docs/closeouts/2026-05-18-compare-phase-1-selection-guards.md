# Compare Phase 1 Selection Guards Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Added the remaining frontend-only Compare Phase 1 guards for selection stability.
- Prevented scan-derived auto-fill from repopulating Compare folders after the user intentionally clears the selection.
- Preserved the current base folder when the folder limit is lowered, avoiding silent re-basing from a simple limit edit.
- Kept Compare reducer consolidation out of scope; ADR-003 still governs Phase 2.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - tracks intentional empty Compare selection and suppresses auto-refill until the user, scan restore, or compare action sets a new selection.
- `apps/web/src/features/compare/CompareProvider.tsx` - limits selected sources while preserving the current base source when possible.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke` - passed; existing Vite large-chunk warning remains.

## Source Of Truth

- `ai_docs/refactors/2026-05-18-compare-state-consolidation-plan.md`
- `docs/2-architecture/adr/003-compare-selection-reducer-consolidation.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser-level verification of the exact chip-toggle and limit-shrink interactions was not run in this session.
- Phase 2 reducer consolidation is still pending ADR acceptance.
