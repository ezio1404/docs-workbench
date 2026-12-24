# Upgrade Plan — Handoff

Date: 2026-05-20 (Asia/Manila; updated 2026-05-21)
Scope: `ai_docs/_ONGOING/upgrade-plan/` only. This handoff is bounded to the FE/BE/DB upgrade workstream and does not speak for any other open work in the repo.

## What this handoff covers

The active workstream is the FE/BE/DB upgrade plan synthesized in this folder. The plans themselves are planning artifacts — they do not imply code change on their own. Code has now started on the FE side per user direction. Pick this up by reading the four files in this folder in order before writing anything.

## Folder contents

| File | Status | Read order |
|---|---|---|
| `README.md` | Stable. Decisions table, cross-plan ordering, open questions. | 1 |
| `FE-PLAN.md` | Stable, with one amendment (Phase 0 artifact path now points at `ai_docs/performance/` per policy). Code work in progress. | 2 |
| `BE-PLAN.md` | Stable planning artifact. Not started. | 3 |
| `DB-PLAN.md` | Stable planning artifact. Not started. | 4 |
| `BE-DB-FOUNDATION-PLAN.md` | New narrow sequencing plan for BE/DB foundation work before FE Phase 7. Keeps additional product features in later phases. | 5 |
| `HANDOFF.md` | This file. | 6 |
| `AUDIT-2026-05-20-fe-phase-1-4-flags-and-drift.md` | Addressed 2026-05-21. D1 documentation drift is fixed; remaining flags are carry-forward notes for Phase 6 / real-vault metrics / future package touches. | Reference after this handoff |
| `HANDOFF-CLAUDE-2026-05-21.md` | Claude-specific continuation brief after Phase 6.3 + router-context seam. Now partially stale because ReaderRoute loader migration has landed; prefer this handoff plus the latest closeout. | Reference after this handoff |
| `HANDOFF-CODEX-2026-05-21.md` | Codex-specific continuation brief after Phase 6.3 + router-context seam. Executed for the ReaderRoute loader migration on 2026-05-21; prefer this handoff plus the latest closeout for future slices. | Reference after this handoff |
| `PHASE-6-STATUS-AND-REGRESSION-GUARDS-2026-05-21.md` | Additive regression-guard note after reader interaction reports. Phase 6 remains closed; use this to avoid reintroducing route-loader URL churn or workspace-provider render loops. | Reference before Phase 6 follow-ups |
| `HANDOFF-CLAUDE-2026-05-20.md` | Historical Claude-specific continuation brief for Phase 4.2 before it landed. Kept for reference; use this handoff plus the latest closeout for current state. | Reference only |

## Current state of FE-PLAN execution

Twenty-four FE-PLAN milestones/slices have landed, plus one Phase 0/1 runtime gate update. Each is its own closeout under `ai_docs/performance/`; this handoff names them but does not duplicate their content.

