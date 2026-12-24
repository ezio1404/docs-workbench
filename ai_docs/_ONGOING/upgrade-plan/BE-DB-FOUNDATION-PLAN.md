# BE / DB Foundation Plan

Date: 2026-05-21 (Asia/Manila)
Status: Accepted planning slice; implementation not started.

This plan narrows the backend/database work needed before FE Phase 7 can start.
It supersedes the urge to fold every BE idea into the next slice. Additional
product features stay in a separate phase after the foundation is in place.

## Current Ground Truth

- Active FE handoff: `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`.
- Full backend roadmap: `ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md`.
- Full database roadmap: `ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md`.
- FE Phase 7 remains blocked until backend route data exists for operational
  pages such as `/indexing` and `/documents/$id`.
- Current search implementation: `apps/api/docs_workbench_api/search_index.py`
  builds an in-memory SQLite FTS5 table but searches with `LIKE`; it is not yet
  durable `.airead/index/search.sqlite3` and does not use `MATCH` / `bm25()`.
- Current persistence model: `.airead/` JSON sidecars for annotations,
  bookmarks, sessions, memory, and path state. No database server is required.
- Current package shape: repo-root `pyproject.toml`; no `apps/api/pyproject.toml`
  with optional dependency extras yet.

## Planning Decision

Start BE/DB as a **foundation track**, not as a feature expansion track.

The foundation track may change backend internals, manifests, durable local
indexes, and read-model contracts. It must not introduce new user-facing product
features beyond the minimum data needed to unblock existing FE routes.

## Non-Goals For This Foundation Track

- No Docling/RapidOCR/MarkItDown parser implementation yet.
- No Studio generators.
- No semantic/vector retrieval.
- No Postgres requirement.
- No Celery/Redis worker tier.
- No version-aware Compare behavior.
- No optimistic UI.
- No file move/rename/delete APIs.
- No new FE workspace beyond wiring to foundation contracts when they exist.

Those belong to later feature phases after the foundation gates below pass.

## Phase 0 — BE / DB Preconditions

Goal: make the backend package, durable local index, and architecture boundary
explicit before adding extraction or operational route features.

### P0.1 API package manifest

Scope:

- Add `apps/api/pyproject.toml` or an equivalent API package manifest.
- Keep the default install small.
- Put heavy optional lanes behind extras: `docling`, `ocr`, `markitdown`,
  `embeddings`, `postgres`, `celery`, and `dev`.
- Update root workspace/tooling only if the repo actually needs it.

Acceptance:

- API smoke still runs from repo scripts.
- Existing `uv run` backend commands still work or are intentionally migrated.
- No heavy parser dependency is installed by default.
- API test scripts (package.json test/lint) use --extra dev (or equivalent uv dependency group) so that pytest and httpx are resolvable from a clean checkout. uv run pytest apps/api/tests succeeds without prior manual uv sync --extra dev.
  Note: This gap was identified by adversarial review; the current scripts do not satisfy the original acceptance gate as written.

### P0.2 Search-4 durable SQLite FTS5

Scope:

- Move the default search index to `<vault>/.airead/index/search.sqlite3`.
- Replace `LIKE` search with FTS5 `MATCH`.
- Use `bm25()` in ranking while preserving existing Search result fields.
- Incrementally update indexed rows by `(rel_path, mtime_ns, size)`.
- Keep view-only documents excluded until the extraction lane exists.

Acceptance:

- Existing search tests pass.
- A new test proves `search.sqlite3` is created under `.airead/index/`.
- A new test proves changed/deleted files update the durable index.
- A new test proves the query path uses `MATCH` semantics, not a substring
  `LIKE` scan.

### P0.3 Architecture decision

Status: **Done 2026-06-19.** ADR
[`ADR-011 — Backend / DB Foundation Boundary`](../../../docs/2-architecture/adr/011-backend-foundation-boundary.md)
**Accepted** (owner-ratified). ADR-004 already covers the extraction-lane parser
extras + process isolation; ADR-011 generalizes the wider datastore/isolation
boundary and pins the version-token + citation contracts as parser-independent.

Scope:

- Add an ADR for the backend foundation boundary:
  - local-first SQLite remains the default,
  - Postgres is optional,
  - extraction parsers are optional extras,
  - worker/process isolation is required before heavy extraction,
  - citation and version-token contracts are separate from parser rollout.

Acceptance:

- ADR accepted before parser feature work begins. — ✅ ADR-011 **Accepted**
  2026-06-19 (owner-ratified).
- BE/DB plans link to the ADR. — ✅ done (this file; `BE-PLAN.md`, `DB-PLAN.md`).

## Phase 1 — Operational Read Models

Goal: provide route data for FE Phase 7 without starting extraction or Studio
features.

### 1.1 Document identity read model

Status: **Done 2026-06-19.** Stable id = `base64url(JSON{v: vault_id, p: rel_path})`
— no new secret; the embedded `vault_id` is already HMAC-signed and `safe_path`
rejects traversal (`vault_tokens.document_id_for` / `document_from_id`). New
`DocumentDetail` read model (`models.py`) = `DocumentSummary` + `version_token` +
`size`, built by `Vault.document_detail` (one stat). Two routes:
`GET /api/documents?path=&vault_id=` (mints the id from a scan list the FE holds)
and `GET /api/documents/{id}` (self-contained; no `vault_id` param). 14 new tests
in `apps/api/tests/test_document_identity.py`; full suite 453 green.

