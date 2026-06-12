# Header Folder Workspace Row Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Combined the saved folder tabs and workspace page tabs into one header row.
- Placed `Reader`, `Compare`, `Search`, and `Ask` first with a fixed 40% row share when saved folders exist.
- Left saved folders to consume the remaining row width with horizontal overflow controls.
- Kept mobile behavior stacked so the controls do not squeeze into unreadable widths.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - moved workspace page tabs into the same header band as saved folders and swapped their row order.
- `ai_docs/closeouts/2026-05-18-header-folder-workspace-row.md` - session closeout.

## Verification

- `pnpm --dir apps/web run lint` - passed.

## Source Of Truth

- `apps/web/src/app/AppShell.tsx`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser visual smoke was not run in this turn; the change was checked by TypeScript/lint only.