| FE-PLAN phase | Status | Closeout |
|---|---|---|
| Phase 0 — Measurement and bundle audit | **Complete for the local gate.** Bundle baseline + entry-path audit landed, and synthetic mixed-format runtime metrics are now committed: cold `/reader` app shell 194.4 ms, cold reader document paint 39.6 ms, warm reader paint 22.2-23.4 ms, search first hit 14.7 ms, compare first result 16.0 ms, cold PDF first page 624.6 ms. Real-user vault rerun remains recommended before product-level perf claims. | `ai_docs/performance/2026-05-20-fe-baseline-bundle.md`; `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md` |
| Phase 1 — Lazy-load heavy viewers | **Complete.** `pdfjs-dist`, `docx-preview`, `xlsx`, `jszip` confirmed out of the initial chunk via programmatic check against the visualizer JSON. Follow-up synthetic runtime smoke opened PDF/DOCX/XLSX lazy viewer paths. | `ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.md` |
| Phase 2 — TanStack Query introduction | **Slices 1-4 complete.** `@tanstack/react-query` foundation wired; `/api/agents`, `/api/ai/sessions` list/create, `/api/search`, and `/api/scan` now use TanStack Query while preserving reducer/provider consumer contracts. `/api/ai/sessions/{session_id}` detail reads remain imperative. The original low-risk Phase 2 endpoint list is complete. | `ai_docs/performance/2026-05-20-fe-phase-2-tanstack-agents-slice.md`; `ai_docs/performance/2026-05-20-fe-phase-2-ai-sessions-slice.md`; `ai_docs/performance/2026-05-20-fe-phase-2-search-slice.md`; `ai_docs/performance/2026-05-20-fe-phase-2-scan-slice.md` |
| Phase 3 — AppShell decomposition | **Complete.** 3.1 audit complete (catalog + 11 sub-slice plan + two plan amendments adopted: 800→900-line `features/` cap; `<Outlet />` deferred to Phase 4 in favor of lazy-switch over `activePage`). 3.2 complete: search helpers + interactions extracted; AppShell.tsx 2,737 → 2,524 lines. 3.3 complete: compare derivations + interactions extracted; AppShell.tsx 2,524 → 2,439 lines. 3.4 complete: reader-cache referrers, reader prefetch, and reader scroll lifecycle extracted; AppShell.tsx 2,439 → 2,247 lines. 3.5 complete: reader-open lifecycle extracted; AppShell.tsx 2,247 → 2,090 lines. 3.6 complete: scan/restore + vault actions extracted; AppShell.tsx 2,090 → 1,829 lines. 3.7 complete: marks navigation + CRUD extracted; AppShell.tsx 1,829 → 1,554 lines. 3.8 complete: workspace handoffs, AI binding, image lightbox, scanned-vault derivations, persistence snapshot, URL sync, and markdown click handling extracted; AppShell.tsx 1,554 → 1,150 lines. 3.9 complete: command-palette item construction extracted; AppShell.tsx 1,150 → 1,084 lines. 3.10 complete: Reader, Compare, Search, and Ask workspaces lazy-wrapped into four chunks; AppShell.tsx 1,084 → 1,081 lines. 3.11 complete: header, tabs, source column, workspace body switch, right aside, reader side panel, compare panel wrapper, and controller hook extracted; AppShell.tsx 1,081 → 29 lines. | `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md`; `ai_docs/performance/2026-05-20-fe-phase-3-2-search-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-3-compare-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-4-reader-cache-prefetch-scroll-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-9-command-items-extract.md`; `ai_docs/performance/2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md`; `ai_docs/performance/2026-05-20-fe-phase-3-11-final-appshell-compaction.md` |
| Phase 4 — TanStack Router | **In progress / compatibility soak. 4.1 and 4.2 complete.** TanStack Router is pinned and mounted, `/reader`, `/search`, `/compare`, and `/ask` are code-based routes, legacy root compact URLs redirect to route paths, AppShell's workspace body renders a TanStack `<Outlet />`, and route components now own compact URL writes through `useSearch()` / `useNavigate()`. `urlState.ts` remains for initial compact URL reads and path helpers; provider hydration has not moved to router loaders. | `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`; `ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md` |
| Phase 5 — Reader resource cache wrap | **Complete.** `ReaderResourceCacheProvider` now injects the app `QueryClient`; the reader cache remains the public/scheduler/referrer/ETag owner while document body reads flow through a narrow `qk.reader.document(vaultId, path)` Query bridge. Live CDP verification confirms one fresh markdown read, one `304` conditional markdown revalidation, and no duplicate fresh read under tab churn. | `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md` |
| Phase 6 — Prefetch / deferred data | **Acceptance gate met (live).** 6.1 added the shared `routePreload.ts` helper, text-only body-prefetch allow-list, and view-only no-body-fetch CDP guard. 6.2 formalized the sidecar deferred lane: annotations/bookmarks remain in `MarksProvider`, selected-file memory remains drawer-open only, sidecar hydration start metrics are emitted, and live CDP verification confirms Markdown content renders while `/api/annotations` and `/api/bookmarks` are paused. 6.3 added the hover-prefetch hit-rate static + live CDP guard (observed hit rate 1.0 on the synthetic vault, FE-PLAN §7 gate is ≥ 0.5) and recorded route-loader readiness analysis. The follow-on prerequisite seam landed 2026-05-21: singleton `QueryClient` threaded into `createRouter({ context })`, reader-cache promoted to a module-level singleton (existing peek methods already serve non-React callers; no new surface), `getActiveVaultId()` selector exposed through router context, and a static guard failed the smoke if any route declared `loader:`/`beforeLoad:` before the migration slice. The first router-loader migration slice is complete: `ReaderRoute` declares a loader, passes only the resolved reader document path through `loaderDeps`, resolves `vaultId` from router context, and seeds Query only from cached `getMarks()` / `getMemory()` sidecar peeks. The sidecar consumer migration is also complete: `MarksProvider` and `AIChatProvider` read loader-seeded Query sidecar keys when present while preserving provider-owned fetching/revalidation, and reader-cache invalidation clears mirrored sidecar Query keys. Search/Compare/Ask remain guarded. Same-day regression follow-up fixed loader URL churn for annotations/bookmarks/headings/search hits and made internal markdown links route-aware. Additive regression guard added for workspace-provider render loops and reader mark verification. | `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`; `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`; `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`; `ai_docs/performance/2026-05-21-fe-router-context-seam.md`; `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`; `ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md`; `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`; `ai_docs/bugs/2026-05-21-reader-highlight-maximum-update-depth.md`; `ai_docs/_ONGOING/upgrade-plan/PHASE-6-STATUS-AND-REGRESSION-GUARDS-2026-05-21.md` |
| Phase 7 — Operational routes | Not started. Depends on BE/DB work. |  |
| Phase 8 — Optimistic UI | Not started. **Blocked on BE + DB document versioning** per the plan. |  |

## Cumulative bundle delta

Pre-work baseline -> after the sidecar Query consumer migration, on `pnpm --filter @docs-workbench/web build`:

