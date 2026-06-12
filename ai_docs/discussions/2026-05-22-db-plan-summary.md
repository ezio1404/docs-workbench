# DB Plan Summary

Date: 2026-05-22
Source: `ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md`
Related: `BE-DB-FOUNDATION-PLAN.md`, `BE-PLAN.md`, `FE-PLAN.md`

---

## What the DB Plan is

A phased roadmap for the persistence layer. The core invariant: **the default install never requires a database server**. SQLite is the mandatory default tier; Postgres is an optional mirror enabled by a `[postgres]` extra.

---

## Two-tier store model

| Tier | Storage | When |
|---|---|---|
| Default | `.airead/index/search.sqlite3`, `.airead/jobs/jobs.sqlite3`, JSON sidecars | Always |
| Optional | Postgres + pgvector | `DOCSWB_SEARCH_BACKEND=pgvector`, `[postgres]` installed |

The two tiers agree on **semantics**, not storage. The `SearchBackend` protocol hides the difference behind one Python API. Raw files stay on disk in both tiers.

---

## Phase ladder

### Phase 1 — Search-4: durable SQLite FTS5 (= BE P0.2)

The joint BE/DB precondition. Nothing else starts until this ships.

- Replace `WHERE text LIKE ?` with `MATCH` against the FTS5 table.
- Move from `:memory:` to `<vault>/.airead/index/search.sqlite3`.
- Switch tokenizer from `trigram` to `porter unicode61`; keep a secondary trigram table for path prefix matching.
- Expose `bm25(chunks_fts)` as the rank column on every search result.
- Replace `@lru_cache(maxsize=32)` full-rebuild with **incremental row updates**: compare each row's `(mtime_ns, size)` on scan; delete + reinsert changed rows only; full rebuild only on schema-version bump.

Exit gate: search uses `MATCH` + `bm25()`; durable at `.airead/index/search.sqlite3`; incremental update on file change; `LIKE` path deleted.

### Phase 2 — Document versioning (correctness gate)

Required before FE Phase 8 optimistic UI can ship.

- Compute `version_token = sha256(mtime_ns || size || parser_name || parser_version)[:16]` on every document the API returns.
- Stamp it in `ETag` header + body field on document read, annotation, bookmark, citation responses.
- Every content mutation carries the token; server returns `409 Conflict` on mismatch.
- Back-stamp existing `.airead/annotations/` and `.airead/bookmarks/` JSON records.

Exit gate: every content mutation fails closed on version mismatch; FE Phase 8 gate cleared.

### Phase 3 — Optional Postgres + pgvector mirror

Only after Phase 1 ships and SQLite is the proven bottleneck.

- `apps/api/docs_workbench_api/db/` — SQLAlchemy 2 ORM models + Alembic migrations.
- `PgVectorBackend` against `document_chunks` with `ts_rank_cd` + `embedding <=> :query_vec`.
- One-shot `POST /api/admin/migrate-to-postgres` with row-count diff validation.
- `DOCSWB_SEARCH_BACKEND=pgvector` switches the backend; SQLite remains authoritative until proven.

Exit gate: top-K overlap > 0.8 between PgVectorBackend and SQLiteFtsBackend on a fixed corpus.

### Phase 4 — Optional Celery + Redis worker tier

Only after Phase 3. Moves extraction jobs from `ProcessPoolExecutor` to Celery tasks under `[celery]` extra. Default tier unaffected.

---

## Canonical schema (shared semantics across tiers)

