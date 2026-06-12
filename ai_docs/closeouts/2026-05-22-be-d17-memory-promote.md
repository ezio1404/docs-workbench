# BE D-17 — Memory Promotion

Date: 2026-05-22
Phase: D-17
Status: Complete

## What changed

### `apps/api/docs_workbench_api/search_index.py`

**Schema version 1 → 2**: added `pinned INTEGER NOT NULL DEFAULT 0` column to
the `documents` table. The existing `_open_db` migration path drops and
recreates tables on version mismatch, so existing databases auto-upgrade.

**`pinned` semantics**:
- `pinned = 0` (default) — file was indexed by the regular vault scan
  (`_update_index`). Removed from the index automatically when the file
  disappears from the vault fingerprint.
- `pinned = 1` — file was indexed explicitly by `index_single_file`. Preserved
  across `_update_index` passes; the update sweep skips pinned rows in both its
  stale-detection query and its delete step.

**`_update_index` change**: changed `SELECT rel_path, mtime_ns, size FROM
documents` → `… WHERE pinned = 0`, and `DELETE FROM documents WHERE rel_path =
?` → `… AND pinned = 0`. Pinned files are invisible to the sweep.

**New public function `index_single_file(root, rel_path) → bool`**:
Opens the DB, deletes any existing entry for the path, calls `_index_file` (the
internal indexer), then sets `pinned = 1` and commits. Returns `False` if the
file doesn't exist, isn't a text document extension, or any exception is raised.

### `apps/api/docs_workbench_api/models.py`

New model `AIMemoryPromoteResult(path, memory_path, saved, indexed: bool)`.

### `apps/api/docs_workbench_api/main.py`

- Import `index_single_file` from `.search_index`.
- Import `AIMemoryPromoteResult` from `.models`.
- New route `POST /api/ai/memory/promote?vault_id=` (registered before
  `POST /api/ai/memory` so the `/promote` suffix routes correctly):
  - Accepts same body as `AIMemoryAppendRequest`.
  - Calls `append_memory_turn` to write `.airead/memory/<path>.chat.md`.
  - Calls `index_single_file(vault.root, memory_path)` to pin the file into the
    search index.
  - Returns `AIMemoryPromoteResult`.

### `apps/api/tests/test_memory_promote.py` (new, 7 tests)

- `test_promote_returns_saved_and_indexed` — happy path, both fields true.
- `test_promote_writes_memory_file` — memory file exists and contains the
  user prompt and assistant response.
- `test_promote_memory_appears_in_search` — promoted content's terms appear in
  `/api/search` results with a `.airead/memory/` path.
- `test_promote_memory_source_is_airead` — `source` field on search match is
  `.airead` (standard `source_for` behaviour for airead-rooted paths).
- `test_promote_idempotent_updates_index` — promoting twice doesn't error;
  second call also returns `indexed: true`.
- `test_promote_nonexistent_path_is_error` — 400 for missing source doc.
- `test_existing_memory_endpoint_still_works` — `POST /api/ai/memory` is
  unchanged and has no `indexed` field.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
221 passed in 7.94s
```

## Design decisions

**`pinned` flag vs separate table** — a single column is the minimal change.
A separate `pinned_files` table would be cleaner but adds schema surface for a
single feature; the flag is adequate and easily extended.

**Schema version bump** — bumping `SCHEMA_VERSION` 1→2 triggers `_open_db`'s
DROP + recreate path for any existing database. This is safe for the in-repo
vault because the search index is always rebuildable from the vault documents.

**Memory files parse as markdown** — `.chat.md` files have suffix `.md`, so
`parse_document_cached` handles them natively via the markdown parser. The
frontmatter (`doc:`, `created:`) appears in the title chunk; conversation turns
appear as body chunks.

**Source label `.airead`** — `source_for(".airead/memory/...")` returns
`.airead`. The FE can use this to visually distinguish memory hits from regular
document hits.

**Existing `POST /api/ai/memory` unchanged** — the auto-save path (used during
AI runs) does not index. Only explicit promotion goes into the search index.

## Next step

Phase G (security hardening) is the next substantial remaining item, or FE Phase
7 if the user wants to shift to frontend work.
