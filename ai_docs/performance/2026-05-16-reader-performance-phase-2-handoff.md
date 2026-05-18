# Reader Performance - Phase 2 Handoff

Date: 2026-05-16
Status: Phase 2 shipped on this branch; Phases 3-5 remain deferred by the integrated strategy gates.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-1-handoff.md`](./2026-05-16-reader-performance-phase-1-handoff.md)

## What This Session Shipped

Phase 2 of the integrated strategy - "cache lifecycle."

### Frontend changes

- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` - new shared reader resource cache.
  - Owns document, annotations, bookmarks, and AI memory caches keyed by `vaultId:path`.
  - Applies bounded LRU caps from the strategy doc: 30 documents, 100 annotation entries, 100 bookmark entries, and 30 AI memory entries.
  - Tracks referrers by scope for the active reader document, open reader tabs, compare panes, and AI memory drawer.
  - Keeps entries that still have referrers or in-flight requests, so cache pressure evicts only unreferenced work.
  - Owns `AbortController` instances for document, marks, and memory requests.
  - Dedupes in-flight requests so later Phase 3 prefetch can share a read already started by click-open.
  - Provides full cache clear for scan refresh and marks-only clear for marks reset.
- `apps/web/src/App.tsx` - wraps the reader/marks/app shell subtree in `ReaderResourceCacheProvider`.
- `apps/web/src/app/AppShell.tsx`
  - Removed the local `readDocumentCacheRef`.
  - Uses the shared cache for document cache hits, document fetches, active request release, and scan-refresh full clear.
  - Registers reader tab, active reader document, and compare pane referrers.
- `apps/web/src/features/marks/MarksProvider.tsx`
  - Removed the local paired `marksCacheRef`.
  - Uses shared per-resource annotation and bookmark caches.
  - A successful annotation sidecar can now remain cached even if bookmark hydration fails, and the reverse is also true.
  - Marks request abort/release is delegated to the shared cache.
- `apps/web/src/components/AIChatProvider.tsx`
  - Removed the local AI memory cache.
  - Uses the shared memory cache and registers the drawer as a memory referrer while open.
  - Refreshes cached file memory after a successful reader-mode AI run.

## What Behavior Changed

- **Document cache ownership is centralized.** Warm reader tab opens still paint from cache, but AppShell no longer owns the cache map directly.
- **Marks caching is now per-resource.** Annotation and bookmark sidecars no longer have all-or-nothing cache behavior.
- **Optional AI memory uses the same lifecycle.** The AI drawer still lazy-loads memory only when needed, but memory entries now share the same cap, clear, and referrer lifecycle as reader resources.
- **Scan refresh clears all reader resources.** This keeps Phase 2 conservative until Phase 4 path-level invalidation lands.

## What Phase 2 Did NOT Do

- No prefetch UI wiring. Phase 3 still owns hover/focus, adjacent tab, pagination, visible-row, and idle prefetch.
- No path-level invalidation. Cache clear is still full clear on scan refresh.
- No metrics events. Phase 4 still owns `click_to_document_paint_ms`, `marks_hydration_ms`, cache hit, prefetch, stale response, abort, and sidecar error telemetry.
- No backend HTTP contract changes. `/api/read-bundle`, ETag/SWR, and partial bundle semantics remain Phase 5 gated work.
- No new web unit test harness. The current web `test` command is still `tsc --noEmit`.

## Phase 3 Starting Point

Use `ReaderResourceCacheProvider` as the only prefetch data path. Phase 3 should call the shared cache instead of adding component-local prefetch maps.

Recommended next wiring order:

1. Intent prefetch for `ReaderPagination` previous/next links.
2. Hover/focus prefetch in `DocumentTree` and `ReaderTabs`.
3. Adjacent open reader tab prefetch.
4. Visible-row and recent/pinned prefetch behind an idle queue.

Guardrails from the strategy doc still apply: max 2 concurrent prefetches, no prefetch during scan refresh, low-priority abort when click-open needs the lane, and no unbounded hidden prefetch.

## Open Questions / Risks

- **Referrer granularity is coarse.** Compare pane referrers are registered now, but compare panes do not yet read through the document cache. This is intentional preparation for Phase 3, not a behavior change for compare.
- **LRU caps are heuristics.** The caps match the integrated strategy starting points, but Phase 4 metrics should decide whether they are too low or too high.
- **No browser interaction smoke in this session.** The production build passed, but no Playwright path opened a live vault and clicked through rapid tab switching.
- **Large bundle warning remains pre-existing.** `vite build` still warns about chunks over 500 kB because PDF/Office viewer dependencies are bundled into the main web build.

## Verification

- `pnpm --dir apps/web run lint` - passed (`tsc --noEmit`).
- `pnpm run lint` - passed (`turbo run lint`; web TypeScript + API py_compile).
- `pnpm run test:unit` - passed (101 backend pytest cases + web `tsc --noEmit`).
- `pnpm run smoke` - passed (API app import + web production build). Vite reported the existing large chunk warning.