| Metric | Before | Now | Delta |
|---|---:|---:|---:|
| Initial JS gzip | 519,020 B | 230,175 B | **-288,845 B (-55.7%)** |
| Initial JS brotli | 430,459 B | 194,394 B | -236,065 B (-54.8%) |
| Initial JS raw | 1,651,904 B | 721,175 B | -930,729 B (-56.3%) |

Lazy chunks emitted: route chunks `ReaderRoute-*.js`, `SearchRoute-*.js`, `CompareRoute-*.js`, and `AskRoute-*.js`; workspace chunks remain `AskWorkspace-*.js` (23 KB gz), `ReaderPage-*.js` (7 KB gz), `SearchWorkspace-*.js` (3 KB gz), and `ComparePage-*.js` (3 KB gz), plus viewer chunks `PdfViewer-*.js` (137 KB gz), `SpreadsheetViewer-*.js` (115 KB gz), `DocxViewer-*.js` (51 KB gz). Web Worker `pdf.worker-*.mjs` unchanged.

## Decisions made during this session (durable)

1. **Phase 0 artifact location.** The plan named `ai_docs/closeouts/<date>-fe-baseline-bundle.md`; `docs/3-dev/ai-documentation-policy.md` routes performance baselines to `ai_docs/performance/`. The policy wins. `FE-PLAN.md` §3 Phase 0 step 1 was amended to point at `ai_docs/performance/`.
2. **Runtime metrics captured on a synthetic fixture (Phase 0 + Phase 1).** A generated mixed-format vault now covers PDF + DOCX + XLSX + Markdown image + Ask session sidecar. The local runtime gate is cleared for Phase 4, but the numbers are not real-user benchmarks. Rerun `tools/runtime-metrics-cdp-measure.cjs` on a real vault before making product-level performance claims.
3. **Phase 2 first slice switched from `/api/scan` to `/api/agents`.** The plan listed `/api/scan` first, but static call-site audit showed `scan()` has exactly one imperative caller (`AppShell.handleScan`) — nothing for `useQuery` to dedupe. `getAiAgents()` runs in a mount-time `useEffect` and is the natural wedge for the cache-dedupe gate. User approved 2026-05-20.
4. **AIChatProvider reducer preserved.** The Phase 2 migration of `/api/agents` kept the reducer/consumer contract: `useQuery({ queryKey: qk.ai.agents() })` feeds a small bridge `useEffect` that dispatches `agents_loaded`. Per `FE-PLAN.md` §1.2 — AI streaming and AIChatProvider stay reducer-driven.
5. **QueryClient defaults.** `retry: false`, `refetchOnWindowFocus: false`. Per-query `staleTime` at the call site. Chosen to match existing imperative behavior so consumers do not see a behavior change.
6. **TanStack Query devtools deferred.** Listed in the plan but not added in slice 1 to keep scope tight. Add when actually useful (probably alongside the `/api/search` slice).
7. **Phase 2 slice 2 used `/api/ai/sessions`.** The user asked Codex to continue and implement `HANDOFF-CODEX.md`; that was treated as approval to take the handoff's recommended next slice. The session list is now Query-owned (`qk.ai.sessions(vaultId)`), session creation is a `useMutation`, and AI-run session saves invalidate/refetch through the same Query key. The generated API has no delete-session endpoint today, so no delete mutation was migrated.
8. **Phase 2 slice 3 used `/api/search`.** The only search fetch call site was `AppShell.handleSearch`, so the previous "do not modify AppShell for Phase 2 endpoint slices" note was impossible to follow literally for this endpoint. The slice kept the AppShell touch narrow: direct `searchDocs()` calls were replaced with `SearchProvider.runSearch()`. Search is Query-owned through `queryClient.fetchQuery()` to preserve click-to-run semantics; explicit Search clicks force a fresh key refetch while pagination can reuse page-key cache.
9. **Phase 2 slice 4 used `/api/scan`.** The actual API is `POST /api/scan`, so the slice uses `VaultProvider.runScan()` with `queryClient.fetchQuery()` instead of a continuously mounted observer. The existing `AppShell.handleScan()` lifecycle remains intact; the AppShell edit is another narrow call redirection. The original low-risk Phase 2 endpoint list is now complete.
10. **Phase 4.1 started router ownership without deleting compact URL read compatibility.** TanStack Router owns the top-level workspace routes and AppShell renders `<Outlet />`. After Phase 4.2, route components own compact URL writes; `urlState.ts` remains only for initial compact URL reads and path helpers.
11. **No `zod` in the first router slice.** The plan originally named `zod`, but Phase 4.1 uses a small manual validator for compact string and string-array keys after bundle review. Router devtools are also dev-only so production builds do not emit devtools chunks.
12. **Phase 4.2 moves compact URL writes into route hooks.** Reader, Search, Compare, and Ask route components now own their compact search params through TanStack `useSearch()` / `useNavigate()`. `p` is legacy read-compatibility; the canonical page owner is the route path. `urlState.ts` remains for initial compact URL reads and path helpers, while the old `useUrlSync.ts` browser-history writer is removed.
13. **Phase 5 wraps reader document fetches with Query without replacing the reader cache.** `ReaderResourceCacheProvider` remains the public boundary. Query owns the bottom document-body cache key (`qk.reader.document(vaultId, path)`), while priority prefetch, referrer holds, aborts, ETags, and invalidation helpers stay centralized in the reader cache.
14. **Phase 6.1 makes route preload explicit and text-only for body prefetch.** `routePreload.ts` is the policy boundary for route chunk preload targets. Reader document intent can preload the route chunk for any document, but document body prefetch only proceeds for text-capable documents. View-only PDF/DOCX/XLSX/HTML hover/focus must not call `/api/read`.
15. **Phase 6.2 keeps sidecars deferred outside the document-open path.** Reader document text remains the critical path. Annotations/bookmarks stay in `MarksProvider` effects, selected-file memory loads only when the AI drawer is open, and `ReaderRoute` / `useReaderLifecycle` must not fetch sidecars directly. Router-loader migration stays open until vault/provider context is available at the route layer without duplicating reader-cache ownership.
16. **Phase 6.3 closes the Phase 6 acceptance gate without source changes.** The hover-prefetch hit-rate static guard locks down the perf-collector emit sites (`getDocument` cache path, `loadResource` in-flight path, `byReason` aggregation, `DocumentTree` hover/focus binding). The live CDP guard asserts overall hit rate ≥ 0.5; observed 1.0 on the synthetic fixture.
17. **Router-context seam slice (Phase 6.3 follow-on) landed 2026-05-21.** Singleton `QueryClient` extracted into `apps/web/src/lib/queryClient.ts`, threaded into `createRouter({ context })` with a typed `RouterContext`; reader-cache promoted to a module-level singleton via `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` (the existing `getDocument`/`getMarks`/`getMemory` peeks already serve non-React callers — no new public surface); `getActiveVaultId()` selector added next to the existing persistence helpers and exposed as a function in router context so loaders read fresh state; `tools/router-context-seam-policy-check.cjs` failed if any route declared `loader:`/`beforeLoad:` before the actual migration slice.
18. **ReaderRoute loader seeds cached sidecars only.** `ReaderRoute` now declares the first migrated loader. It passes only the resolved reader document path through `loaderDeps`, resolves `vaultId` from router context, and calls `ensureQueryData()` only when `getMarks()` / `getMemory()` return cache hits. The loader does not fetch sidecars, does not acquire reader-cache referrers, and does not change `MarksProvider` / `AIChatProvider` fetch ownership. The seam guard is relaxed for ReaderRoute only; Search, Compare, and Ask remain guarded.
19. **Reader interaction regression fixed.** The initial ReaderRoute loader slice briefly used full compact search as `loaderDeps`, which meant annotation/bookmark/heading/search-hit URL updates could retrigger loader work. The fix narrows loader deps to `{ path }`, hardens the static guard against full-search deps, and routes internal markdown links through route-aware Reader activation. See `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.
20. **Sidecar consumers read loader-seeded Query keys without taking fetch ownership.** `MarksProvider` consumes `qk.reader.annotations` / `qk.reader.bookmarks` when Query data is present, and `AIChatProvider` consumes `qk.reader.memory` when the drawer opens. Existing reader-cache hits still win so sidecar ETags are not clobbered; providers still own sidecar loading/revalidation; reader-cache invalidation and eviction clear mirrored sidecar Query keys.

## Files changed during this session

- `apps/web/package.json` — added `@tanstack/react-query` `^5.100.11`.
- `apps/web/src/App.tsx` — singleton `QueryClient` + `<QueryClientProvider>` wraps the existing provider tree.
- `apps/web/src/lib/queryKeys.ts` — new. `qk` factory; `ai.agents`, `ai.sessions`, `search.results`, and `scan.result` are now TanStack-owned, while the rest are reserved-for-later with documented ownership boundaries.
- `apps/web/src/features/ai/AIChatProvider.tsx` — replaced the mount-effect that called `getAiAgents()` with `useQuery` + bridge effect; moved the AI session list to `useQuery`; wrapped session creation in `useMutation`; kept session detail reads and AI streaming imperative.
- `apps/web/src/features/search/SearchProvider.tsx` — moved `/api/search` behind a Query runner and kept reducer state as the UI contract.
- `apps/web/src/features/vault/VaultProvider.tsx` — moved `/api/scan` behind a Query runner and kept the reducer/action surface as the UI contract.
- `apps/web/src/app/AppShell.tsx` — narrow Phase 2 edits only: calls `SearchProvider.runSearch()` instead of direct `searchDocs()` and `VaultProvider.runScan()` instead of direct `scan()`.
- `apps/web/src/components/view-only/PdfViewer.lazy.tsx`, `DocxViewer.lazy.tsx`, `SpreadsheetViewer.lazy.tsx` — new lazy boundaries (Phase 1).
- `apps/web/src/components/view-only/index.ts` — barrel rewired to export from the three lazy shells (Phase 1).
- `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md` — §3 Phase 0 artifact path amended.
- `ai_docs/performance/2026-05-20-fe-baseline-bundle.{md,html,json}` — Phase 0 artifacts.
- `ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.{md,html,json}` — Phase 1 artifacts.
- `ai_docs/performance/2026-05-20-fe-phase-2-tanstack-agents-slice.md` — Phase 2 slice 1 closeout.
- `ai_docs/performance/2026-05-20-fe-phase-2-ai-sessions-slice.md` — Phase 2 slice 2 closeout.
- `ai_docs/performance/2026-05-20-fe-phase-2-search-slice.md` — Phase 2 slice 3 closeout.
- `ai_docs/performance/2026-05-20-fe-phase-2-scan-slice.md` — Phase 2 slice 4 closeout.
- `apps/web/src/features/reader/readerErrors.ts` — reader abort/stale-request helpers extracted from AppShell in Phase 3.5.
- `apps/web/src/features/reader/useReaderLifecycle.ts` — reader-open lifecycle extracted from AppShell in Phase 3.5.
- `ai_docs/performance/2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md` — Phase 3 slice 5 closeout.
- `apps/web/src/features/vault/useScanRestore.ts` — scan/restore workflow extracted from AppShell in Phase 3.6.
- `apps/web/src/features/vault/useVaultActions.ts` — saved-path, folder/file open, reveal, refresh, and picker actions extracted from AppShell in Phase 3.6.
- `ai_docs/performance/2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md` — Phase 3 slice 6 closeout.
- `apps/web/src/features/marks/useMarkNavigation.ts` — mark navigation, URL-driven mark effects, and cross-document mark opening extracted from AppShell in Phase 3.7.
- `apps/web/src/features/marks/useMarksActions.ts` — annotation/bookmark create/update/delete handlers extracted from AppShell in Phase 3.7.
- `ai_docs/performance/2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md` — Phase 3 slice 7 closeout.
- `apps/web/src/features/workspace/useScannedVaultDerivations.ts` — source filters, visible source trees, compare source derivations, reader pagination, active Markdown context, and changed-file cache invalidation extracted from AppShell in Phase 3.8.
- `apps/web/src/features/ai/useAiWorkspaceBinding.ts` — active-heading sync, AI included-path derivations, AI readiness, and Ask removed-path reset extracted from AppShell in Phase 3.8.
- `apps/web/src/features/workspace/useImageLightbox.ts` — image lightbox state, keyboard shortcuts, and zoom controls extracted from AppShell in Phase 3.8.
- `apps/web/src/features/persistence/useWorkspaceSnapshot.ts` — workspace snapshot assembly and persistence hook call extracted from AppShell in Phase 3.8.
- `apps/web/src/features/workspace/useAppShellController.ts` — AppShell URL sync payload assembly stayed in the shell/controller layer during Phase 3.8 and was superseded by route-local URL ownership hooks in Phase 4.2; there is no standalone `useAppShellUrlSync.ts` file in the current tree.
- `apps/web/src/features/reader/markdownClick.ts` — Markdown link, image, copy, and heading-click handling extracted from AppShell in Phase 3.8.
- `apps/web/src/features/workspace/handoffs.ts` — extended with Reader-to-Search and Reader-to-Ask handoff behavior in Phase 3.8.
- `ai_docs/performance/2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md` — Phase 3 slice 8 closeout.
- `apps/web/src/features/command-palette/useCommandItems.ts` — command-palette item construction extracted from AppShell in Phase 3.9.
- `ai_docs/performance/2026-05-20-fe-phase-3-9-command-items-extract.md` — Phase 3 slice 9 closeout.
- `apps/web/src/components/{ReaderWorkspace,CompareWorkspace,SearchWorkspace,AskWorkspace}.lazy.tsx` — lazy shells for the four workspace pages in Phase 3.10.
- `apps/web/src/components/compare/ComparePage.tsx` — Compare workspace page split from the eager `ComparePanel` module so the page can form a lazy chunk in Phase 3.10.
- `apps/web/src/components/CompareWorkspace.tsx` — now keeps the eager `ComparePanel` side-panel component only.
- `ai_docs/performance/2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md` — Phase 3 slice 10 closeout.
- `apps/web/src/features/workspace/useAppShellController.ts` — AppShell orchestration/controller extracted in Phase 3.11.
- `apps/web/src/components/AppShellHeader.tsx`, `WorkspacePageTabs.tsx`, `AppShellSourceColumn.tsx`, `AppShellWorkspaceMain.tsx`, `AppShellRightAside.tsx`, `ReaderSidePanel.tsx`, `CompareBottomPanel.tsx` — final AppShell render extractions in Phase 3.11.
- `tools/reader-prefetch-policy-check.cjs` — static prefetch policy check now scans the extracted controller and prefetch hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-11-final-appshell-compaction.md` — Phase 3 slice 11 closeout.
- `tools/create-runtime-metrics-fixture.py` — synthetic mixed-format runtime vault generator.
- `tools/runtime-metrics-cdp-measure.cjs` — local Chrome CDP runtime metrics harness.
- `apps/web/src/features/performance/runtimeMarks.ts` — performance mark wrappers.
- `apps/web/src/features/search/SearchProvider.tsx` and `apps/web/src/features/compare/useCompareInteractions.ts` — search/compare first-result timing marks.
- `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md` — Phase 0/1 runtime gate closeout.
- `apps/web/src/App.tsx` — now mounts `RouterProvider`.
- `apps/web/src/app/AppProviders.tsx` — previous provider tree extracted behind the router root; router devtools are dev-only.
- `apps/web/package.json` and `pnpm-lock.yaml` — added pinned TanStack Router packages; `zod` was removed after bundle review.
- `apps/web/src/routes/router.tsx`, `searchValidators.ts`, `workspaceRouteContext.tsx`, `ReaderRoute.tsx`, `CompareRoute.tsx`, `SearchRoute.tsx`, `AskRoute.tsx` — Phase 4.1 code-based route tree and route components.
- `apps/web/src/components/AppShellWorkspaceMain.tsx` — renders TanStack `<Outlet />` instead of the Phase 3 active-page switch.
- `apps/web/src/features/workspace/useWorkspaceRouting.ts` and `useAppShellController.ts` — bridge workspace tab activation to TanStack route paths while preserving `WorkspaceProvider` state.
- `apps/web/src/lib/urlState.ts` — direct route path support plus compatibility parsing for repeated and array-encoded `f` params.
- `tools/router-url-compat-cdp-check.cjs` — 8-case direct/legacy URL compatibility check.
- `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md` — Phase 4.1 closeout.
- `apps/web/src/features/url-state/routeSearchBuilders.ts` — compact search builders for route-owned URL writes.
- `apps/web/src/features/url-state/use{Reader,Search,Compare,Ask}UrlOwnership.ts` — route-local compact URL ownership hooks for workspace state.
- `apps/web/src/routes/{Reader,Search,Compare,Ask}Route.tsx` — route components mount the route ownership hooks.
- `apps/web/src/features/url-state/useUrlSync.ts` — removed obsolete AppShell-level browser history writer.
- `ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md` — Phase 4.2 closeout.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` — small context shell after Phase 5; injects the app `QueryClient`.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` — reader cache implementation split out; document body fetches now call the Query bridge while scheduler/referrer/ETag behavior stays here.
- `apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts` — Phase 5 Query bridge for `qk.reader.document(vaultId, path)`.
- `tools/reader-cache-query-bridge-check.cjs` — static Phase 5 ownership-boundary guard.
- `tools/reader-cache-query-cdp-check.cjs` — live CDP guard for duplicate document reads and ETag revalidation under reader tab churn.
- `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md` — Phase 5 closeout.
- `apps/web/src/routes/routePreload.ts` — Phase 6.1 route preload helper and text-only body-prefetch allow-list.
- `apps/web/src/features/reader/useReaderPrefetch.ts` — now preloads reader route targets and skips body prefetch for view-only documents.
- `apps/web/src/features/workspace/useWorkspaceRouting.ts` and `useAppShellController.ts` — workspace tabs and Reader handoff buttons now route-preload on hover/focus.
- `apps/web/src/components/AppShellHeader.tsx`, `WorkspacePageTabs.tsx`, and `reader/ReaderPage.tsx` — pass intent preload callbacks through the visible UI surfaces.
- `tools/reader-prefetch-viewonly-cdp-check.cjs` — live CDP guard proving view-only hover does not fetch document bodies while Markdown hover still prefetches.
- `tools/reader-prefetch-policy-check.cjs` — static prefetch policy guard updated for the Phase 6.1 route preload helper.
- `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md` — Phase 6.1 closeout.
- `apps/web/src/features/marks/MarksProvider.tsx`, `apps/web/src/features/ai/AIChatProvider.tsx`, `apps/web/src/features/reader-cache/readerPerf.ts`, and `readerPerfCollector.ts` — sidecar hydration start metrics for marks and selected-file memory.
- `tools/reader-sidecar-deferred-policy-check.cjs` — static guard keeping sidecar reads out of `ReaderRoute` and `useReaderLifecycle`.
- `tools/reader-sidecar-deferred-cdp-check.cjs` — live CDP guard proving Markdown content renders while annotations/bookmarks requests are paused.
- `package.json` — `smoke:prefetch` now runs all three Phase 6 static guards.
- `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md` — Phase 6.2 closeout.
- `tools/reader-prefetch-hit-rate-policy-check.cjs` — Phase 6.3 static guard locking down the perf-collector emit sites (`getDocument` cache path, `loadResource` in-flight path, `byReason` aggregation, `DocumentTree` hover/focus binding, `useReaderPrefetch` forwarding).
- `tools/reader-prefetch-hit-rate-cdp-check.cjs` — Phase 6.3 live CDP guard enforcing FE-PLAN §7 row 6 (overall hover-prefetch hit rate ≥ 0.5).
- `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md` — Phase 6.3 closeout (with the 2026-05-21 §"Minimal seam change" correction).
- `apps/web/src/lib/queryClient.ts` — extracted singleton `QueryClient` (router-context seam slice).
- `apps/web/src/app/AppProviders.tsx` — imports the queryClient singleton instead of constructing inline.
- `apps/web/src/routes/router.tsx` — `createRootRouteWithContext<RouterContext>()`, `createRouter({ context: { queryClient, getActiveVaultId } })`, and the ReaderRoute loader declaration.
- `apps/web/src/routes/readerRouteLoader.ts` — ReaderRoute loader that seeds Query from cached `getMarks()` / `getMemory()` peeks only.
- `apps/web/src/lib/queryKeys.ts` — documents the intermediate reader sidecar Query seed ownership.
- `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` — module-level lazy `getReaderResourceCache(queryClient)` accessor plus `resetReaderResourceCacheForTests()` escape hatch.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` — consumes the singleton accessor instead of constructing per-render.
- `apps/web/src/features/persistence/workspaceStorage.ts` — adds `getActiveVaultId()`.
- `tools/router-context-seam-policy-check.cjs` — static guard for the seam shapes; now requires the ReaderRoute loader and keeps Search/Compare/Ask guarded.
- `tools/reader-sidecar-deferred-policy-check.cjs` — now also scans `readerRouteLoader.ts` for direct sidecar fetch APIs and referrer-acquiring calls.
- `package.json` — `smoke:prefetch` now runs four static guards.
- `ai_docs/performance/2026-05-21-fe-router-context-seam.md` — router-context seam closeout.
- `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md` — ReaderRoute loader cached-sidecar closeout.
- `apps/web/src/features/marks/MarksProvider.tsx` — consumes loader-seeded annotation/bookmark Query data when present while preserving provider-owned fetch/revalidation.
- `apps/web/src/features/ai/AIChatProvider.tsx` — consumes loader-seeded selected-file memory Query data when the drawer opens.
- `apps/web/src/features/reader-cache/readerSidecarQueryBridge.ts` — shared sidecar Query invalidation helper for annotation/bookmark/memory keys.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` — clears mirrored sidecar Query keys on sidecar invalidation and eviction.
- `tools/reader-cache-query-bridge-check.cjs` — updated for the current reader-cache singleton provider seam.
- `ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md` — sidecar Query consumer migration closeout.

