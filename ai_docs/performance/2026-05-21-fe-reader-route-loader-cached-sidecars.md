# FE ReaderRoute Loader Cached Sidecar Seed

Date: 2026-05-21 (Asia/Manila)
Status: Complete on pre-pickup gate, lint, build, smoke, static guards, and live CDP compatibility gates.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-21-fe-router-context-seam.md`](./2026-05-21-fe-router-context-seam.md).

## Scope

- In: migrate `ReaderRoute` to declare a TanStack Router `loader`.
- In: pass only the resolved reader document path through `loaderDeps` so annotation/bookmark/heading/search URL updates do not retrigger loader work.
- In: resolve `vaultId` through router context via `context.getActiveVaultId()`.
- In: seed TanStack Query with already-cached annotations, bookmarks, and memory peeks from the reader-cache singleton.
- In: relax `tools/router-context-seam-policy-check.cjs` only for the reader route while keeping Search, Compare, and Ask guarded.
- In: extend the sidecar-deferred policy guard so the new loader cannot call direct sidecar APIs or referrer-acquiring `loadMarks` / `loadMemory`.
- Out: fetching sidecars from the route loader. The loader uses `getMarks()` / `getMemory()` peeks only.
- Out: changing `MarksProvider`, `AIChatProvider`, `ReaderResourceCacheProvider`, or any public provider hook.
- Out: migrating Search, Compare, or Ask route loaders.
- Out: real-vault performance claims.

This is the first router-loader migration slice after the 2026-05-21 router-context seam. It proves the route layer can use the new seams without changing reader behavior or weakening the Phase 6.2 sidecar-deferred invariant.

## Implementation

`apps/web/src/routes/router.tsx` now declares:

```ts
loaderDeps: readerRouteLoaderDeps,
loader: readerRouteLoader,
```

on the `readerRoute` only. `readerRouteLoaderDeps()` resolves compact `d` / `doc`
search params to `{ path }` before the loader runs. The first implementation
passed the full compact search object through `loaderDeps`; that was corrected
the same day because `an`, `bm`, `h`, `r`, `q`, and `sh` are reader UI state and
should not rerun the route loader.

`apps/web/src/routes/readerRouteLoader.ts` resolves the active reader path from compact `d` / `doc` search params, reads the active vault id from `context.getActiveVaultId()`, and calls:

- `getReaderResourceCache(context.queryClient).getMarks(vaultId, path)`,
- `getReaderResourceCache(context.queryClient).getMemory(vaultId, path)`,
- `context.queryClient.ensureQueryData(...)` only when a cache lookup is already a hit.

Cache misses intentionally no-op. That keeps the route loader from becoming a second sidecar fetch owner. `MarksProvider` and `AIChatProvider` still own fetching until a later consumer migration decides whether to read these Query keys.

`apps/web/src/lib/queryKeys.ts` now documents this intermediate ownership state: reader document bodies are owned by the reader-cache Query bridge; reader sidecar keys may be seeded by `ReaderRoute`, but provider fetch ownership is unchanged.

## Guard Relaxation

`tools/router-context-seam-policy-check.cjs` now requires the reader route loader and still forbids `loader:` / `beforeLoad:` on Search, Compare, and Ask route definitions. Component modules are also still forbidden from declaring loaders.

`tools/reader-sidecar-deferred-policy-check.cjs` now scans `readerRouteLoader.ts` and forbids:

- direct `getAnnotations`,
- direct `getBookmarks`,
- direct `getAiMemory`,
- `loadMarks`,
- `loadMemory`.

The allowed surface is the non-referrer-acquiring reader-cache peek path.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1991 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `assets/index-DcCDK6GE.js` | initial | 719,515 B | **230,252 B** | 194,127 B |

Initial JS delta remains below the +5 KB gzip stop signal. Cumulative initial JS is still about **288.8 KB gzip below** the Phase 0 baseline of 519,020 B gzip.

## Verification Commands Run

Pre-pickup gate from `HANDOFF-CODEX-2026-05-21.md`:

- seam file/export checks — passed.
- `pnpm run smoke:prefetch` — passed; four static guards.
- `pnpm --filter @docs-workbench/web lint` — passed.
- `pnpm --filter @docs-workbench/web build` — passed.
- `git diff --check` — passed.

Post-change static and build gates:

- `node --check tools/router-context-seam-policy-check.cjs` — passed.
- `node --check tools/reader-sidecar-deferred-policy-check.cjs` — passed.
- `node tools/router-context-seam-policy-check.cjs` — passed.
- `node tools/reader-sidecar-deferred-policy-check.cjs` — passed.
- `pnpm --filter @docs-workbench/web lint` — passed.
- `pnpm run smoke:prefetch` — passed.
- `node --check tools/reader-prefetch-viewonly-cdp-check.cjs` — passed.
- `node --check tools/reader-sidecar-deferred-cdp-check.cjs` — passed.
- `node --check tools/reader-prefetch-hit-rate-cdp-check.cjs` — passed.
- `pnpm --filter @docs-workbench/web build` — passed; existing Vite large-chunk warning remains.
- `pnpm run smoke` — passed.
- precise zlib bundle check — passed; `raw=719515 gz=230252 br=194127`.
- `git diff --check` — passed.

Live CDP gates (existing dev server/API at `127.0.0.1:5173` / `127.0.0.1:8787`, temporary headless Chromium CDP at `127.0.0.1:9333`, synthetic fixture at `/tmp/docs-workbench-runtime-vault`):

- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed. Overall hover-prefetch hit rate 1.0 (1/1), `document-tree-intent` row `{ hits: 1, waste: 0 }`.
- `node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed on rerun. The first run timed out waiting for the fixture after scan; no code changed before rerun. Final result: `view-only/sample-10-page.pdf` hover made 0 `/api/read` calls; `codex/review.md` hover made 1.
- `node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed. Reader content painted while target annotations + bookmarks were paused.
- `node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed. One fresh markdown read, one 304 conditional revalidation, no duplicate fresh read.
- `node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` — passed. All 8 direct/legacy URL cases still resolve.
- `FIXTURE_PATH=/tmp/docs-workbench-link-fixture-clean node /tmp/docs-workbench-reader-interactions-check.mjs` — passed. Clean fixture created an annotation, created a bookmark, and opened an internal markdown link at `/reader?d=notes%2Ftarget.md&h=clean-target-heading`.

