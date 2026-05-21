Yes — **this is the direction I would choose**:

```txt
Frontend:
  Vite + React 19 + TypeScript
  TanStack Router
  TanStack Query
  Tailwind / shadcn-style UI
  SSE/WebSocket client for streaming AI

Backend:
  FastAPI
  Pydantic
  SQLAlchemy 2 + Alembic
  PostgreSQL
  pgvector
  Postgres full-text search + pg_trgm
  Celery + Redis/Valkey for heavy jobs
  Docling in a worker, or Docling Serve as a separate service

RAG:
  Docling -> structured document artifact
  chunking -> embeddings -> Postgres/pgvector
  hybrid retrieval -> optional reranker -> cited answer streaming
```

This is better than going full JS for your case. Once you add **RAG + Docling**, Python becomes a strength again because the backend now needs document parsing, OCR/layout-aware processing, embeddings, retrieval, reranking, streaming, and possibly local models. Docling is a Python-native document conversion system that handles formats such as PDF, DOCX, PPTX, images, HTML, and Markdown through `DocumentConverter`, and it produces a structured `DoclingDocument` suitable for downstream AI workflows. ([Docling Project][1])

## My recommended architecture

```txt
apps/
  web/
    Vite + React + TanStack Router + TanStack Query

  api/
    FastAPI app
    REST/SSE endpoints
    auth/config/db/session modules
    document/rag/ai/search services

  worker/
    Celery workers
    Docling conversion
    chunking
    embedding
    indexing
    reindexing
    cleanup

database/
  PostgreSQL
  pgvector
  full-text search
  pg_trgm

storage/
  raw files on disk or object storage
  parsed Docling artifacts in Postgres or durable artifact storage
```

The important decision: **FastAPI owns intelligence; the frontend owns interaction.**

Your current architecture already has a FastAPI boundary, streaming AI chat, a complex reader cache, ETag-aware conditional revalidation, compact URL state, and a provider tree that should not be casually deleted. The existing design note explicitly says FastAPI is the server authority and the frontend caches with `If-None-Match`; it also says AI streaming does not fit normal request/response query semantics. 

So I would **not** use React Router Framework Mode now. That choice made sense only in the “full JS + Postgres” path. Since you want to keep FastAPI, the better frontend is the earlier proposal:

```txt
Vite + React + TanStack Router + TanStack Query + FastAPI
```

That keeps the backend in Python and gives the frontend typed routes, typed search params, route-level code splitting, query caching, invalidation, and prefetch. Your uploaded architecture note already proposed exactly this shape while preserving FastAPI. 

## Why Docling fits this app

Docling is useful because your app is not just reading plain text. It has PDFs, DOCX, spreadsheets, HTML, annotations, bookmarks, compare views, and AI chat. Docling helps convert messy documents into structured data, including layout, tables, formulas, reading order, OCR, and other document features. ([Docling][2])

The RAG problem is not “just split text into chunks.” The hard part is preserving:

```txt
document identity
document version
page/section location
heading hierarchy
tables
layout context
citations
chunk provenance
```

Docling is good for the parsing/structure stage. It should not own your whole product architecture. Treat it as the **document intelligence parser**, not as the whole RAG platform.

## Direct Docling vs Docling Serve

I would start with **Docling directly inside a Python worker**.

```txt
FastAPI receives scan/upload request
  -> creates document/version record
  -> enqueues Celery job
  -> worker runs Docling DocumentConverter
  -> stores artifact/chunks/embeddings
```

That is the simplest architecture.

Use **Docling Serve** only when you want to isolate Docling into its own container/service. Docling Serve now has a stable `v1` API and can be run as a package or container; the docs show `docling-serve run --enable-ui` and a `/v1/convert/source` API. ([GitHub][3])

My rule:

```txt
Local/dev/small app:
  import Docling directly in the worker

Hosted/multi-user/heavier app:
  run Docling Serve as a separate service

GPU/large batch parsing:
  separate Docling worker pool or Docling Serve pool
```

Do **not** run heavy Docling parsing inside the main FastAPI request handler.

## Backend stack I would use

```txt
FastAPI
Pydantic / pydantic-settings
SQLAlchemy 2
Alembic
PostgreSQL
pgvector
Celery
Redis or Valkey
Docling
Optional: sentence-transformers / provider embeddings
Optional: reranker
```

FastAPI remains the API layer. Pydantic remains the validation/settings layer. SQLAlchemy gives you mature Python database access, and Alembic gives you schema migrations. Alembic is specifically documented as a lightweight migration tool for SQLAlchemy. ([SQLAlchemy][4])

