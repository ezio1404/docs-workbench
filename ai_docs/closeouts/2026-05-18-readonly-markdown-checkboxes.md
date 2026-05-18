# Readonly Markdown Checkboxes Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Added read-only Markdown task-list checkbox rendering for normal Markdown, Obsidian Markdown, and Docusaurus/frontmatter Markdown paths.
- Supported unchecked `- [ ]` items and checked `- [x]` / `- [X]` items as disabled checkbox controls.
- Kept the change inside the shared sanitized Markdown renderer so reader, compare, diff, and AI-rendered Markdown surfaces inherit the behavior.

## Changed Files

- `apps/web/src/lib/markdown/index.ts` - added a markdown-it core rule that recognizes task-list markers only at the start of list items, strips the marker text, emits disabled checkbox inputs, and allows the sanitized checkbox attributes.
- `apps/web/src/index.css` - added task-list item and checkbox styling.
- `ai_docs/closeouts/2026-05-18-readonly-markdown-checkboxes.md` - recorded this meaningful AI-assisted change.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm --dir apps/web run build` - passed with the existing Vite large-chunk warning.

## Source Of Truth

- `apps/web/src/lib/markdown/index.ts`
- `docs/3-dev/ai-documentation-policy.md`

## Remaining Risk

- Browser-level visual verification was not run in this session.
