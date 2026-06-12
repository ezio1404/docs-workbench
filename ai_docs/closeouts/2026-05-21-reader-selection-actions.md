# Reader Selection Actions Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Restored normal browser text selection in the reader: selecting text no longer opens the action menu by itself.
- Kept the reader actions on the right-click/context-menu path for comment, bookmark, search, and ask.
- Preserved the selected-text data silently after drag selection so right-click actions can still open if the browser collapses the native selection before `contextmenu` runs.
- Made fresh selected text take priority over saved-mark right-click details, so selected text inside an existing annotation/bookmark can still open the selected-text action buttons.
- Out of scope: new committed tests.

## Changed Files

- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` - keeps left-button selection passive, captures the last drag selection as right-click fallback data, opens selected-text actions from right-click, prioritizes fresh selected text over saved-mark menus, and keeps the same handling available on Markdown and plain text reader surfaces.
- `ai_docs/closeouts/2026-05-21-reader-selection-actions.md` - records this focused fix.

## Verification

- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm run smoke` - passed.
- `FIXTURE_PATH=/tmp/docs-workbench-selection-smoke-fresh-2 node /tmp/docs-workbench-reader-interactions-check.mjs` - passed against a fresh temporary fixture; verified internal link navigation plus selected-text annotation and bookmark creation.
- New committed tests skipped by request.

## Source Of Truth

- Reader implementation: `apps/web/src/components/reader/ReaderDocumentSurface.tsx`.
- Reference case study: `ai_docs/case-studies/2026-05-16-reader-highlight-selection-activation-case-study.md`.
- AI documentation policy: `docs/3-dev/ai-documentation-policy.md`.

## Remaining Risk

- Manual user smoke is still useful for real pointer feel, but automated repo smoke and CDP reader interaction smoke passed.
