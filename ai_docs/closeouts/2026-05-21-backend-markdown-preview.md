# Backend Markdown Preview Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Added an additive backend-rendered Markdown preview path for `/api/read`.
- Kept the raw Markdown response contract intact and left the frontend
  Markdown renderer as the fallback.
- Did not add `/api/read-bundle` or change compare/chat rendering.

## Changed Files

- `apps/api/docs_workbench_api/markdown_preview.py` - startup-warmed persistent
  Node worker bridge, rendered HTML cache, context-key matching, and fallback
  behavior.
- `apps/web/scripts/markdown-render-worker.mjs` - JSON-line worker that imports
  the existing frontend Markdown renderer.
- `apps/api/docs_workbench_api/main.py` - adds backend preview rendering to
  `/api/read` and records preview timing in `Server-Timing`.
- `apps/api/docs_workbench_api/models.py` and
  `apps/web/src/lib/generated/api-types.ts` - add optional rendered preview
  fields.
- `apps/web/src/lib/markdown/index.ts` - makes the renderer Node-importable
  while preserving browser sanitization.
- `apps/web/src/features/reader-cache/renderedMarkdownCache.ts` and
  `apps/web/src/components/ReaderWorkspace.tsx` - consume backend HTML when its
  context key matches and report `markdown_render_ms` with reason `backend`.
- `apps/api/tests/test_assets_api.py` - covers `/api/read` rendered preview
  output, internal links, asset URLs, and timing header presence.
- `docs/context/current.md` - records the current architecture and verification
  state.

## Verification

- `node --check apps/web/scripts/markdown-render-worker.mjs` - passed.
- `python -m py_compile apps/api/docs_workbench_api/markdown_preview.py apps/api/docs_workbench_api/main.py apps/api/docs_workbench_api/models.py` - passed.
- `uv run pytest apps/api/tests` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm --filter @docs-workbench/web build` - passed with the existing large
  chunk warning.
- Live localhost API check against
  `/home/ejanton/personal/projects/finance-suite/ai_docs` - passed; startup-warmed
  `README.md` render returned `backend-render` at `read;dur=13.62`, followed by
  `backend-cache` at `read;dur=3.91`.
- `git diff --check` - passed.

## Source Of Truth

- `docs/context/current.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`

## Remaining Risk

- Browser DOM insertion, layout, paint, and highlight repaint still happen on
  the frontend, so this removes Markdown parse/sanitize work from the click path
  but does not eliminate all large-document render cost.
- The Node worker relies on the current Node runtime's TypeScript type stripping
  for importing `apps/web/src/lib/markdown/index.ts`.
