# DB Plan — Local-first SQLite FTS5 first, optional Postgres + pgvector mirror

Status: planning artifact. No schema change implied. Synthesis of cgp_5 (data-model rigor), cgp_6 (Postgres+pgvector RAG path), cgp_7 (hybrid local-first synthesis).

Current execution note (2026-05-21): start from
`BE-DB-FOUNDATION-PLAN.md` before implementing the broader schema roadmap. New
product features and optional database tiers remain separate phases after the
foundation gates pass. The default-vs-optional boundary (SQLite default,
Postgres + pgvector as an optional read-only mirror, never the source of truth)
is fixed by
[`ADR-011 — Backend / DB Foundation Boundary`](../../../docs/2-architecture/adr/011-backend-foundation-boundary.md).

## 1. Goals and non-goals

### 1.1 Goals

1. Preserve the local-first invariant from `docs/1-product/prd.md`: the **default install does not require a database server**.
2. Land the **Search-4** durable on-disk SQLite FTS5 `MATCH` + `bm25()` path at `.airead/index/search.sqlite3` so the rest of BE Phase B has a real backend to build on (cgp_7 §B-7).
3. Keep `.airead/` JSON sidecars as the durable home for annotations, bookmarks, AI sessions, memory, and the job ledger in the **default tier**. Postgres is a *mirror*, not a replacement (cgp_7 §"Current vs Proposed").
4. Define the **canonical schema model** so the optional Postgres mode and the default sidecar layout agree on table/field semantics (cgp_5 §"The 'no gaps' checklist"; cgp_6 §"Tables I would create"; cgp_7 §H-30 versioning).
5. Add **document versioning** as the durable correctness gate so optimistic UI is safe to enable later (cgp_1 §"Optimistic UI correctness"; cgp_5 §"Mutation safety"; cgp_7 §A-4).
6. Define the **`SearchBackend` protocol contract** so the SQLite default and the optional Postgres backend share one API (cgp_7 §B-9).
7. Define a **migration path** that can promote a `.airead/`-backed vault into Postgres without rewriting application code.

### 1.2 Non-goals

- No Postgres at the default tier.
- No Elasticsearch / OpenSearch / Qdrant / Pinecone / Milvus. Postgres + pgvector is the only optional vector store (cgp_5 §"What I would explicitly not add on day one"; cgp_6 §"Database choice").
- No Redis / Valkey in the default tier. Redis only when `[celery]` mode is engaged.
- No ORM in the default tier — the SQLite FTS5 path is small and stays plain `sqlite3` / `aiosqlite`. ORM (SQLAlchemy 2 + Alembic) is only loaded when `[postgres]` is installed.
- No "store raw PDFs/DOCX/XLSX in the database." Raw bytes stay on disk; only metadata + extracted text + indexes live in the DB (cgp_3, cgp_4, cgp_5, cgp_6 all agree).
- No mandatory document versioning at the default tier — the version field is preserved through the schema but its enforcement is opt-in until Postgres is the backing store.

## 2. Current state (verified 2026-05-19)

- No database in the working tree. Persistence is `.airead/` sidecars and JSON files at the vault root.
- `apps/api/docs_workbench_api/search_index.py` builds an in-memory FTS5 *virtual table* with `tokenize='trigram'` but queries it with `WHERE text LIKE ?` (lines 71-78). Storage is `sqlite3.connect(':memory:')` (line 91) cached via `@lru_cache(maxsize=32)` on `(root, ScanFingerprint)`. Any file's `(mtime_ns, size)` change rebuilds the whole index.
- `apps/api/docs_workbench_api/vault.py` produces `ScanFingerprint` (the per-vault hash of `(rel_path, mtime_ns, size)` tuples) at lines 386-400. Every cache key, including parse cache and search cache, depends on this fingerprint.
- `annotations.py`, `bookmarks.py`, `ai_sessions.py`, `ai_memory.py`, `path_registry.py`, `vault_tokens.py` write JSON files under `.airead/` (per cgp_7 §"Where the backend is today"). No relational integrity today.

## 3. Two-tier store model