Implementation files (`PdfViewer.tsx`, `DocxViewer.tsx`, `SpreadsheetViewer.tsx`) were not modified. `AppShell.tsx` is now a small provider/composition shell. Phase 4 route ownership is implemented, but compatibility soak remains because initial hydration still uses `readCompactUrlState()` and `urlState.ts` is intentionally retained. Phase 6.1 implements route preload policy. Phase 6.2 guards the existing sidecar-deferred lane without moving sidecar fetch ownership into router loaders. Phase 6.3 is test infra only (one static guard, one live CDP guard, one `smoke:prefetch` script change). The router-context seam slice adds three small seams + a static guard. The first loader migration consumes those seams only for cached sidecar Query seeding on `ReaderRoute`; the sidecar consumer migration now reads those Query keys when present, while sidecar fetching and revalidation remain provider-owned.

## Verification commands (re-runnable)

```bash
# Build + bundle inspection
pnpm --filter @docs-workbench/web build
pnpm --filter @docs-workbench/web lint   # line cap + tsc --noEmit
pnpm run smoke                            # turbo: build for every package

# Per-asset size (raw / gzip / brotli)
node -e "const fs=require('fs'),z=require('zlib');for(const f of fs.readdirSync('apps/web/dist/assets')){const b=fs.readFileSync('apps/web/dist/assets/'+f);console.log(f,'raw='+b.length,'gz='+z.gzipSync(b,{level:9}).length,'br='+z.brotliCompressSync(b,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}}).length);}"

# Bundle visualizer (no project changes; npx wrapper)
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.html --template treemap
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.json --template raw-data

# Synthetic runtime metrics
python tools/create-runtime-metrics-fixture.py /tmp/docs-workbench-runtime-vault
node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Router URL compatibility
node --check tools/router-url-compat-cdp-check.cjs
node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Reader cache Query bridge / ETag behavior
node --check tools/reader-cache-query-bridge-check.cjs
node tools/reader-cache-query-bridge-check.cjs
node --check tools/reader-cache-query-cdp-check.cjs
node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault

# Reader prefetch policy / view-only no-body-fetch behavior
node tools/reader-prefetch-policy-check.cjs
node --check tools/reader-prefetch-viewonly-cdp-check.cjs
node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault

# Reader sidecar deferred behavior
node tools/reader-sidecar-deferred-policy-check.cjs
node --check tools/reader-sidecar-deferred-cdp-check.cjs
node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault

# Reader hover-prefetch hit-rate behavior (Phase 6.3)
node tools/reader-prefetch-hit-rate-policy-check.cjs
node --check tools/reader-prefetch-hit-rate-cdp-check.cjs
node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault

# Router loader seam / ReaderRoute cached sidecar seed
node tools/router-context-seam-policy-check.cjs
node tools/reader-sidecar-deferred-policy-check.cjs
node tools/reader-cache-query-bridge-check.cjs

# Confirm heavy libs stay out of initial chunk
node -e "
const fs=require('fs');
const data=JSON.parse(fs.readFileSync('/tmp/bundle.json','utf8'));
function leaves(n,p=[]){const q=[...p,n.name];return n.children?n.children.flatMap(c=>leaves(c,q)):[{path:q.join('/'),uid:n.uid}]}
const all=leaves(data.tree).map(l=>({...l,...(data.nodeParts[l.uid]||{})})).filter(l=>l.path.includes('/index-')&&l.path.endsWith('.js'));
for(const lib of ['pdfjs-dist','docx-preview','xlsx','jszip']){
  console.log(lib,'in initial:',all.some(l=>l.path.includes('/'+lib+'@'))?'YES':'no');
}"

# Call-site audit for migrated endpoint
grep -rEn '\bgetAiAgents\b' apps/web/src
grep -rEn '\blistAiSessions\b' apps/web/src
grep -rEn '\bcreateAiSession\b' apps/web/src
grep -rEn '\bsearchDocs\b' apps/web/src
grep -rEn '\bscan\(' apps/web/src
```

