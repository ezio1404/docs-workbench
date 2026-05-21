# Search Pagination Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Added backend and frontend pagination for Search so broad queries such as
  `and` do not send and render thousands of matches at once.
- Kept the existing `SearchMatch` item shape intact for reader highlight and
  open-result behavior.
- Added server-side scope and filter parameters for current document, current
  folder, saved set, source, extension, and match kind.

## Changed Files

- `apps/api/docs_workbench_api/models.py` - added `SearchResultPage`.
- `apps/api/docs_workbench_api/search_index.py` - added paged search,
  total-count reporting, and indexed metadata filters.
- `apps/api/docs_workbench_api/main.py` - changed `/api/search` to return a
  paged response with `limit` and `offset`.
- `apps/api/docs_workbench_api/vault.py` - exposed `Vault.search_page()`.
- `apps/api/tests/test_vault.py` - covered paged results and document scope.
- `apps/web/src/features/search/SearchProvider.tsx` - stores page metadata,
  page size, and Search filters.
- `apps/web/src/lib/api.ts` and `apps/web/src/lib/generated/api-types.ts` -
  updated the typed client contract.
- `apps/web/src/app/AppShell.tsx` - sends paged Search requests and reruns
  Reader-to-Search handoffs against current-document scope.
- `apps/web/src/components/SearchWorkspace.tsx` - renders current-page results
  plus page size and previous/next controls.
- `docs/2-architecture/api-contracts.md` and
  `docs/2-architecture/data-models.md` - document the paged Search contract.

## Verification

- `uv run pytest apps/api/tests/test_vault.py -q` - passed.
- `uv run pytest apps/api/tests -q` - passed.
- `pnpm --dir apps/web test` - passed.
- `pnpm --dir apps/web lint` - passed.
- `pnpm --dir apps/web build` - passed; existing Vite large chunk warning
  remains.

## Source Of Truth

- `docs/2-architecture/api-contracts.md`
- `docs/2-architecture/data-models.md`

## Remaining Risk

- Backend search still ranks the filtered match set before slicing. This fixes
  the browser payload/render lag first; deeper Search-4 work should still move
  toward the durable real-FTS retrieval path.