```text
Default tier (local-first, no server):
  .airead/index/search.sqlite3           ← Phase 1 (Search-4)
  .airead/index/entities.sqlite3         ← optional (BE D-18)
  .airead/cache/<source>.extracted.md    ← BE A-4 sidecar cache
  .airead/cache/<source>.docling.json    ← BE A-1 structured artifact
  .airead/jobs/jobs.sqlite3              ← BE A-5 job ledger
  .airead/annotations/                   ← existing JSON sidecars
  .airead/bookmarks/                     ← existing JSON sidecars
  .airead/sessions/                      ← existing JSON
  .airead/memory/                        ← existing chat.md
  .airead/log/                           ← BE F-24 ring buffer

Optional tier ([postgres] extra):
  Postgres database (single logical DB per deployment; vaults are rows, not separate DBs).
  Connection string DOCSWB_DATABASE_URL=postgresql+psycopg://...
  Extensions:
    - pg_trgm
    - pgvector (optional, only with [embeddings])
  Tables: § 4 below.
  Migrations: Alembic, lives in apps/api/docs_workbench_api/db/migrations/.
  Storage: raw files stay on disk; Postgres only stores rows.
```

The two tiers agree on **semantics**, not **storage**. Anything that exists in Postgres has an equivalent in `.airead/`; the `SearchBackend` protocol (§5) hides the difference behind one Python API.

## 4. Canonical schema model

Field semantics are shared across the two tiers. Postgres column types are listed; the `.airead/` equivalent shape is the JSON form of the same fields.

### 4.1 `vaults`

```sql
CREATE TABLE vaults (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  root_path     text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
```

Default tier: implicit. A single vault is identified by its `root_path`; the `vault_tokens.py` token doubles as `vault_id` for path scoping.

### 4.2 `documents`

```sql
CREATE TABLE documents (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id           uuid NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  path               text NOT NULL,
  mime_type          text NOT NULL,
  size_bytes         bigint NOT NULL,
  checksum           text,           -- xxhash of (first_64KB || last_64KB) — Open Q 6
  current_version_id uuid REFERENCES document_versions(id) DEFERRABLE INITIALLY DEFERRED,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vault_id, path)
);
CREATE INDEX documents_vault_id_idx ON documents(vault_id);
CREATE INDEX documents_path_trgm_idx ON documents USING gin (path gin_trgm_ops);
```

Default tier: derived live from `vault.scan(...)`. The `(vault_id, path)` pair is the identity key; `current_version_id` is null in the default tier.

### 4.3 `document_versions`

This is the table cgp_5 §"Mutation safety" and cgp_7 §A-4 both pin as required for correctness.

```sql
CREATE TABLE document_versions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  fingerprint         text NOT NULL,  -- (mtime_ns, size) tuple serialized, or content hash
  content_hash        text,           -- xxhash of full file; populated lazily
  parser_name         text NOT NULL,
  parser_version      text NOT NULL,
  parse_status        text NOT NULL CHECK (parse_status IN
                        ('pending','running','succeeded','failed')),
  indexed_status      text NOT NULL CHECK (indexed_status IN
                        ('pending','running','succeeded','failed','stale')),
  parser_metadata     jsonb,           -- Docling structured output goes here
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, fingerprint, parser_name, parser_version)
);
CREATE INDEX document_versions_doc_idx ON document_versions(document_id);
CREATE INDEX document_versions_indexed_idx ON document_versions(indexed_status);
```

Default tier: the version identity is `(mtime_ns, size, parser_name, parser_version)` and lives in the sidecar cache key (BE A-4). The `document_versions` row is *implicit*; the FE receives a stable `version_token` (computed as `sha256(mtime_ns || size || parser_name || parser_version)[:16]`) and uses it as the version guard.

### 4.4 `document_chunks`

```sql
CREATE TABLE document_chunks (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_version_id  uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  chunk_index          int  NOT NULL,
  page_start           int,
  page_end             int,
  section_path         text,            -- e.g. "Chapter 2 > 2.1 > 2.1.3"
  heading              text,
  text                 text NOT NULL,
  markdown             text,
  token_count          int,
  source_ref           jsonb,           -- {parser:"docling", offsets:[...], engine:"docling"|"rapidocr"}
  search_vector        tsvector
                       GENERATED ALWAYS AS (
                         setweight(to_tsvector('english', coalesce(heading,'')), 'A') ||
                         setweight(to_tsvector('english', coalesce(text,'')), 'B')
                       ) STORED,
  embedding            vector(384),     -- only when [embeddings] + [pgvector] installed
  created_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_version_id, chunk_index)
);
CREATE INDEX document_chunks_fts_idx ON document_chunks USING gin (search_vector);
CREATE INDEX document_chunks_trgm_idx ON document_chunks USING gin (text gin_trgm_ops);
CREATE INDEX document_chunks_section_idx ON document_chunks(section_path);
-- pgvector index added only when embeddings are present:
-- CREATE INDEX document_chunks_embedding_idx ON document_chunks
--   USING hnsw (embedding vector_cosine_ops);
```

