# Compare Reducer Consolidation Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted ADR-003 after user approval to proceed.
- Moved Compare selection invariants into `CompareProvider` reducer actions.
- Removed `AppShell.tsx` direct writes for Compare sources, selected files,
  target filename, and base source.
- Updated current state docs and system design to reflect the completed
  frontend-only reducer consolidation.

## Changed Files

- `apps/web/src/features/compare/CompareProvider.tsx` - added intent-level
  reducer actions for scan refresh, source toggle, base choice, file choice,
  reader handoff, compare success, restore, and limit changes.
- `apps/web/src/app/AppShell.tsx` - dispatches Compare intents instead of
  mutating individual selection fields from effects and handlers.
- `docs/2-architecture/adr/003-compare-selection-reducer-consolidation.md` -
  marked accepted.
- `docs/2-architecture/system-design.md` - documents the Compare reducer
  decision.
- `NOW.md`, `TODO.md`, `docs/context/current.md` - updated current state and
  verification.
- `ai_docs/refactors/2026-05-18-compare-selection-reducer-consolidation.md` -
  durable refactor note.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke` - passed; existing Vite large-chunk warning remains.

## Source Of Truth

- `docs/2-architecture/adr/003-compare-selection-reducer-consolidation.md`
- `ai_docs/refactors/2026-05-18-compare-state-consolidation-plan.md`
- `ai_docs/refactors/2026-05-18-compare-selection-reducer-consolidation.md`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser-level verification was not run in this session.
- The next active product target is the Ask UI refactor.
