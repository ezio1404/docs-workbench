# Source Column Sources Only Toggle Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Added a compact Tree/Sources pill control to the left Sources column.
- Kept the existing source/folder/file tree as the default view.
- Added a Sources view that lets the user select source folders as a filter.
- Updated the tree view so it only renders selected source folders when a source filter is active.
- Left scan behavior, reader state persistence, compare state, and backend APIs out of scope.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - adds local sidebar display mode, source filter state, and filtered tree rendering.
- `ai_docs/closeouts/2026-05-18-source-column-sources-only-toggle.md` - records this AI-assisted session.

## Verification

- `pnpm --dir apps/web run lint` - passed three times across the initial change and follow-up filter adjustment.
- `curl -fsS http://127.0.0.1:5173` - passed; existing Vite dev server responded.
- `curl -fsS http://127.0.0.1:8787/docs` - passed; existing API server responded.

## Source Of Truth

- `docs/1-product/ai-docs-reader-docusaurus-prd.md` - left column remains source-first navigation.
- `docs/2-architecture/system-design.md` - scan flow still renders sources and nested folders in the left column.

## Remaining Risk

- Browser visual smoke was left to the user by request.
