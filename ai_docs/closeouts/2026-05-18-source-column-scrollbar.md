# Source Column Scrollbar Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Matched the left Sources column scrollbar styling to the middle reader pane.
- Kept pane sizing, reader focus behavior, and source tree layout unchanged.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - added the existing `reader-main-scroll` scrollbar class to the left Sources column.

## Verification

- `pnpm --dir apps/web run lint` - passed.

## Source Of Truth

- `apps/web/src/app/AppShell.tsx`
- `apps/web/src/index.css`

## Remaining Risk

- Browser visual smoke was not run in this pass.