For background jobs, I would use **Celery + Redis/Valkey** for the robust version. FastAPI’s own docs warn that heavy background computation is better handled by bigger tools such as Celery because they can run work in multiple processes or servers. ([FastAPI][5]) Celery is a distributed task queue focused on real-time processing and scheduling. ([Celery Documentation][6])

For a simpler local-only version, RQ is acceptable. RQ is Redis/Valkey-backed and has a low barrier to entry. ([python-rq.org][7]) But for robust RAG ingestion, I would still pick Celery.

## Database choice: Postgres first, vector DB later

Start with:

```txt
PostgreSQL
pgvector
Postgres full-text search
pg_trgm
```

Do **not** add Qdrant/Milvus/Pinecone on day one unless you already know the vector workload is large.

pgvector lets you store embeddings in Postgres and perform exact or approximate nearest-neighbor search while keeping vectors with the rest of your relational data. ([GitHub][8]) Postgres full-text search supports text search indexes, and the official docs say GIN and GiST indexes can speed full-text search. ([PostgreSQL][9])

This matters because your app needs joins like:

```sql
document_chunks
  join document_versions
  join documents
  join vaults
  join annotations
  join bookmarks
  join ai_sessions
```

Keeping lexical search, vector search, document metadata, annotations, and versions in one database reduces moving parts.

Add Qdrant later only when you need:

```txt
millions/tens of millions of vectors
high-throughput ANN search
dense + sparse + multivector retrieval at scale
distributed vector infrastructure
advanced vector filtering/tuning
```

Qdrant is strong for hybrid/multi-stage vector retrieval and supports dense, sparse, and multivector configurations. ([Qdrant][10]) But for your first robust implementation, Postgres + pgvector is the right default.

## RAG pipeline

I would build the pipeline like this:

```txt
1. Scan / upload document
2. Compute fingerprint/checksum
3. Create document_version row
4. Enqueue ingest_document job
5. Docling parses document
6. Store Docling artifact
7. Chunk using Docling-aware hierarchy
8. Generate embeddings
9. Store chunks + vectors + full-text index
10. Mark document_version as indexed
11. Ask endpoint retrieves context
12. LLM streams answer with citations
```

Docling has a `HybridChunker` concept that applies tokenization-aware refinements on top of document-based hierarchical chunking, which is exactly the kind of chunking you want for RAG over structured documents. ([Docling Project][11])

The retrieval path should be hybrid:

```txt
User question
  -> rewrite/normalize query if needed
  -> vector search with pgvector
  -> lexical search with Postgres FTS
  -> merge results
  -> optional rerank
  -> build cited context
  -> stream answer
```

This gives you better reliability than pure vector search. Pure vector search can miss exact terms, filenames, codes, section names, and rare keywords. Full-text search catches those. Vector search catches semantic matches.

## Tables I would create

Minimum durable schema:

```txt
vaults
  id
  name
  root_path
  created_at
  updated_at

documents
  id
  vault_id
  path
  mime_type
  size_bytes
  current_version_id
  created_at
  updated_at

document_versions
  id
  document_id
  fingerprint
  parser_name
  parser_version
  parse_status
  indexed_status
  created_at

docling_artifacts
  id
  document_version_id
  artifact_json
  markdown
  created_at

document_chunks
  id
  document_version_id
  chunk_index
  page_start
  page_end
  section_path
  heading
  text
  markdown
  token_count
  source_ref
  search_vector
  embedding
  created_at

annotations
  id
  document_id
  document_version_id
  anchor
  quote
  note
  color
  created_at
  updated_at

bookmarks
  id
  document_id
  document_version_id
  page
  label
  created_at

ai_sessions
  id
  vault_id
  document_id nullable
  title
  created_at
  updated_at

ai_messages
  id
  session_id
  role
  content
  cited_chunk_ids
  created_at

rag_runs
  id
  session_id
  query
  retrieval_config
  retrieved_chunk_ids
  model
  status
  created_at

jobs
  id
  type
  payload
  status
  attempts
  error
  created_at
  started_at
  finished_at
```

The critical point is `document_version_id`. Your previous architecture note already warned that optimistic marks can be unsafe if document content changes; versioning or ETag/fingerprint guards are needed before optimistic UI becomes safe. 

## API endpoints

I would expose these from FastAPI:

