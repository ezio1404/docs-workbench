# Ask Composer Grouped Toolbar Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Moved the Ask composer controls into one grouped toolbar inside the composer
  shell.
- Grouped Agent, Session, and New together, then Memory, Mode, and Behavior
  together.
- Kept the prompt textarea and Preview/Send actions in the same composer frame.

## Changed Files

- `apps/web/src/components/AskWorkspace.tsx` - composer toolbar grouping and
  textarea frame layout.
- `ai_docs/closeouts/2026-05-18-ask-composer-grouped-toolbar.md` - session
  closeout.

## Verification

- `pnpm --dir apps/web lint` - passed.

## Source Of Truth

- `apps/web/src/components/AskWorkspace.tsx`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser smoke was not run; this was verified with TypeScript and lint only.
