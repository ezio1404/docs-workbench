# FE Phase 6.1 - Route Preload Policy And View-Only Guard

Date: 2026-05-21 (Asia/Manila)
Status: Complete on lint / build / smoke / static prefetch guard / live CDP hover-prefetch check.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-20-fe-phase-5-reader-cache-query-wrap.md`](./2026-05-20-fe-phase-5-reader-cache-query-wrap.md).

## Scope

- In: add a shared route preload helper for workspace and reader-document intent surfaces.
- In: preload route chunks for Reader/Search/Compare/Ask tab and reader handoff intent.
- In: keep document body prefetch allow-listed to Markdown/text-capable documents.
- In: add static and live CDP guards proving view-only hover does not fetch document bodies.
- Out: route loader migration, deferred annotations/bookmarks/memory loading, `<Await>` surfaces, and hit-rate telemetry.
- Out: real-vault performance claims.

This is the first Phase 6 slice, not full Phase 6 completion.

## Implementation

`apps/web/src/routes/routePreload.ts` is the new policy boundary. It builds compact route targets for `/reader`, `/search`, `/compare`, and `/ask`, and exposes `routePreloadTargetForReaderDocument()`.

The reader-document policy is explicit:

- text-capable documents return `prefetchBody: true`,
- view-only documents return `prefetchBody: false`,
- both can still route-preload the Reader chunk and compact URL target.

`useReaderPrefetch()` now calls `router.preloadRoute()` through that helper before it considers body prefetch. The body fetch call to `readerCache.prefetchDocument()` is skipped unless the helper marks the document text-capable, so PDF/DOCX/XLSX/HTML view-only intent no longer reaches `/api/read`.

Workspace tabs now route-preload on hover/focus through `useWorkspaceRouting().preloadWorkspacePage()`. Reader page Search/Ask/Compare buttons also preload their route targets on hover/focus, with Ask carrying the active document path and AI context mode.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1988 modules transformed; build passed).

| File | Role | Raw | Gzip |
|---|---|---:|---:|
| `assets/index-BL8wwnYJ.js` | initial | 718,029 B | **229,366 B** |
| `assets/ReaderRoute-UvPS2dlv.js` | route chunk | 2,530 B | 1,200 B |
| `assets/ReaderPage-DhZvCaRO.js` | reader page chunk | 22,580 B | 7,280 B |

Initial JS delta versus Phase 5: +2,422 B raw / +784 B gzip / +635 B brotli. The slice stays below the +5 KB initial-gzip stop signal and remains 289,654 B gzip below the Phase 0 baseline of 519,020 B.

## Hover-Prefetch Audit

Live CDP check against `/tmp/docs-workbench-runtime-vault`:

| Intent surface | Observed `/api/read` calls | Result |
|---|---:|---|
| Hover `view-only/sample-10-page.pdf` | 0 | Passed |
| Hover `codex/review.md` | 1 | Passed |

The guard disables Chrome's HTTP cache, clears saved workspace state in the test page, scans the synthetic mixed-format fixture, clears the request log after scan settle, then hovers one view-only PDF and one Markdown document from the source tree.

## Verification Commands Run

- `node tools/reader-prefetch-policy-check.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including line caps and `tsc --noEmit`.
- `node --check tools/reader-prefetch-viewonly-cdp-check.cjs` - passed.
- `node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large chunk warning remains.
- `pnpm run smoke` - passed.
- `git diff --check` - passed.

## Changed Files

- `apps/web/src/routes/routePreload.ts` - new route preload target helper and text-only body-prefetch policy.
- `apps/web/src/features/reader/useReaderPrefetch.ts` - preloads route targets and skips body prefetch unless the helper allow-lists the document.
- `apps/web/src/features/workspace/useWorkspaceRouting.ts` - exposes `preloadWorkspacePage()` using TanStack Router `preloadRoute()`.
- `apps/web/src/features/workspace/useAppShellController.ts` - wires workspace tab and Reader page intent preload callbacks.
- `apps/web/src/components/AppShellHeader.tsx` and `apps/web/src/components/WorkspacePageTabs.tsx` - pass hover/focus route preload through workspace tabs.
- `apps/web/src/components/reader/ReaderPage.tsx` - preloads Search/Ask/Compare route targets on handoff button hover/focus.
- `tools/reader-prefetch-policy-check.cjs` - static Phase 6 policy guard.
- `tools/reader-prefetch-viewonly-cdp-check.cjs` - live CDP guard for view-only hover no-body-fetch behavior.
- `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md` - this closeout.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous closeout: [`./2026-05-20-fe-phase-5-reader-cache-query-wrap.md`](./2026-05-20-fe-phase-5-reader-cache-query-wrap.md).

## Remaining Risk

- Full Phase 6 is still open: route loaders, deferred annotations/bookmarks/memory loading, and `<Await>` boundaries have not been implemented.
- The Phase 6 hit-rate target is not instrumented yet; this slice verifies the no-view-only-body-fetch invariant and one Markdown body-prefetch path.
- The live CDP guard uses the synthetic mixed-format fixture. Real-vault runtime metrics remain recommended before product-level performance claims.
