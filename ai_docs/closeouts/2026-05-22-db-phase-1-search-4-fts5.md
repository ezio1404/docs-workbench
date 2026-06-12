# DB Phase 1 — Search-4: Durable SQLite FTS5

Date: 2026-05-22
Phase: DB Phase 1 / BE P0.2
Status: Complete

## What changed

Rewrote `apps/api/docs_workbench_api/search_index.py` from scratch.

**Removed:**
- `build_search_index` with `@lru_cache(maxsize=32)` full-rebuild approach
- `clear_search_index_cache`
- `_escape_like` and all `WHERE text LIKE ?` query paths
- In-memory `:memory:` SQLite database
- `match_score` and `ScanFingerprint` imports

**Added:**
- Durable store at `<vault>/.airead/index/search.sqlite3` (`WAL` mode, `PRAGMA foreign_keys=ON`)
- `SCHEMA_VERSION = 1` via `PRAGMA user_version`; schema migration drops and recreates on version bump
- `documents` table: `(rel_path PK, mtime_ns, size)`
- `chunks` table: one row per line + one title row per document, with `(rel_path FK CASCADE, chunk_index, line, heading, heading_slug, heading_line, text, source, extension, folder, match_kind)`
- `chunks_fts` FTS5 virtual table: external content (`content='chunks', content_rowid='id'`), `porter unicode61` tokenizer, **indexes only the `text` column** (not `heading`)
- Three FTS5 content-sync triggers: `chunks_fts_ai`, `chunks_fts_ad`, `chunks_fts_au`
- `_update_index`: incremental — compare each file's `(mtime_ns, size)` against stored values; delete+reinsert changed files only; full rebuild only on schema-version bump
- `_fts5_phrase(needle)`: wraps query in double-quotes to prevent FTS5 operator interpretation
- `_SCORE_EXPR`: `CASE match_kind WHEN 'title' THEN 300 WHEN 'heading' THEN 200 ELSE 100 END + CAST(MIN(CAST(-bm25(chunks_fts)*10 AS INTEGER), 99) AS INTEGER)`
- `SearchIndex.search_page`: paginated MATCH query with optional filters (scope_path, scope_folder, paths, source, extension, match_kind)
- `get_search_index(root)`: opens/creates DB, runs incremental update, returns `SearchIndex`
- `search_vault` and `search_vault_page` thin wrappers

`vault.py`: updated `Vault.scan()` to call `get_search_index(self.root)` instead of `build_search_index`.

`tests/test_vault.py`: replaced `test_search_index_is_keyed_by_scan_fingerprint` with `test_search_index_incremental_update` (add file → find it; modify file → lose match; re-add content → find it; delete file → confirm removed branch clears FTS5). Adjusted `test_search_returns_ranked_result_payloads` to not assert on bm25-variable body row ordering.

## Why

DB-PLAN.md Phase 1 / BE-PLAN.md P0.2. Exit gate: search uses MATCH + bm25(); durable at `.airead/index/search.sqlite3`; incremental update on file change; LIKE path deleted.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
108 passed in 3.15s
```

All 108 tests pass including the new incremental-update test covering: add, modify, re-add, and delete branches of `_update_index`.

## Deviation from DB-PLAN §8: xxhash_partial not implemented

DB-PLAN §8 specifies Phase 1 default fingerprint key = `(rel_path, mtime_ns, size, xxhash_partial)` where `xxhash_partial = xxhash(first_64KB || last_64KB)`. This implementation uses only `(rel_path, mtime_ns, size)`.

**Rationale for deferral:**
- The Phase 1 exit gate does not list xxhash as a requirement.
- xxhash adds a new dependency (`xxhash` Python package) not currently in `pyproject.toml`.
- The risk (same-mtime edit not detected) is real on WSL2/NTFS (1s mtime granularity) but low in practice — a same-second edit to a doc file without a size change is unlikely in normal usage.
- The incremental update still catches all edits that change file size (the common case) and all mtime-advancing edits on native Linux FS.

**Follow-up:** Add `xxhash` to `[project.optional-dependencies]` or make it a default dependency, then extend `scan_fingerprint` and `_update_index` to include `xxhash_partial` in the fingerprint key. Track as Phase 1.1 or a standalone ticket.

## Performance note (not in exit gate)

Every `get_search_index()` call opens a new SQLite connection and runs `scan_fingerprint()` (stat() on every file in the vault). The old LRU cache short-circuited when the fingerprint was unchanged. For large vaults this will be noticeable. Mitigation: cache the `SearchIndex` per vault root and invalidate on detected change. Track as Phase 1.1.

## Next step

DB Phase 2 — Document versioning: `version_token`, `ETag` header, `409 Conflict` on mutation mismatch.