## Open continuation question — pick the next slice

Slices 1-4 covered `/api/agents`, `/api/ai/sessions`, `/api/search`, and `/api/scan`. The original low-risk Phase 2 endpoint list is complete, Phase 3 AppShell decomposition is complete, Phase 4.1/4.2 router work has route foundation plus route-level compact URL ownership in place, Phase 5 reader document cache wrapping is complete, Phase 6.1/6.2/6.3 are complete (Phase 6 acceptance gate met live on the synthetic vault), the router-loader prerequisite seam is in place, the first ReaderRoute loader migration is complete, and sidecar consumers now read loader-seeded Query keys when present. The remaining FE choices are:

1. **Real-vault runtime rerun** — recommended before product-level performance claims, but no longer blocking FE implementation.
2. **Another narrow loader slice** — only with a documented payoff and static guards that preserve route-loader deps, sidecar deferral, and Query/cache ownership.
3. **FE Phase 7 — operational routes** — depends on BE work (`/indexing`, `/documents/$id`).
4. **BE / DB foundation work** — now scoped by `BE-DB-FOUNDATION-PLAN.md`; first implementation slice should be BE Phase 0 P0.1 or P0.2, not feature expansion.

Recommended order: rerun real-vault runtime metrics if making performance claims; otherwise start `BE-DB-FOUNDATION-PLAN.md` Phase 0 and keep additional features separate until the foundation gates pass.

