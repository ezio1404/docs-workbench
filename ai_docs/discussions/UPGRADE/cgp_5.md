According to the May 18, 2026 discussion document, your current app already has several hard architectural constraints: a large provider tree, a huge `AppShell`, complex compact URL state, a custom reader cache, streaming AI chat, and a FastAPI/filesystem boundary. That means the “robust” version should not be just “add more tech”; it should deliberately close the gaps around persistence, background work, search, streaming, cache invalidation, and document versioning. 

My answer: **yes, I would make it robust and well-rounded, but I would not blindly overengineer it.** I would build a strong foundation with clear upgrade paths, then avoid adding Redis, Elasticsearch, Kafka, Kubernetes, Temporal, or a service mesh until the app proves it needs them.

## My robust target stack

```txt
Core app:
  React Router Framework Mode
  React 19
  TypeScript
  Vite / React Router build tooling

Database:
  PostgreSQL
  Drizzle ORM
  drizzle-kit migrations
  raw SQL allowed for search-heavy paths

Validation:
  Zod

Background jobs:
  pg-boss first
  separate worker process

Search:
  PostgreSQL full-text search
  pg_trgm for fuzzy search
  optional pgvector later for semantic search

Client data/cache:
  React Router loaders/actions for route data
  TanStack Query selectively for long-lived reader/resource cache

Streaming:
  Server-side Web Streams or SSE for AI chat

Auth:
  Better Auth only if multi-user / hosted app
  no auth layer if this remains local-only

Observability:
  OpenTelemetry
  structured logs
  request/job tracing
  basic metrics

Testing:
  Vitest
  Playwright
  database migration tests
  contract tests for loaders/actions
  worker/job tests

Storage:
  raw files on disk or object storage
  metadata, versions, chunks, annotations, bookmarks, sessions, memory in Postgres
```

That is the robust version.

## Is this overengineered?

**For a tiny MVP: yes.**
**For your document workbench: no, not if you implement it in layers.**

Your app is not a simple CRUD dashboard. It has document parsing, reading, comparing, searching, annotations, bookmarks, AI memory, AI streaming, viewer libraries, custom URL state, and custom cache behavior. The existing document says the reader cache is not just a cache; it also has priority prefetching, concurrency caps, referrer-scoped in-flight tracking, and ETag-aware revalidation. 

So the “no gaps” version needs these system parts:

| Concern          | Minimal version       | Robust version                          |
| ---------------- | --------------------- | --------------------------------------- |
| Routing          | React state switch    | Route modules with loaders/actions      |
| Data persistence | local/filesystem only | Postgres metadata + document versions   |
| File storage     | raw filesystem reads  | content-addressed file refs + checksums |
| Search           | ad hoc scan/search    | indexed Postgres full-text search       |
| Heavy work       | request-time parsing  | background worker jobs                  |
| AI chat          | component stream only | resumable sessions + persisted messages |
| Cache            | provider cache only   | Query-backed cache + custom scheduler   |
| Mutations        | optimistic manually   | version-guarded mutations               |
| Observability    | console logs          | traces, logs, job metrics               |
| Testing          | component tests       | route/action/job/db migration tests     |
| Recovery         | manual                | retryable jobs + dead-letter states     |

That is not aesthetic complexity. Those are the gaps that would hurt later.

## The architecture I would actually build

```txt
Browser
  |
  | React Router routes
  | loaders / actions / fetchers
  | selected TanStack Query cache
  v
Full-stack TypeScript app
  |
  | domain services
  | document service
  | annotation service
  | bookmark service
  | search service
  | AI service
  | job dispatch
  v
Postgres
  |
  | vaults
  | documents
  | document_versions
  | document_chunks
  | annotations
  | bookmarks
  | ai_sessions
  | ai_messages
  | ai_memory
  | jobs
  v
Worker process
  |
  | scan vault
  | parse documents
  | chunk text
  | index search
  | refresh AI memory
  | generate embeddings later
  v
Filesystem / object storage
  |
  | raw PDFs
  | raw DOCX
  | raw XLSX
  | raw HTML / markdown
```

The important part is the **worker**. Without a worker, your server becomes responsible for route rendering, API requests, file parsing, search indexing, and AI-related work all at once. That is fragile.

## Why React Router Framework Mode

For the robust version, I would choose **React Router Framework Mode** over plain Vite SPA because route modules, loaders, actions, typegen, server rendering, streaming, and route-level data ownership are first-class framework features. React Router’s current docs describe type generation for route params, loader data, actions, and more, plus bundling, server rendering, pre-rendering, and streaming features. ([React Router][1])

