My optimal choice for **your app** would be:

```txt
Full-stack TypeScript monorepo
React Router Framework Mode
React 19
Postgres
Drizzle ORM
Zod
pg-boss
Postgres full-text search + pg_trgm
Optional pgvector for AI/semantic search
TanStack Query only for selected client-side cache cases
```

I would **not** choose Next.js as the default. I would **not** choose a plain Express/Fastify backend plus React SPA. I would **not** choose TanStack Start as the safest default yet, because its own docs currently describe it as Release Candidate, even though it is very attractive for your typed URL/search-param needs. ([TanStack][1])

## My chosen stack

```txt
Runtime / language
- Node.js
- TypeScript
- pnpm workspaces

App framework
- React Router Framework Mode
- React 19
- Vite-based build through React Router tooling

Database
- PostgreSQL

ORM / query layer
- Drizzle ORM
- drizzle-kit migrations
- raw SQL allowed for search/index-heavy paths

Validation
- Zod

Background jobs
- pg-boss

Search
- Postgres full-text search
- pg_trgm for fuzzy matching
- optional pgvector for embeddings / semantic document search

Client state
- React providers for UI state
- TanStack Query only for long-lived client caches and prefetch-heavy surfaces

Streaming
- Server-side Web Streams / SSE for AI chat

Testing
- Vitest
- Playwright
- Testing Library

Deployment
- Docker Compose locally
- Node app container
- worker container
- Postgres container
```

That is the stack I would pick if I were designing the next version.

## Why this stack

Your app is not a normal content site. It is a **document workbench** with reader state, compare state, search state, AI chat streaming, custom cache behavior, compact URL state, and a FastAPI boundary today. The uploaded architecture note says the current app has a large provider tree, no router/data-layer dependency yet, complex compact URL state, a custom reader resource cache, and AI chat streaming that does not fit normal request/response semantics. 

So the optimal stack should optimize for:

```txt
durable document metadata
typed server/client boundary
route-owned data loading
streaming AI
background parsing/indexing
indexed search
URL-driven workspace state
minimal duplicate infrastructure
```

React Router Framework Mode gives you route modules, loaders, actions, type generation, server rendering, streaming, and React 19 alignment. React Router’s docs specifically call out bundling, server rendering, pre-rendering, streaming, and typegen for route params, loader data, actions, and more. ([React Router][2])

For mutations, React Router actions are a strong fit because completed actions revalidate loader data to keep the UI in sync. That maps well to annotations, bookmarks, document metadata updates, vault scans, and session updates. ([React Router][3])

## Why React Router Framework Mode over TanStack Start

This is a close call.

**TanStack Start** is conceptually very attractive for your app because it is powered by TanStack Router, and your previous architecture discussion correctly valued typed search params and route-level data loading. TanStack Start provides SSR, streaming, server functions, bundling, and Vite integration. But the current docs still label it Release Candidate: feature-complete and API-stable, but not bug-free. ([TanStack][1])

So my decision is:

```txt
Production-safe default:
React Router Framework Mode

Future / higher-risk choice:
TanStack Start

Do not choose by default:
Next.js
Plain React SPA + separate Node API
```

If this were a greenfield experiment, I might choose TanStack Start. For your actual app, I would choose **React Router Framework Mode** because it is more mature and closer to Remix’s proven loader/action model.

## Why Drizzle over Prisma

I would choose **Drizzle**.

Your app will probably need:

```txt
document version tables
chunk tables
GIN indexes
full-text search vectors
JSONB parser metadata
possibly pg_trgm
possibly pgvector
careful transactions
raw SQL for search ranking
```

Drizzle is a better fit for that style because it keeps you close to SQL while giving TypeScript schema and migrations. Drizzle’s docs describe a codebase-first approach where the TypeScript schema is the source of truth and `drizzle-kit generate` / `drizzle-kit migrate` generate and apply SQL migrations. ([Drizzle ORM][4])

Drizzle also has native PostgreSQL support through `node-postgres` and `postgres.js`. ([Drizzle ORM][5])

Prisma is still fine, especially for CRUD-heavy SaaS apps. But for a document/search/indexing-heavy app, I would rather have Drizzle plus explicit SQL.

## Why Postgres as the center

Postgres should become the durable product brain:

```txt
vaults
documents
document_versions
document_chunks
document_pages
annotations
bookmarks
ai_sessions
ai_messages
ai_memory
search_index
jobs
```

I would not store raw PDFs/DOCX/XLSX files directly in Postgres unless they are small and local-only. Store raw files on disk or object storage, then store metadata, checksums, parsed text, chunks, search vectors, annotations, bookmarks, and AI memory in Postgres.

Postgres is a good fit because it gives you transactions, indexes, JSONB, full-text search, and extension support. Its docs include a dedicated full-text search system with indexing, ranking, highlighting, dictionaries, and parser/configuration support. ([PostgreSQL][6])

For semantic search or AI memory retrieval, I would add **pgvector later**, not on day one. pgvector supports storing vectors in Postgres and exact/approximate nearest-neighbor search, while keeping vectors with the rest of the relational data. ([GitHub][7])

## Why pg-boss for jobs

I would choose **pg-boss** first, not Redis/BullMQ.

Your app will need background jobs for:

```txt
vault scan
document parse
document chunking
search indexing
embedding generation
AI memory refresh
document version recheck
cleanup / vacuum-like maintenance
```

pg-boss is a Node.js job queue built on PostgreSQL and uses Postgres features such as `SKIP LOCKED` for queue-style locking. That means you can avoid adding Redis at the beginning. ([GitHub][8])