## Deferred items still owed (not blocking Phase 4)

1. **Real-vault runtime rerun.** Synthetic Phase 0/1 runtime metrics are captured, but a real representative vault should be measured before user-facing latency claims.
2. **Live duplicate-fetch verification for `/api/agents`, `/api/ai/sessions`, `/api/search`, and `/api/scan`.** Static call-site audit + cache logic was checked, but Network-tab evidence under real navigation churn requires a running app and a representative vault — same blocker as item 1.
3. **Live sidecar-consumer smoke.** Static guards, lint, build, and repo smoke passed for the sidecar Query consumer migration, but no live CDP sidecar-consumer smoke was run in that session.

## What is NOT done by this handoff

- `BE-PLAN.md` and `DB-PLAN.md` remain broad planning artifacts. `BE-DB-FOUNDATION-PLAN.md` is the narrow execution plan for the next BE/DB work.
- Cross-plan dependencies (DB Phase 1 SQLite FTS5 `MATCH`, BE Phase A extraction lane, BE/DB document versioning) are not implemented.
- Phase 4 route ownership is implemented, but compatibility soak remains: `urlState.ts` still owns initial compact URL reads and path helpers.
- Phase 6 prefetch/deferred data acceptance gate is met live on the synthetic vault (hit rate 1.0 ≥ 0.5, no view-only body fetch on hover, sidecars deferred). The router-loader prerequisite seam slice landed 2026-05-21, `ReaderRoute` declares the first loader, and sidecar consumers now read loader-seeded Query keys when present. Search/Compare/Ask still do not declare loaders.
- No ADR has been written. The plans remain at "Accepted / In Progress on FE only" status; an ADR for the FE direction (TanStack Router + Query inside Vite, not a framework pivot) is a reasonable follow-up but is not blocking.

## How to resume

1. Read this file, then `README.md`, `FE-PLAN.md`, `BE-DB-FOUNDATION-PLAN.md`, and the latest Phase 6 closeout, in that order.
2. If continuing FE implementation: move to FE Phase 7 only once BE Phase A / required route data is ready, or define a narrower loader slice with a clear payoff. Keep the route, reader-cache, prefetch-policy, sidecar-deferred, hover-prefetch hit-rate, and sidecar Query consumer guards passing.
3. If pivoting to runtime metrics: rerun `tools/runtime-metrics-cdp-measure.cjs` against a real representative vault and append the second dataset to the Phase 0 closeout.
4. If pivoting away from FE: start `BE-DB-FOUNDATION-PLAN.md` Phase 0. Additional product features belong in later separate phases.
5. After any phase or slice completes: write its own closeout under `ai_docs/performance/`, update the row in `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`, and update this handoff's status table.
