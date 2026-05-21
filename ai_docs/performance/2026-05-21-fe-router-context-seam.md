# FE Router Context Seam (Phase 6.3 follow-on prerequisite)

Date: 2026-05-21 (Asia/Manila)
Status: Complete on lint / build / smoke / new static seam guard / live CDP for Phase 6.1, 6.2, 6.3, reader-cache Query bridge, and router URL compatibility.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`](./2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md).

## Scope

- In: extract the singleton `QueryClient` into its own module.
- In: thread `{ queryClient, getActiveVaultId }` into `createRouter({ context })`.
- In: promote the reader resource cache to a module-level singleton accessible to non-React callers (router loaders), with a test escape hatch.
- In: add a `getActiveVaultId()` selector reading the same persisted workspace key `VaultProvider` consults on first mount.
- In: static guard locking the three seam shapes in place AND failing if a route loader is added before the next slice.
- Out: actually adding any route `loader:` / `beforeLoad:`. The seams enable that work; this slice does not start it.
- Out: moving sidecars (annotations/bookmarks/memory) into loaders.
- Out: promoting `vaultId` into the URL or otherwise changing URL compatibility.

This slice is the prerequisite seam the Phase 6.3 closeout flagged under §"Minimal seam change". It is intentionally not "Phase 6.4" — Phase 6 closed on its acceptance gate in `2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`. This is a routing/architecture micro-slice that unblocks a future loader migration without forcing it.

## Implementation

### Seam 1 — Singleton `QueryClient` in router context

`apps/web/src/lib/queryClient.ts` (new) exports the singleton. Configuration is unchanged from the original inline declaration in `AppProviders.tsx`:

```ts
new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
```

`AppProviders.tsx` now imports the singleton (replacing the inline construction) and continues to wrap the React tree in `<QueryClientProvider client={queryClient}>`. React consumers see no behavior change.

`apps/web/src/routes/router.tsx` upgrades the root route from `createRootRoute` to `createRootRouteWithContext<RouterContext>()` and passes `{ queryClient, getActiveVaultId }` into `createRouter({ context })`. The typed `RouterContext` is exported for future loader use.

### Seam 2 — Reader resource cache singleton

`apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` (new) holds a lazy module-level `ReaderResourceCache` instance plus a `resetReaderResourceCacheForTests()` escape hatch.

`apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` now calls `getReaderResourceCache(queryClient)` instead of `createReaderResourceCache(queryClient)`. The provider keeps its React context, its `useReaderResourceCache()` hook, and the existing referrer-acquiring API surface. Non-React callers (router loaders, later) can import `getReaderResourceCache()` directly and call the existing peek methods (`getDocument`, `getMarks`, `getMemory`) — those are already non-referrer-acquiring synchronous reads, not new surface.

The behavior change is narrow: before this slice the cache was reconstructed on each provider mount (effectively once, since the QueryClient is stable); now it is constructed at most once per process lifetime. No test isolation concern because there are no web unit tests today. The escape hatch is in place for the future test slice described in `FE-PLAN.md §3 Phase 2`.

### Seam 3 — `getActiveVaultId()` selector

`apps/web/src/features/persistence/workspaceStorage.ts` gains `getActiveVaultId(): string | null`, a one-liner wrapper around the existing `loadLastWorkspaceVault()`. It reads `localStorage["docs-workbench.last-workspace.v1"]`, the same key `VaultProvider` uses to seed its initial state on first mount.

Threaded into router context as a **function** (`context: { getActiveVaultId }`), not as a value, so loaders always read the current localStorage state rather than a startup snapshot. This matters because users can rescan mid-session and switch vault.

## Phase 6.3 closeout correction

The Phase 6.3 closeout's §"Minimal seam change" said the slice would "Add a non-React `readerCacheClient` surface to `readerResourceCacheStore.ts` that exposes `peekDocument()`/`peekAnnotations()`/`peekBookmarks()` without acquiring referrers." That was wrong — those methods already exist on the cache as `getDocument`, `getMarks`, and `getMemory`, and they already do not acquire referrers. The only real gap was exposing the **cache instance** to non-React callers. That correction is applied to the Phase 6.3 closeout in this commit so the source-of-truth chain stays consistent.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1989 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `assets/index-Xr8wBcke.js` | initial | 718,586 B | **229,544 B** | 193,681 B |

Initial JS delta versus Phase 6.3: **+195 B raw / +123 B gzip / −48 B brotli**. Well under the +5 KB gzip stop signal. Cumulative initial JS is still **289,476 B gzip below** the Phase 0 baseline of 519,020 B gzip.

The +195 B raw is the new `queryClient.ts` constant export, the new `readerResourceCacheSingleton.ts` module, the new `getActiveVaultId` selector, and the additional router context wiring.

## Verification Commands Run

- `node tools/router-context-seam-policy-check.cjs` — passed.
- `node tools/reader-prefetch-policy-check.cjs` — passed.
- `node tools/reader-sidecar-deferred-policy-check.cjs` — passed.
- `node tools/reader-prefetch-hit-rate-policy-check.cjs` — passed.
- `pnpm --filter @docs-workbench/web lint` — passed (line caps + `tsc --noEmit`).
- `pnpm run smoke:prefetch` — passed; now runs four Phase 6 + seam static guards.
- `pnpm run smoke` — passed.
- `pnpm --filter @docs-workbench/web build` — passed; existing Vite large-chunk warning remains.
- `git diff --check` — passed.

Live CDP gates (web at `127.0.0.1:5173`, API at `127.0.0.1:8787`, Chrome CDP at `127.0.0.1:9333`, synthetic fixture at `/tmp/docs-workbench-runtime-vault`):

- `node tools/reader-prefetch-hit-rate-cdp-check.cjs` — passed. Overall hover-prefetch hit rate 1.0 (1/1), `document-tree-intent` row {hits: 1, waste: 0}. Unchanged.
- `node tools/reader-prefetch-viewonly-cdp-check.cjs` — passed. `view-only/sample-10-page.pdf` hover: 0 `/api/read` calls; `codex/review.md` hover: 1.
- `node tools/reader-sidecar-deferred-cdp-check.cjs` — passed. Reader content paints while target annotations + bookmarks are paused.
- `node tools/reader-cache-query-cdp-check.cjs` — passed. One fresh markdown read, one 304 conditional revalidation, no duplicate fresh read. `prefetch_hit` still emits through the new singleton path.
- `node tools/router-url-compat-cdp-check.cjs` — passed. All 8 direct/legacy URL cases still resolve.

## Changed Files

- `apps/web/src/lib/queryClient.ts` — new. Singleton `QueryClient`.
- `apps/web/src/app/AppProviders.tsx` — imports the singleton instead of constructing inline. No React behavior change.
- `apps/web/src/routes/router.tsx` — `createRootRouteWithContext<RouterContext>()`, `createRouter({ context: { queryClient, getActiveVaultId } })`. Typed `RouterContext` exported.
- `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` — new. Lazy singleton accessor plus `resetReaderResourceCacheForTests()` escape hatch.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` — consumes `getReaderResourceCache(queryClient)` instead of constructing per-render. Same public hook and context.
- `apps/web/src/features/persistence/workspaceStorage.ts` — adds `getActiveVaultId(): string | null` wrapping the existing `loadLastWorkspaceVault()`.
- `tools/router-context-seam-policy-check.cjs` — new static guard for the three seams. Also fails if a route loader is added before the next slice.
- `package.json` — `smoke:prefetch` now runs four Phase 6 + seam static guards.
- `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md` — §"Minimal seam change" corrected to match the actual surface.
- `ai_docs/performance/2026-05-21-fe-router-context-seam.md` — this closeout.

