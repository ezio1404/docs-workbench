# Reader Performance - Phase 4 Handoff

Date: 2026-05-16
Status: Phase 4 shipped on this branch; Phase 5 remains gated.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-3-handoff.md`](./2026-05-16-reader-performance-phase-3-handoff.md)

## What This Session Shipped

Phase 4 of the integrated strategy - "path-level invalidation and metrics."

### Frontend changes

- `apps/web/src/features/vault/useVaultFingerprintWatch.ts`
  - Fingerprint polling now computes sorted changed path lists, not only a count.
  - The watcher reports `{ count, paths }`, with `paths: null` reserved for unavailable path-level detail.
- `apps/web/src/features/vault/VaultProvider.tsx`
  - Stores `changedFilePaths` beside `changedFileCount`.
  - Keeps the existing changed-count UI behavior intact.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - Added `invalidatePaths(vaultId, paths)`.
  - Source document changes evict document, annotation, bookmark, and AI memory cache entries for that source.
  - `.airead/annotations/...annotations.json` changes evict only the annotation cache for the source document.
  - `.airead/bookmarks/...bookmarks.json` changes evict only the bookmark cache for the source document.
  - `.airead/memory/...chat.md` changes evict only the AI memory cache for the source document.
  - `paths: null` falls back to full resource-cache clear while preserving the provider shell.
- `apps/web/src/app/AppShell.tsx`
  - Applies changed-path invalidation when the watcher reports changes.
  - Emits `click_to_document_paint_ms` after reader document application.
  - Emits `stale_response_ignored` when latest-wins open logic drops a stale read result.
- `apps/web/src/features/marks/MarksProvider.tsx`
  - Emits `marks_hydration_ms`.
  - Emits `sidecar_hydration_error` separately for annotation and bookmark failures.
- `apps/web/src/features/reader-cache/readerPerf.ts`
  - New `emitReaderPerf(...)` helper.
  - Emits `window.dispatchEvent(new CustomEvent("reader-perf", { detail }))`.
  - Emits `console.debug("[reader-perf]", detail)` in dev builds.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - Emits `cache_hit`, `prefetch_hit`, `prefetch_cancelled`, `prefetch_waste`, `stale_response_ignored`, and `aborted_request` from the shared cache layer.

### Backend changes

- `apps/api/docs_workbench_api/main.py`
  - Adds `Server-Timing` CORS exposure.
  - Adds `Server-Timing` headers on:
    - `/api/read` as `read`
    - `/api/annotations` as `annotations`
    - `/api/bookmarks` as `bookmarks`
    - `/api/ai/memory` as `ai_memory`
  - Updates `/api/fingerprint` to include reader sidecar files under:
    - `.airead/annotations/**/*.annotations.json`
    - `.airead/bookmarks/**/*.bookmarks.json`
    - `.airead/memory/**/*.chat.md`
  - Keeps `/api/scan` unchanged; sidecars still do not appear as reader documents.
- `apps/api/tests/test_path_registry.py`
  - Adds direct tests for reader sidecar fingerprint inclusion.
  - Adds direct tests for `Server-Timing` emission on the four reader-resource endpoints.

## What Behavior Changed

- **Cache invalidation is narrower.** Watch refresh can now evict only changed reader resource keys instead of clearing all reader resources when path-level data is available.
- **Sidecar changes can invalidate the right cache lane.** External `.airead` edits to annotations, bookmarks, or file memory are visible to fingerprint polling.
- **Reader performance events are observable without a backend metrics endpoint.** Dev tools can listen for `reader-perf` window events or read dev console debug output.
- **Backend route timing is inspectable in browser/network tooling.** The critical reader resource endpoints now expose `Server-Timing`.

## What Phase 4 Did NOT Do

- No `/api/read-bundle`.
- No ETag/SWR or `If-None-Match` handling.
- No backend metrics endpoint.
- No persisted metrics store.
- No path-level scan response contract; changed paths are exposed through the fingerprint/watch flow.
- No Playwright/live-vault timing collection.

## Phase 5 Gate

Phase 5 remains gated by real measurements from this Phase 4 instrumentation. Do not start `/api/read-bundle`, ETag/SWR, or 304 handling until representative local-vault data shows cold document first paint p95 still exceeds 250 ms after bounded prefetch.

If the gate is met, write an ADR under `docs/2-architecture/adr/` before changing HTTP cache semantics.

## Open Questions / Risks

- **Root unit suite timeout in this sandbox.** The full `pnpm run test:unit` run timed out after collecting tests. A targeted TestClient run also hung before reaching the new assertions, so the new backend assertions were written and verified by direct route/helper invocation.
- **Metrics are emitted, not aggregated.** Phase 4 creates observable events; it does not calculate p95, prefetch waste rate, or dashboards.
- **Path invalidation is only as fresh as polling.** The watcher still polls every 15 seconds.
- **Active document refresh is manual.** Invalidating a changed active document's cached data does not forcibly reload the mounted reader content.
- **Large bundle warning remains pre-existing.** `vite build` still warns about chunks over 500 kB because PDF/Office viewer dependencies are bundled into the main web build.

## Verification

- `pnpm --dir apps/web run lint` - passed (`tsc --noEmit`).
- `UV_CACHE_DIR=/tmp/docs-workbench-uv-cache uv run pytest tests/test_path_registry.py::test_fingerprint_endpoint_includes_reader_sidecars tests/test_path_registry.py::test_reader_resource_endpoints_emit_server_timing -q` from `apps/api` - passed (2 tests; pytest cache write warning due sandbox read-only `.pytest_cache`).
- `pnpm run lint` - passed (`turbo run lint`; web TypeScript + API py_compile).
- `timeout 120s pnpm run test:unit` - timed out after test collection in this sandbox.
- `pnpm run smoke` - passed (API app import + web production build). Vite reported the existing large chunk warning.