```txt
Documents / indexing
  POST   /api/vaults/{vaultId}/scan
  GET    /api/documents
  GET    /api/documents/{documentId}
  GET    /api/documents/{documentId}/versions
  POST   /api/documents/{documentId}/reindex
  GET    /api/jobs/{jobId}
  GET    /api/jobs/{jobId}/events

Search / retrieval
  GET    /api/search?q=...
  POST   /api/rag/retrieve
  POST   /api/rag/ask
  POST   /api/rag/ask/stream

AI sessions
  GET    /api/ai/sessions
  POST   /api/ai/sessions
  GET    /api/ai/sessions/{sessionId}
  POST   /api/ai/sessions/{sessionId}/messages
  GET    /api/ai/sessions/{sessionId}/events

Reader data
  GET    /api/documents/{documentId}/content
  GET    /api/documents/{documentId}/chunks
  GET    /api/documents/{documentId}/annotations
  POST   /api/documents/{documentId}/annotations
  GET    /api/documents/{documentId}/bookmarks
  POST   /api/documents/{documentId}/bookmarks
```

For streaming, use FastAPI `StreamingResponse` or SSE. FastAPI documents `StreamingResponse` as taking an async generator or normal iterator and streaming the response body. ([FastAPI][12]) SSE is a good match for AI chat tokens, indexing progress, and job logs because it lets the server push event blocks over HTTP. ([FastAPI][13])

## Frontend stack

Use:

```txt
Vite
React 19
TypeScript
TanStack Router
TanStack Query
Tailwind
shadcn-style components
EventSource / fetch streaming for SSE
```

TanStack Router is still the right choice because your current app has complex compact URL state. TanStack Router supports type-safe search params, JSON-first search params, schema validation, and custom search-param serialization. ([TanStack][14])

TanStack Query should own server data such as documents, chunks, annotations, bookmarks, search results, job status, and AI sessions. It supports query invalidation, marking data stale and refetching active queries in the background. ([TanStack][15])

But do **not** put live token streaming inside TanStack Query. Your current design already says AI chat streaming is reducer/event-driven and does not fit normal query semantics. Keep that pattern. 

## Frontend route map

```txt
/
  redirect -> /reader

/reader
  document reader
  search params: doc, panel, page, heading, annotation, bookmark

/search
  lexical + semantic search
  search params: q, filters, mode

/ask
  RAG chat
  search params: doc, ctx, session

/indexing
  scan/reindex jobs
  parse/index progress
  failed jobs

/documents/$documentId
  document metadata
  versions
  chunks
  citations
  debug view

/compare
  compare documents
  search params: files, mode, limit, syncScroll
```

This extends the earlier proposal cleanly. The uploaded design already mapped `/reader`, `/compare`, `/search`, and `/ask` into TanStack Router routes and proposed keeping existing providers for client-only state. 

## Query keys

Use stable query key factories:

```ts
documents.list(vaultId)
documents.detail(vaultId, documentId)
documents.version(vaultId, documentId, versionId)
documents.chunks(vaultId, documentVersionId)

jobs.detail(jobId)
jobs.events(jobId)

search.results(vaultId, query, filters)
rag.retrieve(vaultId, query, scope)
rag.session(sessionId)

reader.document(vaultId, path)
reader.annotations(vaultId, documentId)
reader.bookmarks(vaultId, documentId)
reader.memory(vaultId, documentId)
```

The existing architecture note already recommends per-resource query key factories and preserving custom reader-cache behavior such as prefetch priority, referrer scopes, and conditional revalidation. 

## RAG framework choice

I would **not** make LangChain or LlamaIndex the core architecture at first.

I would build a direct, explicit pipeline:

```txt
Docling parser
  -> custom normalizer
  -> Docling-aware chunker
  -> embedding provider interface
  -> Postgres/pgvector store
  -> hybrid retriever
  -> optional reranker
  -> prompt/context builder
  -> streaming answer
```

Use frameworks only where they help.

Docling already has integrations with LangChain and Haystack; LangChain’s docs say the Docling loader parses formats such as PDF, DOCX, PPTX, and HTML into a rich representation for RAG, and Haystack has a `DoclingConverter` for turning Docling-parsed files into Haystack documents. ([LangChain Docs][16])

My recommendation:

```txt
MVP / product control:
  custom pipeline

Need pipeline framework / experiments:
  Haystack

Need lots of index/retriever abstractions:
  LlamaIndex

Need agent/tool orchestration:
  LangChain or LangGraph later
```

For your app, custom is best because you need precise source citations, document-version safety, UI anchors, and integration with annotations/bookmarks.