The main practical benefit is that **mutations and revalidation become structured**. React Router actions are server-called route mutations, and after an action completes, loader data on the page is revalidated to keep the UI synchronized. That maps well to annotations, bookmarks, document metadata updates, vault scans, and AI session updates. ([React Router][2])

I would still use **TanStack Query selectively**, not everywhere. Your existing reader cache has behavior that a normal route loader alone will not replace: prefetch priority, concurrency limits, referrer holds, and ETag-style conditional revalidation. The uploaded architecture note already warns that this cache cannot be deleted wholesale. 

## Why Postgres is central

Postgres should become the source of truth for everything except the raw file bytes.

I would model it roughly like this:

```txt
vaults
documents
document_versions
document_chunks
document_pages
annotations
bookmarks
search_index
ai_sessions
ai_messages
ai_memory
jobs
```

The crucial table is `document_versions`.

Annotations and bookmarks should point to a specific document version, checksum, or content hash. That closes a major correctness gap: optimistic annotation/bookmark writes become unsafe if the document changed between client state and server confirmation. Your discussion document already calls out this exact risk for optimistic marks under content drift. 

Postgres also gives you full-text search, ranking, highlighting, indexes, JSONB metadata, and extension support. PostgreSQL has a dedicated full-text search system, and its JSONB support includes native JSON storage and query mechanisms. ([PostgreSQL][3])

## Why Drizzle

I would choose **Drizzle** because your app needs SQL control.

You will likely need:

```txt
GIN indexes
tsvector columns
JSONB parser metadata
document version constraints
compound uniqueness
transactions
raw SQL search ranking
possibly pgvector later
```

Drizzle keeps you close to SQL while still giving you TypeScript schemas and migrations. Its docs describe a codebase-first workflow where the TypeScript schema is versioned and used to generate/apply migrations, and it supports PostgreSQL drivers such as `node-postgres` and `postgres.js`. ([Drizzle ORM][4])

Prisma is fine for standard CRUD. For document/search/versioning-heavy work, I prefer Drizzle.

## Why pg-boss first, not Redis/BullMQ

Use **pg-boss** first because it gives you a Postgres-backed job queue without introducing Redis on day one. pg-boss is built on PostgreSQL and uses `SKIP LOCKED` for queue-style locking and reliable asynchronous job processing. ([GitHub][5])

That lets you run:

```txt
scan-vault
parse-document
index-document
refresh-document-version
generate-ai-memory
cleanup-stale-cache
```

as retryable background jobs.

Add Redis/BullMQ only when you actually need higher queue throughput, queue-specific dashboards, or distributed queue behavior that pg-boss cannot comfortably handle.

## What I would explicitly not add on day one

This is where I would avoid overengineering:

| Do not add yet                      | Why                                                      |
| ----------------------------------- | -------------------------------------------------------- |
| Elasticsearch/OpenSearch            | Postgres full-text search is enough first.               |
| Redis                               | Not needed until cache/queue pressure proves it.         |
| Kafka/NATS                          | You do not need event streaming yet.                     |
| Temporal                            | Great for complex workflows, too heavy initially.        |
| Kubernetes                          | Adds ops burden before product scale.                    |
| Microservices                       | Your domain is not mature enough to split yet.           |
| GraphQL                             | Route loaders/actions or server functions are simpler.   |
| Next.js by default                  | More framework machinery than this workbench needs.      |
| Global Zustand store for everything | Providers/routes/query should own different state types. |

The strong version is **modular monolith first**, not microservices.

## The “no gaps” checklist

If I were making this robust, I would require these before calling the architecture complete:

### 1. Data model completeness

You need explicit tables for document identity, document versions, parsed chunks, annotations, bookmarks, sessions, messages, memory, and jobs.

The minimum correctness rule:

```txt
Every annotation/bookmark belongs to:
  vault_id
  document_id
  document_version_id
  anchor
  created_at / updated_at
```

No annotation should exist without knowing which document version it was created against.

### 2. Mutation safety

Every mutation that depends on document content should include a version guard:

```txt
updateAnnotation({
  annotationId,
  documentVersionId,
  patch
})
```

The server should reject the write if the document has changed.

That closes the optimistic UI gap.

### 3. Search strategy

Start with:

```txt
Postgres full-text search
pg_trgm fuzzy matching
document_chunks table
weighted vectors for title/path/headings/body
```

Add `pgvector` only after the basic lexical search is stable and you actually need semantic retrieval.

### 4. Background job lifecycle

Jobs need states:

```txt
created
queued
running
succeeded
failed
retrying
dead
cancelled
```

Each job should have:

```txt
id
type
payload
status
attempt_count
max_attempts
created_at
started_at
finished_at
error
```

For document parsing and indexing, job retries are not optional; they are part of correctness.

### 5. AI streaming and persistence

The current document says AI chat streaming does not fit ordinary query semantics and currently flows through a reducer with stream events. 

In the robust version:

```txt
AI stream state during active run:
  reducer / stream controller

Durable AI state:
  ai_sessions
  ai_messages
  ai_runs
  ai_run_events
  ai_memory
```

This lets you restore sessions, inspect failed runs, and avoid losing everything on reload.

### 6. URL ownership

Your current URL state is non-trivial: compact keys, validators, and a 1,800-character budget. 

In the robust version, define one rule:

```txt
URL owns shareable workspace state.
Database owns durable product state.
Client providers own temporary UI state.
```

For example:

```txt
URL:
  active route
  selected doc
  panel
  query
  compare files
  compare mode

Database:
  annotations
  bookmarks
  document versions
  AI sessions
  memory

Client state:
  drawer open
  scroll position
  temporary selection
  hover state
```

### 7. Observability

Add OpenTelemetry early enough that you can answer:

```txt
Why was first document open slow?
Was the delay route loader, DB query, file read, parse job, or viewer load?
Which job failed?
Which query is slow?
Which route action caused stale data?
```

OpenTelemetry’s JS docs describe instrumentation for Node.js dependencies and telemetry generation for traces, metrics, and logs. ([OpenTelemetry][6])

### 8. Testing

The robust test suite should include:

```txt
unit tests:
  domain services
  parsers
  URL serializers
  query key factories

integration tests:
  route loaders
  route actions
  database transactions
  job handlers

e2e tests:
  open document
  annotate
  bookmark
  search
  compare
  ask AI
  reload from URL
  recover from failed job

migration tests:
  schema migration applies cleanly
  rollback policy documented
  seed fixtures work
```

The current discussion document already notes that tests against the existing cache need to be rewritten carefully if the cache moves behind Query. 

## My final “robust but not stupid” stack

```txt
Framework:
  React Router Framework Mode

Language:
  TypeScript

Runtime:
  Node.js

Database:
  PostgreSQL

ORM:
  Drizzle

Validation:
  Zod

Jobs:
  pg-boss

Search:
  PostgreSQL full-text search
  pg_trgm
  optional pgvector later

Client cache:
  React Router loaders/actions by default
  TanStack Query for reader/resource cache and prefetch-heavy data

AI:
  SSE/Web Streams
  persisted sessions/messages/runs/events

Auth:
  none for local-only
  Better Auth for hosted/multi-user

Observability:
  OpenTelemetry
  structured logs
  job metrics

Testing:
  Vitest
  Playwright
  migration/integration tests

Deployment:
  Docker Compose for local/dev
  app container
  worker container
  Postgres container
```

## The principle

The correct architecture is:

```txt
modular monolith
strong Postgres model
route-owned data
worker-owned heavy jobs
versioned documents
measured performance
explicit cache invalidation
no unnecessary distributed systems
```

So my answer is:

**Make it robust, yes. Make it well-rounded, yes. Close the obvious gaps, yes. But do not overengineer with distributed infrastructure. The right “overengineering” is data integrity, document versioning, job reliability, cache correctness, observability, and tests — not more services.**

[1]: https://reactrouter.com/?utm_source=chatgpt.com "React Router Official Documentation"
[2]: https://reactrouter.com/start/framework/actions?utm_source=chatgpt.com "Actions"
[3]: https://www.postgresql.org/docs/current/textsearch.html?utm_source=chatgpt.com "Documentation: 18: Chapter 12. Full Text Search"
[4]: https://orm.drizzle.team/docs/migrations?utm_source=chatgpt.com "Migrations - Drizzle ORM"
[5]: https://github.com/timgit/pg-boss?utm_source=chatgpt.com "timgit/pg-boss: Queueing jobs in Postgres from Node.js like ..."
[6]: https://opentelemetry.io/docs/languages/js/instrumentation/?utm_source=chatgpt.com "Instrumentation"
