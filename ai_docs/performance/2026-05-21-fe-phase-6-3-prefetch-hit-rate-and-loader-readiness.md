# FE Phase 6.3 - Hover-Prefetch Hit-Rate Proof And Route-Loader Readiness

Date: 2026-05-21 (Asia/Manila)
Status: Complete on lint / build / smoke / static hit-rate guard / live CDP hit-rate, view-only, and sidecar-deferred checks.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`](./2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md).

## Scope

- In: prove the existing hover/focus preload path produces measurable prefetch hits on intentful Markdown reader navigation.
- In: static guard locking down the perf-collector wiring that backs the hit-rate measurement.
- In: live CDP guard that fails when the >50% Phase 6 acceptance gate regresses.
- In: written readiness notes for moving sidecar reads (annotations/bookmarks/memory) into TanStack Router loaders.
- Out: any source change to `useReaderPrefetch`, `useReaderLifecycle`, `readerResourceCacheStore`, or the perf collector. The hit-rate wiring already existed after Phase 5/6.1/6.2.
- Out: actually migrating sidecars into router loaders. That requires the seam changes described below and stays open until vault/provider context is available at the route layer.
- Out: real-vault performance claims.

Phase 6 is acceptance-gated by `FE-PLAN.md` §7 row 6: "Hover-prefetch hit rate > 50% on intentful nav; no view-only body fetch on hover." This slice closes both halves.

## Hit-Rate Proof

The reader perf collector (`apps/web/src/features/reader-cache/readerPerfCollector.ts`) already aggregates `prefetch_hit`, `prefetch_waste`, and `prefetch_cancelled` events into a `summary().prefetch.byReason` map keyed by prefetch reason. The store emits `prefetch_hit` on two paths:

- Cache-resident consumption: `readerCache.getDocument()` finds the cached document, looks up `completedDocumentPrefetches.get(key)`, and emits `prefetch_hit` with cause `cache`. Called from `useReaderLifecycle.openDocument()` before `loadDocument()`.
- In-flight consumption: `loadResource()` finds an active prefetch in-flight on a non-prefetch referrer and emits `prefetch_hit` with cause `in-flight`.

The new live CDP check exercises the cache-resident path because it represents the most common hover-then-click pattern.

`tools/reader-prefetch-hit-rate-cdp-check.cjs` (new) scans the synthetic mixed-format vault, clears `docsWorkbenchReaderPerf` storage so the measurement window starts at zero, hovers `codex/review.md` in the source tree (firing `mouseenter` + `focus`, both bound to `onPrefetch` in `apps/web/src/components/DocumentTree.tsx:54-55`), waits 1.5s for the prefetch to land in the document cache, opens the same document via `__APP_TEST_HOOKS__.openDocument`, and reads `window.docsWorkbenchReaderPerf.summary()`.

Acceptance:

- `intentRow.hits >= 1` for reason `document-tree-intent` (the contract: a hovered Markdown row produces an observable hit when opened).
- `overall completed >= 1` and `overall hitRate >= 0.5` (the FE-PLAN §7 gate).

Observed:

```json
{
  "acceptance": {
    "intentHits": 1,
    "minHitRate": 0.5,
    "overallCompleted": 1,
    "overallHitRate": 1,
    "overallHits": 1,
    "overallWasteRate": 0
  },
  "prefetchByReason": {
    "document-tree-intent": {
      "cancelled": 0,
      "completed": 1,
      "hits": 1,
      "waste": 0,
      "wasteRate": 0
    }
  },
  "sidecarHydrationStarted": 1,
  "targetDocument": "codex/review.md"
}
```

Hit rate on intentful Markdown navigation is 1.0 (1 hit / 1 completed). The Phase 6.2 `sidecarHydrationStarted` counter still emits exactly once, confirming the sidecar-deferred lane is unaffected.

The 1.5s settle window is intentional. The Phase 0/1 synthetic vault is local and document bodies land in tens of milliseconds, so the cache-resident path always wins on this fixture. The race-into-in-flight path (`prefetch_hit`/`in-flight`) remains a possible second hit reason on slower vaults but is not asserted here. It is observable through the same summary if a future check needs it.

The synthetic fixture only contains one Markdown body small enough to win a hover race; making the gate "intent + overall" rather than "every hover" is the right granularity for this fixture.

## View-Only And Sidecar Invariants Still Hold

The Phase 6.1 invariant (view-only hover does not call `/api/read`) and the Phase 6.2 invariant (sidecars stay deferred outside `ReaderRoute`/`useReaderLifecycle`) were re-checked live against the same fixture in the same session:

| Check | Result |
|---|---|
| `node tools/reader-prefetch-viewonly-cdp-check.cjs` | Pass. `view-only/sample-10-page.pdf` hover triggered 0 `/api/read` calls. `codex/review.md` hover triggered 1. |
| `node tools/reader-sidecar-deferred-cdp-check.cjs` | Pass. Paused `/api/annotations` and `/api/bookmarks` for `guides/markdown-with-image.md`; reader content still painted before sidecar release. |

The new hit-rate check does not weaken either invariant.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1988 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `assets/index-atvHZncL.js` | initial | 718,391 B | **229,421 B** | **193,729 B** |

Initial JS delta versus Phase 6.2: 0 B. This slice ships only test infra (one new policy guard, one new CDP check) and a single `package.json` script change. No application source is modified.

Cumulative initial JS is **229,421 B gzip**, still **289,599 B gzip below** the Phase 0 baseline of 519,020 B gzip.

## Route-Loader Readiness

The handoff names the blocker: route loaders cannot access vault/provider context without duplicating reader-cache ownership. This section pins down exactly what would need to move and why each option is unattractive today.

### What a loader-driven sidecar lane would need

`apps/web/src/routes/router.tsx` mounts `AppProviders` as the root route's `component`, not as router-level `context`. TanStack Router loaders receive `context` from `createRouter({ context })` or parent `beforeLoad`/`loader` returns. Today they receive `undefined`. For a route loader to call `queryClient.ensureQueryData(qk.reader.document(vaultId, path))` it would need:

1. `queryClient` available at `createRouter` time. The singleton exists in `apps/web/src/App.tsx` and could be threaded through `createRouter({ context: { queryClient } })`. Cheap.
2. `vaultId` resolvable inside `beforeLoad`. Today `vaultId` lives in `VaultProvider` React state and is not in the URL or in any router-visible location. There are two seams:
   - Move `vaultId` into the URL (path segment or search param). Adds URL surface area and re-opens the URL parity gate that Phase 4 just closed. Also forces a redirect on first scan, since the URL must reflect a vault before reader/search/compare/ask can hydrate.
   - Read `vaultId` from `localStorage` (`docs-workbench.last-workspace.v1`) inside `beforeLoad`. Avoids URL changes, but the loader's view of vault would diverge from `VaultProvider` during scan transitions.
3. A reader-cache read API that loaders can call without holding referrers. `ReaderResourceCacheProvider` deliberately owns referrer scopes so that React unmounts release entries through `clearReferrerScope`. A loader has no React lifecycle, so calling `loadAnnotations()` directly would either (a) leak a referrer permanently or (b) require the loader to release explicitly in `onLeave` — a contract the current cache does not have.

### Minimal seam change before loader migration is safe

The smallest viable change set (**landed on 2026-05-21 in [`./2026-05-21-fe-router-context-seam.md`](./2026-05-21-fe-router-context-seam.md)**, see the correction note below):

1. Promote the singleton `QueryClient` into `createRouter({ context: { queryClient } })`.
2. Expose the existing reader-cache instance to non-React callers via a module-level `getReaderResourceCache(queryClient)` accessor. The cache already exposes synchronous, non-referrer-acquiring peeks (`getDocument`, `getMarks`, `getMemory`); the seam is *instance access*, not a new peek API.
3. Resolve the vault-id question. Recommended: a small `getActiveVaultId()` selector that reads the same source as `VaultProvider`'s initial state (`docs-workbench.last-workspace.v1`) and is exposed through router context. This avoids URL churn but keeps the loader's vault aligned with the persisted user choice. The provider remains authoritative during scan transitions.

**Correction (2026-05-21):** When this section was first written, it called for a "non-React `readerCacheClient` surface that exposes `peekDocument()`/`peekAnnotations()`/`peekBookmarks()`." That assumption was wrong — the cache's existing `getDocument` / `getMarks` / `getMemory` methods are already those peeks and they already do not acquire referrers. The real gap was exposing the **cache instance** to non-React callers. The follow-on seam slice landed that smaller change.

With those three seams in place, an `annotationsLoader` for `ReaderRoute` could call `queryClient.ensureQueryData({ queryKey: qk.reader.annotations(vaultId, path), queryFn: () => getReaderResourceCache(queryClient).getMarks(vaultId, path) })` without crossing the reader-cache ownership boundary.

### What would still be deferred until after that

- `<Await>` UI integration. The current reader UI renders annotations/bookmarks from `MarksProvider` state. Routing through a router-loader-backed Query would require either keeping `MarksProvider` as the source of truth (using `useQuery` internally) or rewriting the consumers. The Phase 6.2 closeout's "do not move annotations/bookmarks/memory into router loaders until the vault/provider context and reader-cache ownership boundary are solved" constraint is still binding.
- AI streaming state. Per `FE-PLAN.md` §1.2 and the Phase 6 constraints, the `AIChatProvider` reducer stays reducer-driven. Loaders cannot own token streams.
- Optimistic UI. Blocked on BE + DB document versioning (FE Phase 8). Loader migration does not unblock it.

### Why this is not Phase 6.4

The remaining work crosses the reader-cache public boundary, requires a new vault-id selector, and would force a re-run of the URL parity gate from Phase 4. That is a routing/architecture slice in its own right and is not gated by Phase 6. Calling it "Phase 6.4" would create the wrong expectations. The right place to schedule it is between FE Phase 7 (operational routes, where loader-driven hydration is actually useful) and FE Phase 8 (optimistic UI, which needs BE + DB versioning first).

## Verification Commands Run

- `node tools/reader-prefetch-hit-rate-policy-check.cjs` - passed.
- `node tools/reader-prefetch-policy-check.cjs` - passed.
- `node tools/reader-sidecar-deferred-policy-check.cjs` - passed.
- `node --check tools/reader-prefetch-hit-rate-cdp-check.cjs` - passed.
- `node --check tools/reader-prefetch-viewonly-cdp-check.cjs` - passed.
- `node --check tools/reader-sidecar-deferred-cdp-check.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including line caps and `tsc --noEmit`.
- `pnpm run smoke:prefetch` - passed; now runs three Phase 6 static guards.
- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed (hit rate 1.0).
- `node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed.
- `node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large-chunk warning remains.
- `pnpm run smoke` - passed.
- `git diff --check` - passed.

