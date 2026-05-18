# Compare Selection Reducer Consolidation

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Problem

Compare selection state was split across `AppShell.tsx` effects and imperative
handlers. Folder sources, selected files, base source, and target filename could
briefly disagree during scan refresh, file choice, folder toggle, URL restore,
or limit changes.

## Changed Architecture

- `apps/web/src/features/compare/CompareProvider.tsx` now owns Compare selection
  invariants through intent-level reducer actions.
- `apps/web/src/app/AppShell.tsx` dispatches user intent and scan/restore events
  instead of directly setting individual selection fields.
- ADR-003 is accepted and records the architecture decision.
- `docs/2-architecture/system-design.md` now documents the Compare reducer as a
  frontend architecture decision.

## Implemented Actions

- scan refresh
- reader document focus
- source toggle
- base choice
- file choice
- reader-to-compare start
- compare success
- limit change with base preservation
- restore validation

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke` - passed; existing Vite large-chunk warning remains.

## Remaining Risk

- Browser-level verification of chip toggles, file dropdowns, URL restore, and
  limit changes still needs to be run against a live app.
