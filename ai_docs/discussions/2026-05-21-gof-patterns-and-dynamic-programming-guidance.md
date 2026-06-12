# GoF Patterns And Dynamic Programming Guidance

Date: 2026-05-21 (Asia/Manila)
Status: Discussion - guidance only, no code change implied

## Purpose

Capture which classic Gang of Four design patterns, Patterns.dev performance
patterns, and dynamic-programming techniques are worth applying to
docs-workbench.

This is not an ADR. It is reusable discussion guidance for future FE/BE
upgrade slices. Promote a specific item into an ADR, roadmap slice, or
implementation plan only when it changes architecture, dependencies, or API
contracts.

## Current Repo Context

- Frontend optimization is already well underway through the FE upgrade plan:
  route-based splitting, lazy viewer chunks, TanStack Router, TanStack Query,
  route-owned URL state, reader-cache Query wrapping, and Phase 6.1 route
  preload policy.
- `apps/web/src/routes/routePreload.ts` is now the preload policy boundary.
  Reader route chunks can be preloaded broadly, but document body prefetch is
  allow-listed to text-capable documents.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` is a smart
  cache boundary over API calls, ETags, referrer holds, aborts, prefetch
  scheduling, and Query interop.
- `apps/api/docs_workbench_api/file_parsers/base.py` already exposes a
  `FileParser` protocol, and
  `apps/api/docs_workbench_api/file_parsers/__init__.py` already acts as a
  simple parser registry/factory.
- Backend Search-4 is still the highest-value unfinished optimization lane:
  durable SQLite FTS5 `MATCH`, `bm25()`, and incremental indexing should land
  before more speculative client caching.

## Product Framing

User value comes from keeping large local documentation vaults responsive while
preserving live filesystem truth. Patterns should reduce coupling, make future
extraction/search work easier, or prevent stale local data. They should not be
introduced because a pattern catalog says they exist.

Success criteria for applying any pattern:

- The code path becomes easier to test or replace.
- Runtime behavior remains explicit and measurable.
- Local-first correctness is preserved.
- Existing caches, ETags, route compatibility, and scan semantics do not drift.
- The pattern creates a named seam for a real upcoming change.

## Patterns.dev Guidance Applied To This Repo

Patterns.dev is most useful here as performance vocabulary, not as a checklist.

Already aligned:

- **Route-based splitting** - implemented through TanStack Router lazy route
  components and lazy workspace/viewer chunks.
- **Dynamic import** - applied to viewer chunks and workspace chunks.
- **Bundle splitting** - the FE upgrade plan already reduced initial JS
  substantially through route/viewer chunk boundaries.
- **PRPL, partially** - the app shell is now small, route chunks are lazy, and
  Phase 6.1 route preloading exists.
- **Prefetch** - implemented cautiously through `routePreload.ts` and reader
  prefetch hooks.

Useful follow-ups:

- **Prefetch** should continue as Phase 6.2, but only with hit-rate telemetry
  and the existing no-view-only-body-fetch guard.
- **List virtualization** should be considered for large `DocumentTree`, source
  lists, reader library lists, or future all-results views. Search is already
  paged, so virtualization is less urgent there.
- **Import on interaction** may be useful for command palette, image lightbox,
  or drawer-heavy UI only if bundle analysis shows those surfaces materially
  affect the initial route.
- **Service worker / PRPL precache** should be limited to hashed static assets,
  route chunks, and viewer chunks. Do not broadly service-worker-cache `/api/*`.

Avoid:

- Service-worker caching of `/api/read`, `/api/search`, `/api/scan`,
  `/api/files`, `/api/assets`, annotations, bookmarks, AI sessions, or SSE.
  Those paths represent live local filesystem and session state.
- Aggressive preload of PDF/DOCX/XLSX bodies.
- Excessive chunk fragmentation. More chunks can improve cache reuse, but too
  many tiny chunks hurt compression and runtime overhead.

## Best GoF Pattern Fits

### Strategy

Best fit for backend search, extraction, and parser evolution.

Current seam:

- `FileParser` protocol in `apps/api/docs_workbench_api/file_parsers/base.py`.

Good future uses:

- `SQLiteFtsBackend` versus `PgVectorBackend`.
- `DoclingParser`, `RapidOcrParser`, `MarkitdownParser`, and existing
  `ViewOnlyParser`.
- Search ranking modes: lexical, field-weighted lexical, semantic rerank,
  hybrid rank.
- Compare algorithms: line diff, patience diff, semantic compare narrative.

Use this when the caller needs one stable contract and several interchangeable
implementations.

### Factory

Good fit when selecting a strategy from extension, config, installed extras, or
runtime capability.

Current seam:

- `PARSERS` plus `parser_for(path)` in
  `apps/api/docs_workbench_api/file_parsers/__init__.py`.

Good future uses:

- `search_backend_for(vault_root, settings)` returning the default SQLite
  backend or optional Postgres/pgvector backend.
- `extraction_parser_for(path, enabled_extras)` returning Docling, RapidOCR,
  MarkItDown, or view-only fallback.

Prefer simple factory functions first. Do not introduce Abstract Factory until
there are multiple complete backend families with real differences.

### Adapter

Strong fit for external library integration. It protects the rest of the app
from vendor-specific APIs.

Good future uses:

- Docling adapter -> repo-native `FileParseResult` plus citation metadata.
- RapidOCR adapter -> repo-native OCR blocks with confidence.
- MarkItDown adapter -> repo-native extracted Markdown with parser version.
- CLI agent adapter -> stable AI run events and token metadata.
- PDF/DOCX/XLSX viewer adapters -> stable frontend viewer props.

Rule: external libraries should not leak their native response shape past the
feature boundary unless that shape is the product contract.

### Facade

Useful for thinning route handlers and keeping FastAPI as an API boundary
rather than the whole application.

Good future uses:

- `SearchService` facade over index build/update/search/ranking.
- `ReaderService` facade over read, ETag, sidecars, memory, and marks.
- `ExtractionService` facade over parser selection, sidecar cache, job ledger,
  and worker dispatch.
- `StudioService` facade over retrieval, AI runs, citation resolution, and
  retry-on-parse-fail.

Apply this when `main.py` route handlers start orchestrating several modules.
Do not use a facade to hide unclear responsibilities.

### Observer / Pub-Sub

Already conceptually present in AI streaming and reader performance telemetry.

Good future uses:

- Unified SSE envelope for AI runs, extraction jobs, and file-watch events.
- Reader prefetch hit/waste telemetry.
- Extraction job progress and cancellation state.
- Local file watcher events.

Keep event payloads typed. Avoid free-form event blobs that every consumer has
to parse differently.

### Command

Good fit for user-triggered actions that need a stable shape and may later need
undo, retry, telemetry, or keyboard-palette integration.

Current areas:

- Command palette items.
- Folder/file open, scan, reveal, compare, Ask handoff, Search handoff.

Future areas:

- Move/rename/delete inside the vault.
- Bulk annotation/bookmark operations.
- Retry extraction job.
- Promote memory.

Use command objects for operations with identity and lifecycle. Simple click
handlers can remain functions.

### State

Already appropriate where the UI or job state is explicit and finite.

Current seam:

- `apps/web/src/features/ai/aiChatReducer.ts` for AI chat state.

Good future uses:

- Extraction jobs: created, queued, running, succeeded, failed, retrying, dead,
  cancelled.
- AI run lifecycle.
- Compare readiness and conflict states.
- Optimistic mutation lifecycle after backend version guards exist.

Keep state machines small. Avoid encoding every UI flag into a formal state
machine if ordinary local state is clearer.

### Proxy

Already strongly represented by the reader cache.

Current seam:

- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` acts as a
  smart proxy over API reads, ETags, in-flight requests, referrers, prefetch,
  and TanStack Query.

Good future uses:

- Optional service worker proxy for hashed static build assets only.
- Search backend proxy hiding SQLite/Postgres selection.
- File access proxy enforcing vault tokens and safe paths.

Proxy is dangerous if it hides freshness rules. For this local-first app, proxy
layers must make invalidation and ETag behavior visible.

### Decorator

Useful for cross-cutting behavior around parser/search/read operations.

Good future uses:

- Timing wrapper around parsers.
- Cache wrapper around extraction results.
- Logging wrapper around AI runs and extraction jobs.
- ETag wrapper around read endpoints.
- Sanitization wrapper before extracted Markdown is persisted.

Do not bury side effects in decorators unless tests assert the side effects.

## Patterns To Avoid Or Delay

- **Singleton** - acceptable for intentional app-wide objects like the
  `QueryClient`; avoid for backend services because it makes tests and vault
  isolation harder.
- **Abstract Factory** - delay until multiple complete backend families exist.
- **Visitor** - delay until Markdown/HTML/AST transforms become complex enough
  to need structured traversal.
- **Mediator** - the current providers already coordinate enough. Add only if
  workspace cross-talk becomes unmanageable.
- **Template Method** - possible for parser pipelines, but composition through
  strategy/adapters is likely clearer.

## Dynamic Programming

Dynamic programming is not a GoF design pattern. It is an algorithmic technique
for overlapping subproblems and optimal substructure. Use it inside specific
algorithms, not as an architecture pattern.

Good fits:

- **Compare/diff**: line diff, block diff, and future version-aware compare.
  Prefer bounded or production-proven algorithms such as Myers or
  patience-style diff instead of naive `O(n*m)` DP tables for large documents.
- **Heading and line lookup memoization**: precompute maps for
  heading-by-line, nearest heading, slug lookup, and search-hit targeting.
- **Markdown/link resolution memoization**: cache repeated relative path and
  asset resolution per document render context.
- **Search snippet/highlight reuse**: memoize repeated query/highlight work for
  current-page results only.
- **Incremental indexing**: use previous file fingerprints to update only
  changed rows instead of rebuilding the full search index.

Bad fits:

- Naive document-wide edit-distance matrices for large Markdown/PDF-extracted
  text.
- DP over every file in a vault during interactive rendering.
- Algorithmic cleverness where Query/cache keys or backend indexing would solve
  the real bottleneck more directly.

## Recommended Application Order

1. **BE Search-4** - Strategy + Factory for search backends; durable SQLite FTS5
   `MATCH`, `bm25()`, and incremental update first.
2. **Extraction lane** - Strategy + Adapter + Factory for Docling/RapidOCR/
   MarkItDown/ViewOnly parsers, with sidecar cache and process-isolated work.
3. **Phase 6.2 FE data loading** - keep route preload policy, add deferred
   reader sidecar data and hit-rate telemetry.
4. **Command shape for vault mutations** - only when move/rename/delete or
   undoable operations become real features.
5. **Static-assets-only service worker** - optional packaging polish after
   route/data behavior is stable.
6. **List virtualization** - apply when real-vault measurements show source,
   document, or library lists are the render bottleneck.

## Non-Goals

- No broad service-worker API cache.
- No mandatory Postgres as part of this guidance.
- No framework pivot.
- No generic pattern rewrite of working code.
- No optimistic annotations/bookmarks until backend version guards exist.
- No naive dynamic-programming diff for large documents.

## References

- Internal:
  - `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
  - `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
  - `ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md`
  - `ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md`
  - `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`
  - `apps/web/src/routes/routePreload.ts`
  - `apps/web/src/features/reader-cache/readerResourceCacheStore.ts`
  - `apps/api/docs_workbench_api/file_parsers/base.py`
  - `apps/api/docs_workbench_api/file_parsers/__init__.py`
  - `apps/api/docs_workbench_api/search_index.py`
- External:
  - Patterns.dev overview: https://www.patterns.dev/
  - PRPL pattern: https://www.patterns.dev/vanilla/prpl/
  - Route-based splitting: https://www.patterns.dev/vanilla/route-based/
  - Prefetch: https://www.patterns.dev/vanilla/prefetch/
  - Bundle splitting: https://www.patterns.dev/vanilla/bundle-splitting/
  - List virtualization: https://www.patterns.dev/vanilla/virtual-lists/
  - Compressing JavaScript: https://www.patterns.dev/vanilla/compression/