## Changed Files

- `tools/reader-prefetch-hit-rate-policy-check.cjs` - new static guard locking down the perf-collector wiring (`prefetch_hit` emission from `getDocument` and `loadResource` in-flight, `byReason` aggregation, `DocumentTree` hover/focus binding, `useReaderPrefetch` -> `readerCache.prefetchDocument` forwarding).
- `tools/reader-prefetch-hit-rate-cdp-check.cjs` - new live CDP guard enforcing the >50% hover-prefetch hit-rate acceptance gate.
- `package.json` - `smoke:prefetch` now runs three Phase 6 static guards.
- `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md` - this closeout.

No `apps/web/src/**` source changes. The perf wiring this slice depends on landed in Phases 5/6.1/6.2.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous closeout: [`./2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`](./2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md).

## Remaining Risk

- The hit-rate gate is measured on a synthetic mixed-format fixture. Real-vault runtime metrics remain recommended before product-level performance claims. The Phase 0 deferred item still applies.
- The CDP check asserts the cache-resident hit path. A future regression that broke the `loadResource` in-flight path (`prefetch_hit`/`in-flight`) without also breaking the cache path would not surface here. The static guard covers both emit sites, so a code-level regression is still caught.
- The live gate is N=1 (one hover, one open). It discriminates "prefetch totally broken" from "prefetch working," but does not catch partial degradations (e.g. queue churn that drops every other prefetch). A future slice could sweep multiple Markdown documents and assert an aggregate rate; that requires either a larger Markdown corpus in the synthetic fixture or moving to a real-vault rerun.
- The route-loader readiness section is design analysis, not implementation. Scheduling loader migration requires its own slice with explicit acceptance criteria around vault context, referrer ownership, and URL parity.
