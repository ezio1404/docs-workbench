# Claude Handoff - FE Upgrade Plan Phase 6.3

Date: 2026-05-21 (Asia/Manila)
Status: Phase 6.3 landed by Claude Code on 2026-05-21. FE Phase 6 acceptance gate met live. Router-loader prerequisite seam slice also landed.
Audience: Claude Code / local agent taking over the FE upgrade-plan workstream.

This handoff is scoped only to `ai_docs/_ONGOING/upgrade-plan/`. Do not use it
as instructions for unrelated roadmap work.

Update after this handoff was written: the first ReaderRoute loader slice landed
on 2026-05-21. See
`ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md` and
prefer `HANDOFF.md` for current status.

## Read First

1. `AGENTS.md`
2. `.agent/rules/cpo-cto/RULE.md`
3. `.agent/rules/repo-hygiene/RULE.md`
4. `.agent/specs/SPEC.md`
5. `ai_docs/_ONGOING/upgrade-plan/README.md`
6. `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
7. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
8. `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`
9. `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`
10. `ai_docs/closeouts/2026-05-21-fe-audit-drift-resolution.md`

## Current Phase Status

- Current phase: **FE Phase 6 complete**.
- Latest completed subsection: **6.3 hover-prefetch hit-rate proof and
  route-loader readiness notes**.
- Full FE phases complete: **Phase 0 through Phase 6**.
- Phase 6 status: **6.1, 6.2, and 6.3 complete; acceptance gate (hit rate ≥ 0.5)
  met live on synthetic fixture with observed hit rate 1.0**.
- Phase 7 operational routes are not started (depends on BE Phase A).
- Phase 8 optimistic UI is blocked on BE + DB document versioning.
- Router-loader prerequisite seam slice landed (not Phase 6.4): `QueryClient`
  threaded into `createRouter` context via `apps/web/src/lib/queryClient.ts`,
  reader-cache promoted to a module-level singleton via
  `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts`,
  `getActiveVaultId()` exposed through router context. Closeout:
  `ai_docs/performance/2026-05-21-fe-router-context-seam.md`. Loader migration
  itself remains intentionally not started; a guard fails the smoke if a route
  declares `loader:`/`beforeLoad:` before that slice.

## Current State

The frontend upgrade plan is in compatibility soak after a large run of
completed slices:

- Phase 0 bundle/runtime baseline is committed on a synthetic mixed-format
  fixture.
- Phase 1 lazy-loads heavy PDF/DOCX/XLSX viewers out of the initial chunk.
- Phase 2 wires TanStack Query for `/api/agents`, `/api/ai/sessions`,
  `/api/search`, and `/api/scan`.
- Phase 3 AppShell decomposition is complete. `apps/web/src/app/AppShell.tsx`
  is 29 lines and the workspace pages are split behind route/workspace chunks.
- Phase 4.1 and 4.2 are complete. TanStack Router owns `/reader`, `/search`,
  `/compare`, and `/ask`; route-local compact URL hooks own URL writes.
- Phase 5 is complete. `ReaderResourceCacheProvider` injects the app
  `QueryClient`, document body reads flow through
  `qk.reader.document(vaultId, path)`, and the reader cache remains the
  scheduler/referrer/abort/ETag owner.
- Phase 6.1 is complete. Route preload policy is centralized in
  `apps/web/src/routes/routePreload.ts`; view-only document hover/focus
  preloads route chunks only and must not fetch `/api/read` bodies.
- Phase 6.2 is complete. Annotations/bookmarks stay in `MarksProvider`,
  selected-file memory remains drawer-open only, sidecar hydration starts are
  tracked, and CDP verification proved Markdown content renders while
  annotations/bookmarks are paused.
- Phase 6.3 is complete. Hover-prefetch hit-rate static and live CDP guards land
  (`tools/reader-prefetch-hit-rate-policy-check.cjs`,
  `tools/reader-prefetch-hit-rate-cdp-check.cjs`); observed hit rate is 1.0
  (1 hit / 1 completed) on the synthetic vault under `document-tree-intent`.
  Route-loader readiness analysis is recorded in the closeout.
- Router-context seam slice is complete. The singleton `QueryClient` lives in
  `apps/web/src/lib/queryClient.ts`, the reader-cache is now a module-level
  singleton via `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts`,
  and `getActiveVaultId()` is exposed through `createRouter({ context })`.
  `smoke:prefetch` now runs four static guards.

Initial JS after the router-context seam slice is **229,544 B gzip**
(+123 B gzip vs Phase 6.3, well under the +5 KB stop signal), still
**289,476 B gzip below** the Phase 0 baseline of 519,020 B gzip. These numbers
are from the local synthetic gate, not a real-vault product benchmark.

`urlState.ts` still exists intentionally for initial compact URL reads and path
helpers. It was not touched in Phase 6.3 or the seam slice.

## What Codex Worked On Recently

Recent implementation and documentation work since the old Claude Phase 4.2
handoff:

- Landed Phase 4.2 route-level compact URL ownership:
  - `apps/web/src/features/url-state/routeSearchBuilders.ts`
  - `apps/web/src/features/url-state/useReaderUrlOwnership.ts`
  - `apps/web/src/features/url-state/useSearchUrlOwnership.ts`
  - `apps/web/src/features/url-state/useCompareUrlOwnership.ts`
  - `apps/web/src/features/url-state/useAskUrlOwnership.ts`
  - `apps/web/src/features/url-state/useUrlSync.ts` removed
  - closeout: `ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md`
- Landed Phase 5 reader cache Query wrap:
  - `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - `apps/web/src/features/reader-cache/readerResourceCacheStore.ts`
  - `apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts`
  - `tools/reader-cache-query-bridge-check.cjs`
  - `tools/reader-cache-query-cdp-check.cjs`
  - closeout: `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md`