| Table | Key fields | Default-tier equivalent |
|---|---|---|
| `vaults` | `id`, `root_path` | Implicit; `vault_tokens.py` token = vault_id |
| `documents` | `(vault_id, path)`, `checksum`, `current_version_id` | Derived live from vault scan |
| `document_versions` | `(document_id, fingerprint, parser_name, parser_version)`, `parse_status`, `indexed_status` | `(mtime_ns, size, parser_name, parser_version)` as sidecar cache key |
| `document_chunks` | `chunk_index`, `section_path`, `heading`, `text`, `search_vector` (generated), `embedding` (optional) | `.airead/index/search.sqlite3` chunks table + `chunks_fts` FTS5 |
| `annotations` | `document_version_id`, `anchor` (jsonb), `quote`, `note`, `color`, `tags` | `.airead/annotations/` JSON with `document_version` field |
| `bookmarks` | `document_version_id`, `page`, `line`, `label` | `.airead/bookmarks/` JSON |
| `ai_sessions` + `ai_messages` + `ai_runs` + `ai_run_events` | run state machine, SSE event log | `.airead/sessions/` JSON + `runs/<run_id>.jsonl` |
| `ai_memory` | `(vault_id, document_id, key)`, `source` | `ai_memory.py` JSON |
| `jobs` | status machine: `created → queued → running → succeeded / failed / dead` | `.airead/jobs/jobs.sqlite3` |
| `entities` (optional) | `kind`, `canonical`, `aliases` | `.airead/index/entities.sqlite3` |

---

## SearchBackend protocol

```python
class SearchBackend(Protocol):
    def index_chunks(self, chunks: Iterable[Chunk]) -> None: ...
    def search(self, query: str, scope: SourceSet, limit: int) -> list[SearchMatch]: ...
    def retrieve(self, query: str, scope: SourceSet, limit: int) -> list[Citation]: ...
    def invalidate(self, paths: Iterable[str]) -> None: ...
```

Three implementations:
1. `SQLiteFtsBackend` — default, required.
2. `SQLiteVecBackend` — adds `chunks_vec` virtual table; opt-in with `[sqlite-vec]`.
3. `PgVectorBackend` — Postgres; opt-in with `[postgres]`. Gated behind Phase 1 shipping first.

---

## Cache key / fingerprint policy (§8)

| Mode | Key | When to use |
|---|---|---|
| Default | `(rel_path, mtime_ns, size)` | Linux native FS with nanosecond mtime |
| Extended (Phase 1 default) | `(rel_path, mtime_ns, size, xxhash_partial)` | WSL2/NTFS (1s mtime granularity), git checkout resets |
| Content hash | `(rel_path, content_hash_full)` | Opt-in; slow on multi-GB vaults |

`xxhash_partial = xxhash(first_64KB || last_64KB)`. Cost: ~6µs per file (disk I/O bound, not hash bound). Catches same-mtime edits and git checkout with content-changed files.

---

## Migration path (default → Postgres)

```
1. uv pip install -e 'apps/api[postgres,embeddings,sqlite-vec]'
2. docker run postgres+pgvector image
3. POST /api/admin/migrate-to-postgres  (row-count diff validated)
4. set DOCSWB_SEARCH_BACKEND=pgvector
5. verify /api/search parity
6. revert: switch back to sqlite-fts; .airead/index/search.sqlite3 stays authoritative
```

Reverse migration (Postgres → default) is a deliberate manual export, not an automated rollback.

---

## Key risks

| Risk | Mitigation |
|---|---|
| Search-4 ships as "just rebuild durably" without `MATCH` | Exit gate explicitly requires `MATCH` + `bm25` + incremental update; LIKE path must be deleted |
| Postgres ships before SQLite is the bottleneck | Phase 3 gated behind Phase 1 AND a documented bottleneck |
| `mtime`-equal files cached wrong (WSL2/NTFS) | Default to `(mtime_ns, size, xxhash_partial)`; document bug if user opts out |
| Schema drift between default and Postgres tier | One canonical `db/models.py`; SQLite schema generated from same source |
| Migration loses data | Row-count diff + sample-row hash validation in `migrate-to-postgres` |
| Document version field plumbed but FE ignores it | FE Phase 8 waits for Phase 2 exit gate |

---

## Dependencies

- DB Phase 1 ↔ BE Phase 0 P0.2 (same work item).
- DB Phase 2 → FE Phase 8 (optimistic UI) + BE Phase B-6 (citation API).
- DB Phase 3 → BE Phase B-9 (PgVectorBackend).
- DB Phase 4 → BE Phase A-5 (Celery worker tier).