Default tier: `.airead/index/search.sqlite3` stores the equivalent rows. The schema is:

```sql
-- Default tier SQLite schema for .airead/index/search.sqlite3
CREATE TABLE documents (
  rel_path     TEXT PRIMARY KEY,
  mtime_ns     INTEGER NOT NULL,
  size         INTEGER NOT NULL,
  mime_type    TEXT,
  parser_name  TEXT,
  parser_ver   TEXT
);

CREATE TABLE chunks (
  id                 INTEGER PRIMARY KEY,
  rel_path           TEXT NOT NULL REFERENCES documents(rel_path) ON DELETE CASCADE,
  chunk_index        INTEGER NOT NULL,
  page_start         INTEGER,
  page_end           INTEGER,
  line_start         INTEGER,
  line_end           INTEGER,
  section_path       TEXT,
  heading            TEXT,
  text               TEXT NOT NULL,
  source_ref         TEXT,                  -- JSON
  parser_engine      TEXT NOT NULL,
  parser_confidence  REAL,                  -- 0..1; null when N/A
  UNIQUE (rel_path, chunk_index)
);

CREATE VIRTUAL TABLE chunks_fts USING fts5(
  heading, text,
  content='chunks',
  content_rowid='id',
  tokenize='porter unicode61'
);

-- Triggers keep chunks_fts in sync with chunks; standard FTS5 contentless pattern.
```

Optional embeddings table for the default tier (only when `[sqlite-vec]` is installed):

```sql
CREATE VIRTUAL TABLE chunks_vec USING vec0(
  chunk_id INTEGER PRIMARY KEY,
  embedding FLOAT[384]
);
```

### 4.5 `annotations`

```sql
CREATE TABLE annotations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  document_version_id uuid NOT NULL REFERENCES document_versions(id),
  anchor              jsonb NOT NULL,    -- {kind:"line", start:.., end:..} or {kind:"page", ...}
  quote               text,
  note                text,
  color               text,
  tags                text[],
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX annotations_doc_idx ON annotations(document_id);
CREATE INDEX annotations_doc_ver_idx ON annotations(document_version_id);
CREATE INDEX annotations_tags_idx ON annotations USING gin (tags);
```

Default tier: existing `.airead/annotations/` JSON files gain `document_version` (= the `version_token` from §4.3). The reader stamps the token at write time; the server rejects a mutation whose token does not match the current version.

### 4.6 `bookmarks`

```sql
CREATE TABLE bookmarks (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  document_version_id uuid NOT NULL REFERENCES document_versions(id),
  page                int,
  line                int,
  label               text,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bookmarks_doc_idx ON bookmarks(document_id);
```

Default tier: `.airead/bookmarks/`, same version-token rule.

### 4.7 `ai_sessions`, `ai_messages`, `ai_runs`, `ai_run_events`, `ai_memory`

```sql
CREATE TABLE ai_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id      uuid NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  document_id   uuid REFERENCES documents(id) ON DELETE SET NULL,
  title         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ai_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id   uuid NOT NULL REFERENCES ai_sessions(id) ON DELETE CASCADE,
  role         text NOT NULL CHECK (role IN ('user','assistant','system','tool')),
  content      text NOT NULL,
  cited_chunk_ids uuid[],
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_messages_session_idx ON ai_messages(session_id, created_at);

CREATE TABLE ai_runs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      uuid NOT NULL REFERENCES ai_sessions(id) ON DELETE CASCADE,
  query           text NOT NULL,
  retrieval_config jsonb,
  retrieved_chunk_ids uuid[],
  model           text,
  status          text NOT NULL CHECK (status IN
                  ('pending','running','succeeded','failed','cancelled')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz
);

CREATE TABLE ai_run_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id      uuid NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
  type        text NOT NULL,         -- matches BE F-23 envelope type field
  payload     jsonb,
  ts          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_run_events_run_idx ON ai_run_events(run_id, ts);

CREATE TABLE ai_memory (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id    uuid NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  key         text NOT NULL,
  value       jsonb NOT NULL,
  source      text,                  -- 'promoted_from_ask', 'manual', 'extracted_entity'
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (vault_id, document_id, key)
);
```

Default tier: existing `ai_sessions.py` / `ai_memory.py` JSON files. Adding `ai_runs`/`ai_run_events` to the default tier requires a new `.airead/sessions/runs/<run_id>.jsonl` file per run — the events are appended as JSON lines per event. cgp_5 §"AI streaming and persistence" is the source.

