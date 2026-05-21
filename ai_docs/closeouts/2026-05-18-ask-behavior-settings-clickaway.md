# Ask Behavior Settings Clickaway Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Changed the Ask page Behavior settings control from an uncontrolled native
  details dropdown to a controlled shadcn-style Popover backed by Radix.
- Added Radix-owned outside pointer-click and Escape handling so the settings
  panel closes when focus moves away from it.
- Kept the existing assistant personalization settings and labels unchanged.

## Changed Files

- `apps/web/src/components/AskWorkspace.tsx` - owns the Ask page Behavior
  settings popover behavior.
- `apps/web/src/components/ui/popover.tsx` - reusable shadcn-style Radix
  Popover wrapper.
- `apps/web/package.json` - adds `@radix-ui/react-popover`.
- `pnpm-lock.yaml` - records the Radix Popover dependency tree.
- `ai_docs/closeouts/2026-05-18-ask-behavior-settings-clickaway.md` - session
  closeout.

## Verification

- `pnpm --dir apps/web lint` - passed.

## Source Of Truth

- `apps/web/src/components/AskWorkspace.tsx`
- `apps/web/src/components/ui/popover.tsx`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser smoke was not run; this was verified with TypeScript and lint only.
