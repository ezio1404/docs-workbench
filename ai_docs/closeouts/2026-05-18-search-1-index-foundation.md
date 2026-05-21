# Search 1 Index Foundation Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Accepted Search-1 from the dimension roadmap.
- Added a SQLite FTS5 search index keyed by `(vault root, scan_fingerprint)`.
- Warmed the search index during `Vault.scan()` so the first user search after
  a scan does not rebuild the index on the search request.
- Preserved the existing `SearchMatch` response contract: ranked title,
  heading, and body matches with snippets, highlights, heading context, and
  `.airead` / view-only exclusions.

## Changed Files

- `apps/api/docs_workbench_api/search_index.py` - new in-memory FTS5 index,
  fingerprint-keyed cache, search query, and cache clear helper.
- `apps/api/docs_workbench_api/vault.py` - `Vault.scan()` warms the FTS5 index;
  `Vault.search()` delegates to the indexed search path.
- `apps/api/tests/test_vault.py` - added a fingerprint-keyed cache test and
  kept the existing search contract tests green.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - Search-1 marked
  complete with closeout evidence.
- `NOW.md`, `CHANGELOG.md`, `docs/context/current.md` - current state and
  release notes updated.

## Verification

- `python -c "import sqlite3; con=sqlite3.connect(':memory:'); con.execute('CREATE VIRTUAL TABLE docs USING fts5(path, body)'); print('fts5 ok')"` - passed; local SQLite has FTS5.
- `uv run pytest apps/api/tests/test_vault.py -k search` - passed; 5 search
  tests.
- `uv run pytest apps/api/tests` - passed; 106 tests.
- 10k-file local check after scan/index warmup - passed; first search after
  scan returned 1 hit in `158.5 ms` for `rare-index-needle`.
- `git diff --check` - passed.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the roadmap.
- `apps/api/docs_workbench_api/search_index.py` is the indexed lexical search
  implementation.

## Remaining Risk

- The full Search dimension acceptance signal is not complete yet: `semantic:`
  queries, PDF sidecar hits, and sub-100 ms 10k-file target remain future
  Search phases.
- Scan now warms the index synchronously. In the 10k-file local check,
  scan-plus-index took `2137.9 ms`; a background indexer remains future work.
- Search-2 result quality, Search-3 scope chips, Search-4 sidecar coverage,
  Search-5 hybrid search, and Search-6 search memory are still open.