## Changed Files

- `apps/web/src/routes/readerRouteLoader.ts` — new reader route loader; seeds Query from cached sidecar peeks only.
- `apps/web/src/routes/router.tsx` — reader route now passes `loaderDeps` and declares `loader: readerRouteLoader`.
- `apps/web/src/features/reader/markdownClick.ts` — markdown document links now activate Reader through the route-aware workspace page activator.
- `apps/web/src/features/workspace/useAppShellController.ts` — passes the route-aware Reader activator into markdown click handling and exposes a dev-only `scanPath()` hook for CDP gates.
- `apps/web/src/lib/queryKeys.ts` — documents the intermediate sidecar ownership state.
- `tools/router-context-seam-policy-check.cjs` — surgically relaxes the reader route and keeps other routes guarded.
- `tools/reader-cache-query-cdp-check.cjs`, `tools/reader-sidecar-deferred-cdp-check.cjs`, `tools/reader-prefetch-hit-rate-cdp-check.cjs`, `tools/reader-prefetch-viewonly-cdp-check.cjs`, `tools/runtime-metrics-cdp-measure.cjs` — use the dev-only `scanPath()` hook to avoid auto-restore/input-race flake during fixture scans.
- `tools/reader-sidecar-deferred-policy-check.cjs` — scans the new loader for direct sidecar fetches and referrer-acquiring calls.
- `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md` — fixed bug note for loader URL churn and route-aware markdown links.
- `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md` — this closeout.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
- Operational handoff: [`../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-21.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-21.md).
- Long-form status: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Router-context seam closeout: [`./2026-05-21-fe-router-context-seam.md`](./2026-05-21-fe-router-context-seam.md).

## Remaining Risk

- Loader-seeded sidecar Query data is not consumed yet. This slice proves the route layer can seed cached sidecars safely; a later consumer migration must decide whether `MarksProvider` / `AIChatProvider` should read those keys.
- Cache misses intentionally do not fetch sidecars in the loader. That preserves the Phase 6.2 deferred invariant but means the loader does not improve first-open sidecar latency by itself.
- Only `ReaderRoute` is migrated. Search, Compare, and Ask remain guarded against loaders until separate slices justify them.
- `getActiveVaultId()` still reads persisted workspace state. A scan transition can temporarily diverge from provider state; route components remain the source of exact UI state during that handoff.
- The CDP fixture-scan helpers now use a dev-only `scanPath()` hook. This is more reliable than synthesized input events, but still waits for auto-restore to settle before invoking the explicit scan.
- Real-vault runtime metrics are still recommended before product-level performance claims.