Scope:

- Define stable document IDs for route use, derived from existing vault identity
  and relative path.
- Add a minimal document detail read model over current scan/read data.
- Include a version token derived from existing file metadata.
- Do not enforce optimistic mutation guards yet.

Acceptance:

- FE can route to `/documents/$id` with current metadata. — ✅ both routes return
  `DocumentDetail`.
- Existing path-based reader behavior remains unchanged. — ✅ additive; no
  existing route touched; full API suite green.
- Tests cover ID encode/decode and stale/missing file cases. — ✅ round-trip,
  malformed/non-object/tampered id, missing file, delete-then-stale, traversal.

### 1.2 Indexing status read model

Status: **Done 2026-06-19.** `GET /api/indexing` → `IndexingStatus`
(`durable`, `indexed_count`, `document_count`, `stale`, `last_built_at`,
`fingerprint`, `schema_version`). `search_index.index_status()` is **read-only**
— it opens the durable db without `_open_db`/`_update_index`, so a status read
never rebuilds the index. `last_built_at` = `search.sqlite3` mtime (ISO/UTC);
`fingerprint` shares one formula with `/api/fingerprint`
(`vault_fingerprint_digest`) so the two endpoints agree. `stale` = scan-tracked
text docs ≠ indexed (pinned-0) set. 8 new tests in
`apps/api/tests/test_indexing_status.py`; full suite 461 green.

Scope:

- Expose current local index status: indexed document count, last build time,
  current fingerprint, and whether Search-4 is durable.
- Do not enqueue extraction jobs yet.

Acceptance:

- FE can render `/indexing` as a status page without extraction features. — ✅
  `GET /api/indexing` returns the status read model; no extraction surface.
- Tests cover healthy, missing-index, and stale-index states. — ✅ all three at
  function + HTTP level, plus a "status read does not rebuild" guard.

### 1.3 Health and readiness

Status: **Done 2026-06-19.** `GET /api/health` + `GET /api/ready` already existed
and are vault-independent (`/api/ready` → `{"status":"ready"}`, no per-vault index
state — that lives in `/api/indexing`). Closed the preview-routing gap: Vite gained
a `preview.proxy` block (it ignores `server.proxy`) sharing one `/api` target with
dev; `docs-workbench-preview` now co-starts uvicorn, health-gates `/api/health`,
and cleans it up on exit, so the preview origin serves `/api/*` with no manual API
startup. New `tools/preview-api-smoke.py` (stdlib) + `just preview-smoke`. **Verified
live:** built + launched the preview, smoke ran health/ready + scan→read→search→
indexing against `:4173` — all 200 (252 docs indexed, not stale).

Scope:

- Add or confirm `GET /api/health` and `GET /api/ready`.
- Readiness should account for vault-independent service health only; per-vault
  index readiness belongs to indexing status.

Acceptance:

- Local verification can use stable health/readiness probes. — ✅ both exist,
  vault-independent.
- API smoke names both endpoints. — ✅ `apps/api` smoke asserts `/api/health` +
  `/api/ready` are registered.
- docs-workbench-preview routes /api/* to the FastAPI backend ... Smoke
  scan/read/search work against the preview origin without manual API startup. —
  ✅ `preview.proxy` + co-started/health-gated API; `tools/preview-api-smoke.py`
  passed against the live `:4173` preview origin.

## Phase 2 — Feature Phases Start After Foundation

Only after Phase 0 and Phase 1 pass should new product capabilities begin.

Feature candidates, each as its own phase:

- Extraction lane: Docling/RapidOCR/MarkItDown sidecar cache and process worker.
- Citation retrieval: `POST /api/retrieve` with grounded citations.
- Studio generators: briefing, FAQ, timeline, glossary, study-guide.
- Version-aware Compare and optimistic UI.
- File operations with sidecar pointer rewrites.
- Optional Postgres/pgvector mirror.
- Optional Celery/Redis worker tier.

## Recommended Execution Order

1. P0.1 API package manifest.
2. P0.2 durable SQLite FTS5 Search-4.
3. P0.3 ADR.
4. Phase 1.1 document identity read model.
5. Phase 1.2 indexing status read model.
6. Phase 1.3 health/readiness if not already complete.
7. Reopen FE Phase 7 for `/indexing` and `/documents/$id` only after the
   relevant read models exist.

## Verification Bundle

Run the cheapest meaningful gates for each implementation slice:

- `uv run pytest apps/api/tests/test_vault.py -k search`
- `uv run pytest apps/api/tests`
- `pnpm --filter @docs-workbench/web lint` only when FE contracts change.
- `pnpm run smoke` after route or shared contract changes.
- `git diff --check`

## Source Of Truth Update Rule

- Keep this file as the concise BE/DB foundation sequencing source.
- Keep `BE-PLAN.md` and `DB-PLAN.md` as broader roadmaps.
- Update `ai_docs/_ARCHIVE/tracking/upgrade-plan-phase-ledger.md` only when a
  top-level BE or DB phase starts, completes, or becomes unblocked.
- Put later feature plans in separate files rather than expanding this
  foundation plan.
