# FE Phase 5 - Reader Cache Query Wrap

Date: 2026-05-20 (Asia/Manila)
Status: Complete on lint / build / smoke / static Query-bridge guard / live CDP reader-cache ETag check.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 5.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-20-fe-phase-4-2-route-url-ownership.md`](./2026-05-20-fe-phase-4-2-route-url-ownership.md).

## Scope

- In: wrap document body fetches inside the existing reader resource cache with TanStack Query.
- In: keep the public `ReaderResourceCacheProvider` / `useReaderResourceCache()` API unchanged.
- In: preserve priority prefetch queueing, concurrency caps, referrer-scoped holds, abort handling, ETag conditional revalidation, and cache invalidation helpers.
- In: mirror reader document bodies into `qk.reader.document(vaultId, path)` while keeping the reader cache as the only consumer-facing entry point.
- Out: migrating annotations, bookmarks, AI memory, compare, or AI session detail reads.
- Out: replacing the reader cache scheduler with Query observers.

## Implementation

`ReaderResourceCacheProvider` now receives the app `QueryClient` with `useQueryClient()` and creates the reader cache with that client. The previous large provider file was split so the provider stays as a small context shell and the cache implementation lives in:

```text
apps/web/src/features/reader-cache/readerResourceCacheStore.ts
apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts
```

The bridge is intentionally narrow:

- `fetchDocumentResource()` calls `queryClient.fetchQuery()` with `qk.reader.document(vaultId, path)`.
- The query function still uses `readDocumentConditional()`, including `If-None-Match` for SWR revalidation.
- `304 Not Modified` returns the existing reader-cache or Query-cached document body and reports `status: "not_modified"` back to the cache.
- `setDocument()`, path invalidation, full invalidation, and cache eviction mirror into Query with `setQueryData()` / `removeQueries()`.

The reader cache remains the behavior owner. Query is now the bottom fetch/cache layer for document bodies only.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1987 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 164 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-DCzpTQ_f.js` | initial | 715,607 | **228,582** | **192,968** |

Initial JS delta:

| Metric | Phase 4.2 | Phase 5 | Delta |
|---|---:|---:|---:|
| Raw | 714,118 B | 715,607 B | +1,489 B |
| Gzip | 228,166 B | 228,582 B | +416 B |
| Brotli | 192,877 B | 192,968 B | +91 B |

The Phase 5 wrapper stays below the +5 KB initial-gzip stop signal and remains 290,438 B gzip below the Phase 0 baseline of 519,020 B.

## Cache And ETag Audit

Live CDP reader-cache check against `/tmp/docs-workbench-runtime-vault`:

| Path | Observed reads | Result |
|---|---:|---|
| `guides/markdown-with-image.md` | 1 fresh `200`, 1 conditional `304` | Passed |
| `base/review.md` | 1 fresh `200` | Passed |
| `README.md` | 1 fresh `200` from scan restore | Passed |

The guard disables Chrome's HTTP cache, clears saved workspace state in the test page, waits for scan restore to settle, then opens markdown -> review -> markdown. This verifies that tab churn does not create duplicate fresh reads for the same `(vaultId, path)` and that the reader cache still performs explicit ETag revalidation.

## Line Delta

| File | Phase 4.2 | Phase 5 | Delta |
|---|---:|---:|---:|
| `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` | 894 | 30 | -864 |
| `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` | 0 | 894 | +894 |
| `apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts` | 0 | 75 | +75 |

`readerResourceCacheStore.ts` is intentionally close to the 900-line feature-file cap. New reader-cache helper logic should go into sibling modules, not back into the store.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web lint` - passed, including feature line cap and `tsc --noEmit`.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large chunk warning remains.
- `pnpm run smoke` - passed.
- `node --check tools/reader-cache-query-bridge-check.cjs` - passed.
- `node tools/reader-cache-query-bridge-check.cjs` - passed.
- `node --check tools/reader-cache-query-cdp-check.cjs` - passed.
- `node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed.
- `git diff --check` - passed.

## Changed Files

- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` - small context shell; injects the app `QueryClient`.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` - reader cache implementation split out; document fetch/load/revalidate/invalidation paths now call the Query bridge.
- `apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts` - new Query bridge for `qk.reader.document(vaultId, path)`.
- `apps/web/src/lib/queryKeys.ts` - documents that `reader.document` is Query-backed internally but still reader-cache-owned at the public boundary.
- `tools/reader-cache-query-bridge-check.cjs` - static guard for the Phase 5 ownership boundary.
- `tools/reader-cache-query-cdp-check.cjs` - live CDP guard for duplicate-read and ETag behavior under reader tab churn.
- `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md` - this closeout.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 5.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous closeout: [`./2026-05-20-fe-phase-4-2-route-url-ownership.md`](./2026-05-20-fe-phase-4-2-route-url-ownership.md).

## Remaining Risk

- `readerResourceCacheStore.ts` is close to the 900-line feature cap at 894 lines; further cache work should be split into helpers.
- The live CDP guard uses the synthetic mixed-format fixture. Real-vault runtime metrics remain recommended before product-level performance claims.
- Annotations, bookmarks, and AI memory still use the reader cache's direct conditional helpers. That is intentional Phase 5 scope control.