I would only move to BullMQ + Redis later if you need very high job throughput, advanced queue observability, or Redis is already part of your deployment.

## Where TanStack Query still belongs

Even with React Router Framework Mode, I would still keep **TanStack Query selectively**.

I would not use it as the default for all route data. Route loaders/actions should own most normal route data.

But I would use TanStack Query for:

```txt
reader resource cache
document prefetching
hover/intent prefetch
memory cache
possibly compare result cache
client-side retry/stale handling
long-lived workbench data not tied to one route
```

Your existing reader cache has behavior that a route loader alone will not replace: priority prefetch, concurrency caps, referrer-scoped holds, and ETag-aware conditional revalidation. The previous architecture note correctly warns that TanStack Query can replace much of the cache layer, but not all of the scheduler/referrer/ETag behavior. 

So my rule would be:

```txt
Route-critical data:
React Router loader/action

Long-lived client cache:
TanStack Query

Streaming AI state:
Reducer or dedicated store, not Query

Pure UI state:
React providers or Zustand
```

## What I would not use

I would **not** use Next.js as the default for this app.

Next.js is excellent for public web apps, content-heavy apps, SEO-heavy products, SaaS dashboards, and React Server Component-heavy architectures. But your app is a local/workbench-style document tool with large client surfaces, complex URL state, and streaming AI. Next.js adds conventions you do not need.

I would **not** use NestJS unless your team wants enterprise-style backend structure. Nest is powerful and TypeScript-native, but it adds a lot of framework ceremony. For this app, React Router route modules plus domain services are probably enough.

I would **not** use a plain Express API unless you intentionally want to avoid full-stack routing. If you go full JS, you should take advantage of framework loaders/actions/server route behavior rather than recreating the current FastAPI-style boundary in Node.

## The architecture I would build

```txt
Browser
  |
  | React Router routes
  | loaders / actions / forms / fetchers
  v
Node TypeScript app
  |
  | domain services
  | document service
  | reader service
  | annotation service
  | bookmark service
  | search service
  | AI session service
  v
Postgres
  |
  | metadata
  | versions
  | chunks
  | annotations
  | bookmarks
  | sessions
  | jobs
  v
Worker process
  |
  | scan
  | parse
  | chunk
  | index
  | embed
  v
Filesystem / object storage
  |
  | raw PDF/DOCX/XLSX/etc.
```

Directory shape:

```txt
apps/
  web/
    app/
      routes/
      components/
      providers/
      entry.client.tsx
      entry.server.tsx

  worker/
    src/
      jobs/
      processors/
      index.ts

packages/
  db/
    schema/
    migrations/
    client.ts

  domain/
    documents/
    annotations/
    bookmarks/
    search/
    ai/
    vaults/

  validation/
    schemas/
    contracts/

  config/
    env.ts
```

## Biggest benefit over React + FastAPI

The biggest benefit is **coherence**.

Today, React + FastAPI means:

```txt
TypeScript frontend
Python backend
separate validation models
separate API DTOs
separate routing/data concepts
manual client cache ownership
manual URL sync
manual revalidation
```

The chosen stack gives you:

```txt
TypeScript UI
TypeScript route loaders/actions
TypeScript validation
TypeScript DB schema
Postgres durability
framework-level revalidation
one monorepo
one type system
one migration story
```

The performance benefit is real but secondary. The biggest product benefit is that the app becomes easier to evolve.

## Latency expectation

This stack can reduce latency in these areas:

```txt
fewer client fetch waterfalls
loader-driven data before route render
better mutation revalidation
indexed Postgres search
cached repeat document opens
background parsing/indexing
route-level code splitting
prefetching on user intent
```

It will not automatically reduce latency for:

```txt
PDF rendering
DOCX rendering
XLSX parsing
LLM response time
embedding generation
large file scanning
CPU-bound document parsing
```

For those, the worker process and Postgres indexing matter more than the frontend framework.

## My final answer

The optimal stack I would choose is:

```txt
React Router Framework Mode
React 19
TypeScript
Postgres
Drizzle ORM
Zod
pg-boss
Postgres full-text search + pg_trgm
Optional pgvector
TanStack Query selectively
Web Streams / SSE for AI chat
pnpm workspaces
Docker Compose for local/dev
Vitest + Playwright
```

One-sentence version:

**Build a full-stack TypeScript React Router app backed by Postgres, with Drizzle for database control, pg-boss for background document jobs, Postgres search for retrieval, and TanStack Query only where the workbench needs long-lived client caching.**

[1]: https://tanstack.com/start/latest/docs/framework/react/overview?utm_source=chatgpt.com "TanStack Start Overview | TanStack Start React Docs"
[2]: https://reactrouter.com/ "React Router Official Documentation"
[3]: https://reactrouter.com/start/framework/actions?utm_source=chatgpt.com "Actions"
[4]: https://orm.drizzle.team/docs/migrations "Drizzle ORM - Migrations"
[5]: https://orm.drizzle.team/docs/get-started-postgresql "Drizzle ORM - PostgreSQL"
[6]: https://www.postgresql.org/docs/current/textsearch.html "PostgreSQL: Documentation: 18: Chapter 12. Full Text Search"
[7]: https://github.com/pgvector/pgvector?utm_source=chatgpt.com "pgvector/pgvector: Open-source vector similarity search for ..."
[8]: https://github.com/timgit/pg-boss?utm_source=chatgpt.com "timgit/pg-boss: Queueing jobs in Postgres from Node.js like ..."
