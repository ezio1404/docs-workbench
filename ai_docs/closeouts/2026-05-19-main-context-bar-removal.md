# Main Context Bar Removal Closeout

Date: 2026-05-19 (Asia/Manila)
Status: Complete

## Scope

- Removed the global Context strip from the main app shell/header.
- Kept the Ask page and AI Chat context summaries in place.
- Did not change AI context packing, current-subject state, or handoff behavior.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - removed the `SubjectContextBar` import and header render.

## Verification

- `pnpm --dir apps/web test` - passed.
- `pnpm --dir apps/web run lint:lines` - passed.

## Source Of Truth

- `apps/web/src/app/AppShell.tsx`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- No browser screenshot pass was run; verification was limited to TypeScript and the repo's frontend line-budget check.