### 4.8 `jobs` (extraction + RAG ingest)

```sql
CREATE TABLE jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type          text NOT NULL,
  payload       jsonb NOT NULL,
  status        text NOT NULL CHECK (status IN
                ('created','queued','running','succeeded','failed','retrying','dead','cancelled')),
  attempt_count int NOT NULL DEFAULT 0,
  max_attempts  int NOT NULL DEFAULT 2,
  error         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz
);
CREATE INDEX jobs_status_idx ON jobs(status, created_at);
CREATE INDEX jobs_type_idx ON jobs(type, created_at);
```

Default tier: `.airead/jobs/jobs.sqlite3` with the same shape (sqlite types instead of postgres). Same state machine. cgp_5 §"Background job lifecycle" is the source.

### 4.9 `entities` (optional)

```sql
CREATE TABLE entities (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vault_id    uuid NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
  kind        text NOT NULL,   -- 'person'|'project'|'file'|'concept'
  canonical   text NOT NULL,
  aliases     text[],
  metadata    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE entity_mentions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id    uuid NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  chunk_id     uuid NOT NULL REFERENCES document_chunks(id) ON DELETE CASCADE,
  offset_start int,
  offset_end   int
);
```

Default tier: `.airead/index/entities.sqlite3`. Optional. Backs BE Phase D-18.

## 5. `SearchBackend` protocol (the seam)

Defined in `apps/api/docs_workbench_api/search_index.py` (or a new `apps/api/docs_workbench_api/db/backend.py`). Same protocol; two implementations.

```python
from typing import Protocol, Iterable, Literal

class SearchMatch(BaseModel):
    document_id: str | None
    path: str
    chunk_index: int | None
    page_start: int | None
    page_end: int | None
    line_start: int | None
    line_end: int | None
    heading: str | None
    snippet: str
    engine: Literal['markdown','docling','rapidocr','markitdown']
    confidence: float | None
    rank: float
    document_version_id: str | None

class SourceSet(BaseModel):
    vault_id: str
    paths: list[str] | None = None          # explicit allow-list
    folders: list[str] | None = None        # prefix allow-list
    tags: list[str] | None = None
    version_pair: tuple[str, str] | None = None

class SearchBackend(Protocol):
    def index_chunks(self, chunks: Iterable[Chunk]) -> None: ...
    def search(self, query: str, scope: SourceSet, limit: int) -> list[SearchMatch]: ...
    def retrieve(self, query: str, scope: SourceSet, limit: int) -> list[Citation]: ...
    def invalidate(self, paths: Iterable[str]) -> None: ...
```

Implementations:

1. `SQLiteFtsBackend(root_path: Path)` — `.airead/index/search.sqlite3`. Default tier. Required.
2. `SQLiteVecBackend(root_path: Path)` — same DB, adds the `chunks_vec` virtual table. Activated by `[sqlite-vec]` extra.
3. `PgVectorBackend(database_url: str)` — Postgres. Activated by `[postgres]` extra. Required precondition per cgp_7 §B-9: SQLite FTS5 `MATCH` path must ship first.

The router (`apps/api/docs_workbench_api/retrieve/router.py`) loads the backend by reading `DOCSWB_SEARCH_BACKEND` env var (`sqlite-fts` | `sqlite-fts+vec` | `pgvector`). Default: `sqlite-fts`.

## 6. Phase ladder

### Phase 1 — Search-4 (durable SQLite FTS5 MATCH + bm25)

This is the same work item as BE Phase 0 P0.2. Treat it as the joint DB+BE precondition.

**Concrete moves.**

1. Replace `apps/api/docs_workbench_api/search_index.py` `LIKE` query with a real `MATCH` query against the existing trigram FTS5 virtual table.
2. Move from `:memory:` to a per-vault file at `<vault>/.airead/index/search.sqlite3`.
3. Switch the FTS5 tokenizer from `trigram` to `porter unicode61` for the new path. The trigram path is still useful for path prefix matching; keep it on a secondary FTS5 table (`paths_fts`) if H-31 needs it.
4. Expose `bm25(chunks_fts)` ranking as the rank column on every search.
5. Replace `@lru_cache(maxsize=32)` rebuild-on-fingerprint with an **incremental** updater:
   - On scan, compare each row's `(mtime_ns, size)` against the index.
   - For changed rows, delete the row from `chunks` (cascades into `chunks_fts`) and re-insert.
   - For deleted files, delete by `rel_path`.
   - Rebuild from scratch only on schema-version bump.
