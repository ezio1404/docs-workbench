# Reader Performance - Phase 5 Handoff

Date: 2026-05-16
Status: Phase 5-A shipped; `/api/read-bundle` remains gated.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-4-handoff.md`](./2026-05-16-reader-performance-phase-4-handoff.md)
ADR: [`../../docs/2-architecture/adr/002-reader-resource-etag-swr.md`](../../docs/2-architecture/adr/002-reader-resource-etag-swr.md)

## What This Session Shipped

Phase 5-A of the integrated strategy: reader resource ETag plus stale-while-revalidate cache freshness.

### Backend changes

- `apps/api/docs_workbench_api/main.py`
  - Exposes `ETag` through CORS beside `Server-Timing`.
  - Adds `Cache-Control: private, max-age=0, must-revalidate`.
  - Adds stable reader resource ETags for:
    - `/api/read`
    - `/api/annotations`
    - `/api/bookmarks`
    - `/api/ai/memory`
  - Honors `If-None-Match` and returns `304 Not Modified` with no body when the reader resource token matches.
  - Keeps `Server-Timing` on both `200` and `304` responses.
- `apps/api/tests/test_path_registry.py`
  - Verifies `ETag` emission and `304` behavior by direct route invocation.
  - Verifies `/api/read` ETag changes when the source file metadata changes.

### Frontend changes

- `apps/web/src/lib/api.ts`
  - Adds conditional reader-resource request helpers that preserve existing JSON-returning API functions.
  - Handles `304 Not Modified` without trying to parse a JSON body.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - Stores ETags beside document, annotation, bookmark, and memory cache entries.
  - Adds background revalidation methods for cached document, marks, and memory resources.
  - Keeps cache hits immediate, then conditionally revalidates with `If-None-Match`.
  - Emits `swr_not_modified` and `swr_revalidated` through the existing `reader-perf` event stream.
- `apps/web/src/app/AppShell.tsx`
  - Warm document opens still paint from cache immediately.
  - If background document revalidation returns a changed `200`, the mounted reader document is reconciled only when that path is still active.
- `apps/web/src/features/marks/MarksProvider.tsx`
  - Cached marks still render immediately.
  - Background revalidation can refresh annotations/bookmarks without blocking reader paint.
- `apps/web/src/components/AIChatProvider.tsx`
  - Cached file memory still opens immediately.
  - Background revalidation can refresh the AI drawer memory payload.

### Documentation changes

- `docs/2-architecture/adr/002-reader-resource-etag-swr.md`
  - Records the accepted HTTP cache decision.
- `docs/2-architecture/api-contracts.md`
  - Documents reader resource `ETag`, `Cache-Control`, `If-None-Match`, `Server-Timing`, and `304` behavior.
- `docs/2-architecture/data-models.md`
  - Clarifies that the vault fingerprint includes `.airead` reader sidecars for cache invalidation.

## What Behavior Changed

- Warm cache reads remain instant.
- Cached reader resources now have a cheap freshness check.
- A `304` response keeps the local cache entry.
- A changed `200` response replaces the cache entry and reconciles the visible UI when the same resource is still mounted.
- Optional sidecars remain independently cached and revalidated.

## What Phase 5 Did NOT Do

- No `/api/read-bundle`.
- No AI memory precompute.
- No backend metrics store.
- No service worker or browser-cache dependency.
- No full-body content hash ETags; this phase uses local file metadata tokens.
- No live-vault Playwright p95 measurement pass.

## Bundle Gate

`/api/read-bundle` remains gated. Do not add it until Phase 4/5 instrumentation on a representative local vault shows cold document first paint p95 still exceeds the agreed threshold after bounded prefetch and SWR are active.

If that gate is met, write a separate ADR for partial bundle semantics before implementation.

## Open Questions / Risks

- **Metadata ETags are pragmatic, not cryptographic body hashes.** They rely on path, size, and nanosecond mtime. That matches the fingerprint watcher but can miss changes on unusual filesystems.
- **Background revalidation updates mounted state.** The document revalidation path checks the active path before applying; any future multi-vault UI should also compare vault identity.
- **Root unit suite timeout remains unresolved.** The full `pnpm run test:unit` run previously timed out after collection in this sandbox.

## Verification

- `uv run python -m py_compile apps/api/docs_workbench_api/*.py` - passed.
- `pnpm --dir apps/web run lint` - passed (`tsc --noEmit`).
- `UV_CACHE_DIR=/tmp/docs-workbench-uv-cache uv run pytest tests/test_path_registry.py::test_fingerprint_endpoint_includes_reader_sidecars tests/test_path_registry.py::test_reader_resource_endpoints_emit_server_timing tests/test_path_registry.py::test_reader_resource_endpoints_emit_etag_and_honor_if_none_match tests/test_path_registry.py::test_read_etag_changes_when_source_file_changes -q` from `apps/api` - passed (4 tests; pytest cache write warning due sandbox read-only `.pytest_cache`).
- `pnpm run lint` - passed (`turbo run lint`; web TypeScript + API py_compile). Turbo warned that Git status is unavailable because this workspace snapshot is not a normal Git checkout.
- `pnpm run smoke` - passed (API app import + web production build). Vite reported the existing large chunk warning.
- `timeout 120s pnpm run test:unit` - timed out after collecting 105 API tests in this sandbox, matching the Phase 4 suite-level hang.