No route component (`ReaderRoute.tsx`, `SearchRoute.tsx`, `CompareRoute.tsx`, `AskRoute.tsx`) is modified. No `loader:` or `beforeLoad:` is added. The seam guard fails the smoke if either appears prematurely.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Phase 6.3 closeout: [`./2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`](./2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md).

## Remaining Risk

- The seams are exposed but unused in production code. A future loader-migration slice is required to actually consume them. The static guard fails fast if someone wires a loader without updating the policy at the same time.
- The reader-cache singleton is now process-level rather than provider-scoped. If a future component-test slice (per FE-PLAN §3 Phase 2) needs isolated cache instances per test, it must call `resetReaderResourceCacheForTests()` between tests. The escape hatch is in place; the wiring is the test author's responsibility.
- `getActiveVaultId()` reads localStorage on every call. That's fine for loader hot paths (synchronous, cached by the browser, sub-microsecond) but means the loader's view of vault can diverge from `VaultProvider` for the few hundred ms between "user clicks Scan" and "VaultProvider state settles". Loaders that consume this should treat the result as advisory and re-read inside the route component if exact synchronization matters.
- The slice ships +123 B gzip with zero observable user benefit yet. The benefit accrues only after a future loader-migration slice. This is acceptable for an enabling seam; document it instead of fighting it.
