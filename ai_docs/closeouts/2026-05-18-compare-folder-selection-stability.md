# Compare Folder Selection Stability Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Fixed compare selection churn where changing compare folders could make the base folder file dropdown snap back to an older target name.
- Kept the fix focused on frontend compare state synchronization.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - made manual compare file selection update the target filename explicitly, and changed the compare-file sync effect so folder changes preserve existing valid selections instead of reapplying stale target names.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `pnpm --dir apps/web run smoke` - passed with the existing Vite large-chunk warning.

## Source Of Truth

- `apps/web/src/app/AppShell.tsx`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser-level verification of the exact dropdown interaction was not run in this session.
