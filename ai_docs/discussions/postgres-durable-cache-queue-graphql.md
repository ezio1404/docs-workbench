# Postgres Durable Cache Queue And GraphQL Discussion

Date: 2026-05-21 (Asia/Manila)
Status: Discussion / proposal, not an accepted ADR

## Context

The current docs-workbench architecture is still local-first. Source documents
live on the filesystem, the frontend reads through FastAPI, and the system
design still records the MVP database state as "None" with the filesystem as
the source of truth. The reader already has multiple cache behaviors:

- frontend reader resource cache in
  `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`,
- rendered Markdown memory cache in
  `apps/web/src/features/reader-cache/renderedMarkdownCache.ts`,
- backend parse and scan `lru_cache` paths in
  `apps/api/docs_workbench_api/vault.py`,
- HTTP ETag / stale-while-revalidate behavior documented in
  `docs/2-architecture/adr/002-reader-resource-etag-swr.md`,
- planned `.airead/cache/**` sidecars for extracted text, OCR, and large
  local artifacts in existing strategy docs.

The discussion question was whether a Postgres 18.x backbone should replace
SQLite and support queueing, durable caching, background jobs, JSONB, and
GraphQL.

## Recommendation

Use Postgres as a durable app backbone for derived state, not as the source of
truth for original documents.

Original source documents should stay on disk. Postgres should own durable
metadata, indexes, cache manifests, AI/session state, jobs, and search or
embedding tables. GraphQL can sit over stable Postgres-backed app data, while
FastAPI should stay responsible for safe local filesystem access, local process
execution, and host OS integration.

## Cache Layers

The proposed cache shape is:

```text
L1: Browser memory cache
L2: Postgres structured cache
L3: Local filesystem artifact cache
Truth: Original docs filesystem
```

### L1 Browser Memory Cache

L1 is for immediate interaction:

- active reader files,
- open tabs,
- hover/focus/pagination prefetch hits,
- rendered Markdown HTML,
- in-flight request dedupe,
- warm back/forward switching.

This layer is bounded, disposable, and safe to lose on refresh.

### L2 Postgres Structured Cache

L2 is for durable lookup and coordination:

- parsed document metadata,
- reader cache metadata,
- JSONB payload summaries,
- search index inputs,
- extracted text manifests,
- embedding manifests,
- job state,
- retry/backoff state,
- AI session summaries,
- GraphQL-visible app records.

Postgres should store small frequently queried payloads directly, usually as
typed columns plus `jsonb` metadata. It should store pointers to large local
artifacts rather than every heavy blob.

### L3 Filesystem Artifact Cache

L3 is for large derived artifacts:

- extracted PDF / DOCX / XLSX / HTML text,
- OCR output,
- rendered or normalized document snapshots,
- AI context bundles,
- table extraction JSON,
- image thumbnails,
- embedding source chunks,
- debug payloads.

Suggested path shape:

```text
.airead/cache/<vault-id>/<content-sha>/<artifact-kind>.json
.airead/cache/<vault-id>/<content-sha>/extracted.md
.airead/cache/<vault-id>/<content-sha>/ai-context.md
```

Postgres should index these artifacts with rows like:

```text
cache_entries
- vault_id
- path
- content_sha
- cache_kind
- parser_version
- renderer_version
- artifact_uri
- mime_type
- size_bytes
- created_at
- expires_at
```

## Click Flow

When a user clicks one file or item, the app should save the selection and use
cache without blocking the click on durable writes.

```text
User clicks file
-> update selected path / URL immediately
-> check L1 browser memory cache
   -> hit: paint instantly, revalidate quietly
   -> miss: call backend
-> backend checks L2 Postgres cache metadata / small payload
   -> valid hit: return cached payload
   -> stale or miss: read original filesystem source
-> backend may read L3 artifact cache for large derived content
-> backend returns the document payload
-> frontend stores the returned payload in L1
-> backend enqueues background jobs for L2/L3 refresh, search, extraction, or embeddings
```

The click should not wait on:

- Postgres cache writes,
- search indexing,
- embeddings,
- extraction,
- GraphQL refresh work,
- materialized view refreshes,
- worker completion.

## Postgres Responsibilities

Postgres can replace several specialized local services for this project when
the workload stays app-local and moderate:

| Need | Postgres feature |
|---|---|
| Durable jobs and task distribution | `jobs` table with `FOR UPDATE SKIP LOCKED` |
| Worker wakeups | `LISTEN` / `NOTIFY` as wakeup only |
| Flexible document metadata | `jsonb` plus GIN indexes |
| Full-text search | `tsvector` / `tsquery` |
| Typo-tolerant search | `pg_trgm` |
| Semantic search | `pgvector` after lexical search proves insufficient |
| Analytics snapshots | materialized views with controlled refresh |
| API exposure | `pg_graphql` or PostgREST over stable database records |

Important caveat: Postgres queueing is a good fit for reliable local background
jobs, but it should not be treated as a Kafka replacement for high-throughput
event streaming. Durable work should always live in a jobs table. `NOTIFY`
should only wake workers.

## Suggested Tables

Initial durable schema direction:

```text
vaults
documents
document_versions
cache_entries
jobs
search_documents
search_chunks
embeddings
annotations
bookmarks
ai_sessions
ai_session_messages
```

Recommended cache key fields:

```text
vault_id
path
content_sha
cache_kind
parser_version
renderer_version
```

Recommended job idempotency fields:

```text
job_type
vault_id
path
content_sha
job_payload_hash
```

Repeated clicks should not enqueue duplicate extraction or indexing jobs for
the same file version.

## GraphQL Boundary

GraphQL should expose structured app state, not raw local filesystem power.

Good GraphQL candidates:

- vault metadata,
- documents and versions,
- annotations and bookmarks,
- AI sessions and messages,
- job status,
- search result metadata,
- cache/index status.

Keep FastAPI for:

- picking folders,
- opening files or folders in the host OS,
- safe filesystem reads,
- file serving,
- local CLI agent process execution,
- backend worker control and health endpoints.

## Migration Order

1. Add Postgres runtime configuration and migrations.
2. Add durable `jobs` and a worker process.
3. Move expensive extraction/index/cache refresh work behind jobs.
4. Add `cache_entries` and Postgres-backed cache lookup.
5. Add `search_documents` with `tsvector`, `pg_trgm`, and JSONB metadata.
6. Add L3 filesystem artifact cache manifests.
7. Add `pgvector` only after lexical search quality is not enough.
8. Add GraphQL after the schema has stabilized.

## Decision Status

This is not an accepted architecture decision yet. It should become an ADR only
if the project commits to Postgres as a required runtime dependency for
docs-workbench.