- Resolved audit drift around historical `useAppShellUrlSync` references:
  - `ai_docs/_ONGOING/upgrade-plan/AUDIT-2026-05-20-fe-phase-1-4-flags-and-drift.md`
  - `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
  - `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
  - closeout: `ai_docs/closeouts/2026-05-21-fe-audit-drift-resolution.md`
- Landed Phase 6.1 route preload policy:
  - `apps/web/src/routes/routePreload.ts`
  - `apps/web/src/features/reader/useReaderPrefetch.ts`
  - `apps/web/src/features/workspace/useWorkspaceRouting.ts`
  - `apps/web/src/features/workspace/useAppShellController.ts`
  - `apps/web/src/components/AppShellHeader.tsx`
  - `apps/web/src/components/WorkspacePageTabs.tsx`
  - `apps/web/src/components/reader/ReaderPage.tsx`
  - `tools/reader-prefetch-policy-check.cjs`
  - `tools/reader-prefetch-viewonly-cdp-check.cjs`
  - closeout: `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`
- Landed Phase 6.2 sidecar-deferred guards:
  - `apps/web/src/features/marks/MarksProvider.tsx`
  - `apps/web/src/features/ai/AIChatProvider.tsx`
  - `apps/web/src/features/reader-cache/readerPerf.ts`
  - `apps/web/src/features/reader-cache/readerPerfCollector.ts`
  - `tools/reader-sidecar-deferred-policy-check.cjs`
  - `tools/reader-sidecar-deferred-cdp-check.cjs`
  - `package.json` (`smoke:prefetch` now includes both Phase 6 static guards)
  - closeout: `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`

Claude Code then landed Phase 6.3 on top of that:

- Landed Phase 6.3 hover-prefetch hit-rate proof and route-loader readiness notes:
  - `tools/reader-prefetch-hit-rate-policy-check.cjs` (static guard for the
    perf-collector emit sites)
  - `tools/reader-prefetch-hit-rate-cdp-check.cjs` (live CDP guard, asserts
    overall hover-prefetch hit rate ≥ 0.5)
  - `package.json` (`smoke:prefetch` now runs three Phase 6 static guards)
  - closeout: `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`
  - No `apps/web/src/**` source changes. The hit-rate wiring already existed
    after Phases 5/6.1/6.2.

And the Phase 6.3 follow-on prerequisite seam slice:

- Landed router-context seam for future loader migration:
  - `apps/web/src/lib/queryClient.ts` (extracted singleton)
  - `apps/web/src/app/AppProviders.tsx` (imports the singleton)
  - `apps/web/src/routes/router.tsx` (createRootRouteWithContext, threads
    `{ queryClient, getActiveVaultId }` into `createRouter({ context })`,
    exports the typed `RouterContext`)
  - `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` (new
    module-level lazy `getReaderResourceCache(queryClient)` + test escape hatch)
  - `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
    (consumes the singleton)
  - `apps/web/src/features/persistence/workspaceStorage.ts` (adds
    `getActiveVaultId(): string | null`)
  - `tools/router-context-seam-policy-check.cjs` (static guard; fails if any
    route declares `loader:`/`beforeLoad:` before the next slice)
  - `package.json` (`smoke:prefetch` now runs all four static guards)
  - closeout: `ai_docs/performance/2026-05-21-fe-router-context-seam.md`
  - The Phase 6.3 closeout's §"Minimal seam change" was corrected: the
    existing `getDocument`/`getMarks`/`getMemory` peeks already serve non-React
    callers; the real gap was exposing the cache **instance**, not adding new
    peek methods.

## Verified

Phase 6.3 finished with this gate passing (live CDP checks run against a
running web app at `127.0.0.1:5173`, API at `127.0.0.1:8787`, and Chrome CDP at
`127.0.0.1:9333`):

```bash
node tools/reader-prefetch-hit-rate-policy-check.cjs
node tools/reader-prefetch-policy-check.cjs
node tools/reader-sidecar-deferred-policy-check.cjs
node --check tools/reader-prefetch-hit-rate-cdp-check.cjs
node --check tools/reader-prefetch-viewonly-cdp-check.cjs
node --check tools/reader-sidecar-deferred-cdp-check.cjs
pnpm --filter @docs-workbench/web lint
pnpm run smoke:prefetch
node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
pnpm --filter @docs-workbench/web build
pnpm run smoke
git diff --check
```

The live hit-rate CDP check reported hit rate 1.0 (1 hit / 1 completed) under
reason `document-tree-intent`. View-only no-body-fetch and sidecar-deferred
invariants from Phases 6.1/6.2 still hold.

## Next Steps For Claude

Phase 6.3, its prerequisite seam slice, and the first ReaderRoute loader slice
are done. The candidates for the next slice are:

1. **Sidecar consumer migration**: decide whether `MarksProvider` /
   `AIChatProvider` should read the loader-seeded Query keys. Keep the
   Phase 6.2 sidecar-deferred CDP guard green and keep Search/Compare/Ask
   guarded unless a separate slice justifies their loaders.
2. **Real-vault runtime rerun**: run `tools/runtime-metrics-cdp-measure.cjs`
   against a real representative vault and append the second dataset to the
   Phase 0 closeout. No code changes; needed before any product-level latency
   claim.
3. **FE Phase 7 — operational routes** (`/indexing`, `/documents/$id`):
   blocked on BE Phase A.

If picking item 1, do not also delete `urlState.ts` in the same slice —
keep migration scope tight.

Recommended acceptance gate for whichever slice comes next:

```bash
pnpm --filter @docs-workbench/web lint
pnpm --filter @docs-workbench/web build
pnpm run smoke
pnpm run smoke:prefetch
node tools/reader-prefetch-policy-check.cjs
node tools/reader-sidecar-deferred-policy-check.cjs
node tools/reader-prefetch-hit-rate-policy-check.cjs
node tools/router-context-seam-policy-check.cjs
node --check tools/reader-prefetch-viewonly-cdp-check.cjs
node --check tools/reader-sidecar-deferred-cdp-check.cjs
node --check tools/reader-prefetch-hit-rate-cdp-check.cjs
git diff --check
```

If touching the reader-cache, perf collector, or `useReaderPrefetch`, also run
the three live CDP checks against a running app + Chrome at port 9333.

After the slice:

- Write a closeout under `ai_docs/performance/`.
- Update `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`.
- Update `TODO.md`, `NOW.md`, `docs/context/current.md`, and
  `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` only if their current source
  of truth changes.

## Constraints

- Preserve local user changes. The worktree is dirty and contains unrelated
  ongoing changes.
- Do not use synthetic runtime metrics for product-level performance claims.
  Real-vault runtime metrics are still recommended before external latency
  claims.
- Do not delete `apps/web/src/lib/urlState.ts` while compatibility soak
  continues. Phase 6.3 did not touch it.
- Do not move annotations/bookmarks/selected-file memory into router loaders
  until the vault/provider context and reader-cache ownership boundary are
  solved.
- Do not start `BE-PLAN.md` or `DB-PLAN.md` work unless the user explicitly
  pivots.
- Do not enable optimistic UI. It remains blocked on BE + DB document
  versioning.
- Keep `AIChatProvider` streaming reducer-driven. Query can own reads, not token
  streams.
- Keep `ReaderResourceCacheProvider` as the public reader document cache
  boundary.

## Stop Signals

Report back instead of proceeding if:

- A verification command fails for an unrelated reason.
- The initial gzip bundle rises by more than 5 KB without a clear recorded
  reason.
- View-only hover/focus starts fetching `/api/read` bodies.
- Sidecar reads appear in `ReaderRoute` or `useReaderLifecycle`.
- A route-loader implementation would duplicate reader-cache ownership.
- A public provider API would need to change.

## Source Of Truth

- Long-form current status:
  `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
- Active FE plan:
  `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
- Latest implementation closeout:
  `ai_docs/performance/2026-05-21-fe-router-context-seam.md`
- Phase 6.3 closeout (with §"Minimal seam change" correction):
  `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`
- Previous Phase 6 closeouts:
  `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`;
  `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`
- Audit drift closeout:
  `ai_docs/closeouts/2026-05-21-fe-audit-drift-resolution.md`
- Current context:
  `docs/context/current.md`
- Active TODO:
  `TODO.md`

## Risks

- Phase 6 acceptance is measured on the synthetic mixed-format fixture. A
  real-vault rerun is still recommended before product-level latency claims.
- Router-loader migration can easily cross the reader-cache boundary if done
  before the prerequisite seam slice lands.
- The hit-rate CDP guard asserts the cache-resident hit path. A regression that
  broke the `loadResource` in-flight path (`prefetch_hit`/`in-flight`) without
  also breaking the cache path would not surface live, though the static guard
  still covers both emit sites.
- `urlState.ts` remains load-bearing for initial compact URL reads and path
  helpers during compatibility soak.
