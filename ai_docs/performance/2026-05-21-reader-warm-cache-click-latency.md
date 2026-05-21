# Reader Warm-Cache Click Latency

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Reduced cached reader tab/document reopens so they use the in-memory reader cache without immediately issuing the `/api/read`, `/api/annotations`, and `/api/bookmarks` 304 revalidation triplet.
- Removed the visible-library prefetch debounce so library candidates warm immediately when the panel is visible.
- Added TanStack Query-backed marks prefetch for intent hover/focus so annotations and bookmarks are loaded before the open click.
- Added pointer-down active feedback for source-tree document rows so the clicked file responds before the heavier reader render completes.
- Fixed reader URL ownership so pending/intent paths write directly to `/reader?d=...` instead of briefly replacing the URL with bare `/reader` while the new document loads.
- Kept first-open behavior unchanged: uncached documents and sidecars still fetch through the existing deferred reader lanes.
- Kept `/api/read-bundle` out of scope; the existing performance track still gates any backend bundle endpoint on measured need.

## Changed Files

- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` - tracks recent resource validation and skips redundant SWR revalidation inside the fresh window.
- `apps/web/src/features/reader-cache/readerResourceFreshness.ts` - small freshness tracker used by the reader resource cache.
- `apps/web/src/features/reader-cache/readerResourceSidecars.ts` - extracted sidecar path parsing to keep the cache store under the line-count guard.
- `apps/web/src/features/reader-cache/readerMarksPrefetch.ts` - prefetches annotations and bookmarks with `queryClient.prefetchQuery` while delegating fetch/cache writes to the reader resource cache.
- `apps/web/src/features/reader/useReaderPrefetch.ts` - prefetches visible library items immediately instead of waiting on the idle debounce.
- `apps/web/src/features/reader/readerConstants.ts` - removes the now-unused idle prefetch delay constant.
- `apps/web/src/components/DocumentTree.tsx` - marks clicked document rows active on pointer-down for immediate visual feedback.
- `apps/web/src/features/workspace/useAppShellController.ts` - carries the intent path through reader tabs, library, and source tree while the reader document catches up.
- `apps/web/src/features/url-state/useReaderUrlOwnership.ts` - writes the selected pending/intent path into the reader URL and clears stale heading/mark/search params until the loaded document catches up.
- `apps/web/src/routes/ReaderRoute.tsx` - passes the selected reader path into reader URL ownership.
- `apps/web/src/components/reader/readerMarks.ts` - avoids clearing/repainting highlights when there is no highlight work.
- `apps/web/src/features/reader/useReaderLifecycle.ts` - prioritizes the reader document commit and defers auxiliary reader state updates.
- `apps/web/src/lib/queryKeys.ts` - records that reader prefetch can seed marks sidecar query keys.
- `tools/reader-cache-query-cdp-check.cjs` - now asserts cached repeat opens make no conditional reader-resource requests and that click-to-active-row feedback stays under 50 ms.
- `tools/reader-prefetch-hit-rate-cdp-check.cjs` - now verifies hover prefetch includes read/annotations/bookmarks, the following open click makes no mark sidecar requests, and URL replacement keeps the document param.
- `tools/reader-rapid-click-cdp-check.cjs` - stress-clicks visible reader tree rows and fails on hook-order console errors or runtime exceptions.

## Verification

- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `node --check tools/reader-cache-query-cdp-check.cjs` - passed.
- `node --check tools/reader-prefetch-hit-rate-cdp-check.cjs` - passed.
- `node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed; repeat warm open had no cached-click 304s for read/annotations/bookmarks and source-tree click-to-active-row feedback was 0.6 ms against a 50 ms guard. `warmCacheDocumentPaint.p95` was 218.5 ms and remains a reported content-render cost rather than a solved metric.
- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed; hover prefetch fetched read/annotations/bookmarks, the open click made 0 mark sidecar requests, hover-prefetch hit rate stayed 1.0, and the only open-phase URL event was `http://127.0.0.1:5173/reader?d=codex%2Freview.md&h=runtime-review`.
- `node --check tools/reader-rapid-click-cdp-check.cjs` - passed.
- `node tools/reader-rapid-click-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /home/ejanton/personal/projects/finance-suite/ai_docs --click-count 14 --click-delay-ms 200` - passed; clicked through 14 visible rows and landed on `00_paddleocr-lab-blueprint/README.md` with 0 hook-order console errors.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large-chunk warning remains.
- `git diff --check` - passed.
- Chrome DevTools MCP was attempted for the requested timing view, but this environment's MCP could not find stable Chrome at `/opt/google/chrome/chrome`. Timing was verified through the existing headless Chromium CDP path on port 9333.

## Source Of Truth

- `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`
- `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`

## Remaining Risk

- The new freshness window intentionally trades immediate repeated 304 validation for instant cached navigation. External file edits still need the existing scan/fingerprint invalidation path or a later manual refresh if they occur inside the freshness window.
- Live timing was verified on the synthetic runtime vault, not a large real vault.
- Rapid-switch hook-order validation was also run against `/home/ejanton/personal/projects/finance-suite/ai_docs` because that vault contains `00_paddleocr-lab-blueprint/README.md`; the reported hook-order warning did not reproduce after the URL ownership and marks-prefetch changes.
- Full Markdown content paint is still not VS Code-level in the dev harness. The immediate row/tab feedback is now sub-50 ms, but very large documents likely need a larger reader-surface change to preserve or virtualize the rendered content surface.
