# Closeout — BE/DB Phase 1.2 Indexing Status Read Model

Date: 2026-06-19
Workstream: `ai_docs/_ONGOING/upgrade-plan` — BE/DB foundation track, Phase 1.2.
Depends on: P0.2 durable Search-4 SQLite FTS5 (closed 2026-05-22).

## Goal

Give FE a `/indexing` status page over the durable Search-4 index — indexed
count, last build time, current fingerprint, durability — without enqueuing
extraction or rebuilding anything.

## What changed (server-only, additive)

- **`search_index.py`** — `index_status(root) -> IndexingStatus`, **read-only**.
  It deliberately does NOT use `_open_db` (which drops/recreates the schema on a
  version mismatch) and does NOT call `_update_index`, so reading status never
  rebuilds the index. Opens the db with a plain `sqlite3.connect`, checks
  `PRAGMA user_version`, and on a match reads `COUNT(*)` + the pinned-0 rows.
  `stale` = current scan-tracked text docs ≠ indexed (pinned-0) set;
  `last_built_at` = `search.sqlite3` mtime (ISO/UTC). Missing db → `durable=False`;
  schema mismatch / corrupt → `durable=True, stale=True` (needs rebuild). Also
  extracted `_current_text_docs()` and reused it in `_update_index` (one source
  for the text-doc scan filter).
- **`models.py`** — `IndexingStatus` (durable, indexed_count, document_count,
  stale, last_built_at, fingerprint, schema_version).
- **`main.py`** — `GET /api/indexing` → `IndexingStatus`. Extracted
  `vault_fingerprint_digest()` so `/api/indexing` and `/api/fingerprint` share one
  digest formula (the two endpoints report the same `fingerprint` for the same
  state); `/api/fingerprint` refactored onto it (no behavior change).

## Verification

- New `apps/api/tests/test_indexing_status.py` (8 tests): healthy / missing /
  stale at function + HTTP level, a "status read does not rebuild" guard, and a
  fingerprint-matches-`/api/fingerprint` check.
- Full suite: **461 passed** (was 453; +8). No existing route behavior changed.

## Decisions / notes

- `index_status` is intentionally side-effect-free. A status endpoint that
  rebuilt the index on read would hide staleness and do slow work on a GET; the
  rebuild stays where it belongs (`get_search_index` on search).
- `indexed_count` = total `documents` rows; `stale` compares only the pinned-0
  (scan-tracked) subset, so AI-memory/pinned sidecar rows don't register as
  staleness. For a normal vault (no pins) `indexed_count == document_count` when
  healthy.
- `fingerprint` reuses the `/api/fingerprint` reader-resource digest (not just
  text docs) so FE can correlate the two endpoints.

## Handoff / next

Phase 1.3 — health/readiness. `GET /api/health` and `GET /api/ready` already
exist; the remaining gate is the adversarial-review item: `docs-workbench-preview`
must route `/api/*` to the FastAPI backend (via `VITE_API_BASE_URL` at build, a
preview proxy, or starting the API alongside `vite preview`) so smoke
scan/read/search work against the preview origin without manual API startup.
That's a launcher/build-config change, not a one-liner — its own slice. After
1.3, FE Phase 7 reopens for `/indexing` and `/documents/$id`.