## What this improves

This architecture improves:

```txt
document parsing quality
RAG citation quality
search quality
answer grounding
indexing reliability
backend scalability
frontend data consistency
reader/search/ask integration
```

It also preserves the strongest parts of the current app:

```txt
FastAPI remains the server boundary
Python remains available for document/AI tooling
React remains the workbench UI
TanStack Router handles URL state
TanStack Query handles server data cache
AI streaming remains event-driven
```

This is more coherent than full JS for a Docling/RAG product.

## What can go wrong

Main risks:

```txt
Docling parsing can be slow for large PDFs
OCR/layout models can be memory-heavy
embedding every chunk can be expensive
bad chunking creates bad RAG
pure vector search can miss exact terms
citations can drift if document versions are not tracked
workers can become a bottleneck
the frontend can show stale data if indexing invalidation is weak
```

Mitigations:

```txt
run Docling in workers, not request handlers
store document fingerprints and versions
make indexing jobs resumable/retryable
use hybrid lexical + vector search
store chunk-level citation metadata
stream job progress to UI
invalidate TanStack Query keys after indexing finishes
show "document changed; reindex required" states
```

## My final stack recommendation

```txt
Frontend:
  Vite + React 19 + TypeScript
  TanStack Router
  TanStack Query
  Tailwind / shadcn
  SSE client for chat and job progress

Backend:
  FastAPI
  Pydantic / pydantic-settings
  SQLAlchemy 2
  Alembic
  PostgreSQL

RAG / document intelligence:
  Docling
  Docling HybridChunker or Docling-aware custom chunking
  pluggable embedding provider
  hybrid retrieval
  optional reranker
  cited answer streaming

Storage / indexing:
  Postgres full-text search
  pg_trgm
  pgvector
  raw files on disk/object storage
  Docling artifacts stored per document version

Jobs:
  Celery + Redis/Valkey
  separate worker process
  optional Docling Serve container for heavier deployments
```

One-sentence version:

**Keep FastAPI, add Docling and RAG in Python workers, use Postgres + pgvector for durable hybrid retrieval, and keep the frontend as Vite + React + TanStack Router + TanStack Query so the UI remains fast, typed, cache-aware, and URL-driven without adding a Node server.**

[1]: https://docling-project.github.io/docling/reference/document_converter/?utm_source=chatgpt.com "Document Converter - Docling"
[2]: https://www.docling.ai/?utm_source=chatgpt.com "Docling"
[3]: https://github.com/docling-project/docling-serve?utm_source=chatgpt.com "docling-project/docling-serve: Running Docling as an API ..."
[4]: https://docs.sqlalchemy.org/?utm_source=chatgpt.com "SQLAlchemy Documentation — SQLAlchemy 2.0 ..."
[5]: https://fastapi.tiangolo.com/tutorial/background-tasks/?utm_source=chatgpt.com "Background Tasks"
[6]: https://docs.celeryq.dev/?utm_source=chatgpt.com "Celery - Distributed Task Queue — Celery 5.6.3 documentation"
[7]: https://python-rq.org/docs/?utm_source=chatgpt.com "RQ: Documentation Overview"
[8]: https://github.com/pgvector/pgvector?utm_source=chatgpt.com "pgvector/pgvector: Open-source vector similarity search for ..."
[9]: https://www.postgresql.org/docs/current/textsearch-indexes.html?utm_source=chatgpt.com "18: 12.9. Preferred Index Types for Text Search"
[10]: https://qdrant.tech/documentation/manage-data/vectors/?utm_source=chatgpt.com "Vectors"
[11]: https://docling-project.github.io/docling/examples/hybrid_chunking/?utm_source=chatgpt.com "Hybrid chunking - Docling"
[12]: https://fastapi.tiangolo.com/advanced/custom-response/?utm_source=chatgpt.com "Custom Response - HTML, Stream, File, others - FastAPI"
[13]: https://fastapi.tiangolo.com/tutorial/server-sent-events/?utm_source=chatgpt.com "Server-Sent Events (SSE)"
[14]: https://tanstack.com/router/latest/docs/guide/search-params?utm_source=chatgpt.com "Search Params | TanStack Router Docs"
[15]: https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation?utm_source=chatgpt.com "Query Invalidation | TanStack Query React Docs"
[16]: https://docs.langchain.com/oss/python/integrations/document_loaders/docling?utm_source=chatgpt.com "Docling integration - Docs by LangChain"