6. Add a schema-version row to `documents` metadata table; migration on read.
7. Test surface:
   - `tests/test_search_index.py` — current tests rewritten to exercise `MATCH`.
   - New cases: incremental update, deletion, schema-version bump.

**Exit gate.** Search returns ranked results from `.airead/index/search.sqlite3`. The `_lru_cache` is gone. Rebuild on file change touches only changed rows.

### Phase 2 — Document versioning everywhere (correctness gate)

**Concrete moves.**

1. Compute and stamp a `version_token` on every document the API returns (`sha256(mtime_ns || size || parser_name || parser_version)[:16]`). Token is opaque to clients.
2. Add `version_token` to:
   - `GET /api/documents/{id}/content` response (header `ETag` + body field).
   - `GET /api/documents/{id}/annotations` response (per annotation).
   - `GET /api/documents/{id}/bookmarks` response (per bookmark).
   - `Citation` responses from `/api/retrieve` and `/api/rag/*`.
3. Make every mutation that touches document content carry the matching `version_token`:
   - `POST /api/documents/{id}/annotations` (BE Phase B / D)
   - `POST /api/documents/{id}/bookmarks`
   - `POST /api/ai/memory/promote` (BE D-17)
   - `POST /api/files/move|rename|delete` (BE E-20)
4. Server-side check: if the provided token does not match the current one, return `409 Conflict` with a `{current_version_token, current_etag, conflict_kind}` body so the FE can either rebase or surface a conflict toast.
5. Migrate existing `.airead/annotations/` and `.airead/bookmarks/` JSON files: a one-shot script stamps each existing record with the current token (best-effort) and writes a `document_version: <token>` field. Records that cannot be stamped (e.g. file deleted) are flagged but not removed.

**Exit gate.** Every content mutation fails closed on mismatched version. Existing marks load with their stamped versions. cgp_1 §"Optimistic UI correctness" gate cleared so FE Phase 8 can proceed.

### Phase 3 — Optional Postgres + pgvector mirror

Only meaningful after Phase 1 ships and the SQLite path is provably the bottleneck.

**Concrete moves.**

1. Add `apps/api/docs_workbench_api/db/` directory:
   - `client.py` — `create_engine(...)`, session factory.
   - `models.py` — SQLAlchemy 2 ORM models matching §4.
   - `migrations/` — Alembic migrations.
2. Install extensions on first connect: `pg_trgm`, `pgvector` (only if `[embeddings]`).
3. Implement `PgVectorBackend(SearchBackend)` against §4.4's `document_chunks` table. Use raw SQL for the bm25-equivalent ranking (`ts_rank_cd`) merged with `embedding <=> :query_vec` cosine distance.
4. Provide a one-shot **`POST /api/admin/migrate-to-postgres`** that:
   - Reads everything from `.airead/index/search.sqlite3`.
   - Reads JSON sidecars for annotations, bookmarks, sessions, memory, jobs.
   - Inserts equivalent rows into Postgres.
   - Validates row counts match; logs a diff.
5. Switch `DOCSWB_SEARCH_BACKEND=pgvector` and verify the same endpoints return parity results.
6. CI matrix slot for the Postgres backend (cgp_7 §"What this costs you" — each extra needs a CI slot).

**Exit gate.**

- `PgVectorBackend.search()` matches `SQLiteFtsBackend.search()` on a fixed corpus (top-K overlap > 0.8).
- Migration round-trips a representative vault without data loss.
- The default tier still works with `[postgres]` not installed (gracefully degrades; no import-time crash).

### Phase 4 — Optional Celery + Redis for the worker tier

Only when Phase 3 lands.

**Concrete moves.**

1. Add `apps/api/docs_workbench_api/workers/` with Celery app definition.
2. Move A-5 (extraction job) handlers to Celery tasks under `[celery]` extra.
3. `BackgroundTaskBackend` protocol so the default `ProcessPoolExecutor` and Celery share an interface.
4. Same job state machine (§4.8) on either backend.

**Exit gate.** `extract` jobs flow through Celery in `[celery]` mode; identical SSE envelope; identical state machine.

## 7. Migration story

Default tier → optional Postgres tier:

```text
Step 1. Install:  uv pip install -e 'apps/api[postgres,embeddings,sqlite-vec]'
Step 2. Provision: docker run postgres + pgvector image
Step 3. Migrate:   POST /api/admin/migrate-to-postgres
Step 4. Switch:    set DOCSWB_SEARCH_BACKEND=pgvector
Step 5. Verify:    /api/search returns parity rows
Step 6. (Reversible) revert by switching DOCSWB_SEARCH_BACKEND=sqlite-fts;
                       the .airead/index/search.sqlite3 stays authoritative
                       until Postgres is proven.
```

Reverse migration (Postgres → default) is not a goal; once Postgres is the source of truth, downgrading is a one-way export that the user runs deliberately.

## 8. Cache key / fingerprint policy

cgp_7 §"Open Questions" #6 is the open issue here.

- Default key today: `(rel_path, mtime_ns, size)`.
- Problem: WSL2 + SMB 1-second mtime granularity, and `git checkout` resets mtime entirely.
- Phase 1 default: extend the key to `(rel_path, mtime_ns, size, xxhash_partial)` where `xxhash_partial = xxhash(first_64KB || last_64KB)`.
  - Cheap (< 1 ms per file on typical sizes).
  - Catches `git checkout` (size unchanged, mtime reset, content same → still hits cache → correct).
  - Catches mtime-equal edits inside the 1-second window where content actually changed.
- Configurable: `<vault>/.airead/config.yaml` → `cache.fingerprint: [mtime+size | mtime+size+xxhash | content-hash]`.
- Content-hash full-file mode is opt-in (slow on multi-GB vaults).

## 9. Risks (rolled up from cgp_5, cgp_6, cgp_7)

| Risk | Source | Mitigation |
|---|---|---|
| Search-4 ships as "just rebuild it durably" without `MATCH` | cgp_7 §B-7 | Exit gate explicitly requires `MATCH` + `bm25` + incremental update; the LIKE path must be deleted. |
| Postgres backend ships before SQLite is bottleneck | cgp_7 §B-9 | Phase 3 is gated behind Phase 1 *and* a documented bottleneck. |
| Two cache systems disagree during transition | cgp_7 §"Current vs Proposed" | One backend owner per env var; routes never read both. |
| Document version field plumbed in DB but FE ignores it | cgp_5 §"Mutation safety" | FE Phase 8 explicitly waits for Phase 2 exit gate. |
| Embedding model drift across reindex | cgp_7 §B-7 risk | Model name + version baked into the parser_version field. |
| Migration to Postgres loses data | new | Row-count diff + sample-row hash validation in `migrate-to-postgres`. |
| `mtime`-equal files cached wrong | cgp_7 §Open Q 6 | Default to `(mtime_ns, size, xxhash_partial)`; document the bug if user opts out. |
| Schema drift between default + Postgres tier | cgp_7 §B-9 | One canonical model file (`apps/api/docs_workbench_api/db/models.py`) used by both; SQLite schema generated from the same source. |
| jobs.sqlite3 lock contention under heavy extraction | new | WAL mode; one writer process; readers are non-blocking. |

## 10. Acceptance gates per phase

| Phase | Exit gate |
|---|---|
| 1 | `/api/search` uses `MATCH` + `bm25()`; durable at `.airead/index/search.sqlite3`; incremental update on file change; LIKE path removed. |
| 2 | Every content mutation requires a matching `version_token`; `409 Conflict` on mismatch; existing marks back-stamped. |
| 3 | `PgVectorBackend` parity with `SQLiteFtsBackend` on top-K overlap; one-shot migration validated; CI slot green. |
| 4 | Celery delivers extraction jobs with identical state machine + envelope; default tier unaffected when `[celery]` not installed. |

## 11. Dependencies

- BE Phase 0 P0.2 ↔ DB Phase 1 (same work).
- BE Phase B-6 (citation API) → DB Phase 2 `document_version_id` in the Citation type.
- BE Phase B-9 (PgVectorBackend) → DB Phase 3.
- BE Phase A-5 Celery tier → DB Phase 4.
- FE Phase 8 (optimistic UI) → DB Phase 2.

## 12. What this plan does NOT do

- It does not migrate raw file bytes into the database (cgp_3, cgp_4, cgp_5, cgp_6 all forbid).
- It does not add Elasticsearch / OpenSearch / Qdrant / Pinecone / Milvus.
- It does not put auth, user accounts, or multi-tenant rows into the default tier — `Auth: None / localhost` per PRD.
- It does not delete `.airead/` JSON sidecars when Postgres is engaged; they remain the fallback / export format.
- It does not introduce an ORM at the default tier; plain `sqlite3` and `aiosqlite` only.
