# FE Sidecar Query Consumer Migration

Date: 2026-05-21 (Asia/Manila)
Status: Complete on lint, build, repo smoke, and static guard gates.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-21-fe-reader-route-loader-cached-sidecars.md`](./2026-05-21-fe-reader-route-loader-cached-sidecars.md).

## Scope

- In: migrate mounted sidecar consumers to read TanStack Query sidecar keys when loader-seeded data is present.
- In: keep `MarksProvider` as the annotations/bookmarks fetch and revalidation owner.
- In: keep `AIChatProvider` as the drawer-open selected-file memory fetch owner.
- In: clear mirrored sidecar Query keys when the reader cache invalidates or evicts sidecar entries.
- In: update static guards so the Query-consumer contract remains enforced.
- Out: fetching sidecars from `ReaderRoute` or `readerRouteLoader`.
- Out: moving Search, Compare, or Ask to route loaders.
- Out: FE Phase 7 operational routes, which remain blocked on BE/DB route data.

## Implementation

`MarksProvider` now checks `qk.reader.annotations(vaultId, path)` and
`qk.reader.bookmarks(vaultId, path)` before starting a sidecar load. Query hits
prime only missing reader-cache entries; existing reader-cache hits still win so
ETag state is not clobbered. Successful loads, revalidations, and mutation-side
updates mirror data back into Query.

`AIChatProvider` now checks `qk.reader.memory(vaultId, path)` when the drawer is
open in Reader mode. Existing reader-cache memory hits still win and are mirrored
to Query; Query memory is used only when the reader cache misses.

`readerSidecarQueryBridge.ts` centralizes sidecar Query invalidation helpers.
The reader cache clears annotation/bookmark/memory Query keys when sidecar cache
entries are cleared, invalidated, or evicted, preventing stale Query data from
resurrecting invalidated sidecars.

## Changed Files

- `apps/web/src/features/marks/MarksProvider.tsx` - consumes loader-seeded annotation/bookmark Query data and mirrors successful updates.
- `apps/web/src/features/ai/AIChatProvider.tsx` - consumes loader-seeded memory Query data when the AI drawer opens.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` - clears mirrored sidecar Query keys on invalidation and eviction.
- `apps/web/src/features/reader-cache/readerSidecarQueryBridge.ts` - new shared sidecar Query invalidation helper.
- `apps/web/src/lib/queryKeys.ts` - updated sidecar ownership note.
- `tools/reader-sidecar-deferred-policy-check.cjs` - enforces sidecar Query consumers and invalidation guard tokens.
- `tools/reader-cache-query-bridge-check.cjs` - refreshed the provider assertion for the existing reader-cache singleton seam.

## Verification Commands Run

- `node tools/reader-sidecar-deferred-policy-check.cjs` - passed.
- `node --check tools/reader-cache-query-bridge-check.cjs` - passed.
- `node tools/reader-cache-query-bridge-check.cjs` - passed.
- `node tools/router-context-seam-policy-check.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large-chunk warning remains. Initial JS: 721,175 B raw / 230,175 B gzip / 194,394 B brotli.
- `pnpm run smoke` - passed.
- precise zlib bundle check - passed; `index-BTLKJXon.js raw=721175 gz=230175 br=194394`.
- `git diff --check` - passed.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) Phase 6.
- Long-form status: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Phase ledger: [`../_ARCHIVE/tracking/upgrade-plan-phase-ledger.md`](../_ARCHIVE/tracking/upgrade-plan-phase-ledger.md).

## Remaining Risk

- No live CDP sidecar-consumer smoke was run in this session. Existing static
  guards, build, and repo smoke passed.
- FE Phase 7 remains blocked until BE/DB provide `/indexing` and
  `/documents/$documentId` route data.
- Real-vault runtime metrics are still recommended before product-level
  performance claims.
