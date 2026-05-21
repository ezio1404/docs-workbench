# FE Phase 2 - TanStack Query Slice: `/api/search`

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build/lint/smoke and static call-site audit. Live browser duplicate-fetch and warm-cache timing evidence is deferred with the representative-vault runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 2.
Previous slice: [`2026-05-20-fe-phase-2-ai-sessions-slice.md`](./2026-05-20-fe-phase-2-ai-sessions-slice.md).

## Scope

- In: move `GET /api/search` ownership to TanStack Query through the `SearchProvider` Query runner.
- In: preserve the existing `SearchProvider` reducer state (`searchResults`, `searchTotal`, paging, filters, scope state) and the existing `SearchWorkspace`/`AppShell` consumer surface.
- In: keep explicit Search clicks fresh while allowing page-key cache reuse for pagination.
- In: update `apps/web/src/lib/queryKeys.ts` ownership notes to mark `search.results` as TanStack-owned.
- Out: TanStack Router, route loaders, Search UI redesign, backend search changes, scan migration, and runtime browser verification.

## Handoff Constraint Note

`HANDOFF-CODEX.md` said not to modify `apps/web/src/app/AppShell.tsx` for Phase 2 endpoint slices. That constraint conflicted with the documented `/api/search` slice because the only search call site was `AppShell.handleSearch`. This slice keeps the AppShell change narrow: it removes the direct `searchDocs()` call and routes the existing handlers through `SearchProvider.runSearch()`. No AppShell decomposition or workspace restructuring was done.

## Implementation

`apps/web/src/features/search/SearchProvider.tsx` now imports `useQueryClient`, `searchDocs`, and `qk`. It exposes:

```ts
runSearch({ vaultId, query, options, fresh }): Promise<SearchResultPage>
```

The runner builds a stable key with `qk.search.results(vaultId, query, filters)`, invalidates that exact key when `fresh` is requested, then calls `queryClient.fetchQuery(...)` and dispatches `page/changed` into the existing reducer.

`apps/web/src/app/AppShell.tsx` now calls `runSearch()` in:

- restored search URLs after scan,
- normal Search button / command-palette runs,
- scope/filter/page/limit changes through the existing `handleSearch()` wrapper.

The explicit Search button path remains fresh (`fresh: true` by default when no offset is supplied). Pagination can reuse cached page keys because page changes pass an explicit offset.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1852 modules, 4.85 s).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-BHGTHyP4.js` | initial | 716,154 | **228,301** | **191,474** |
| `assets/PdfViewer-r2V6UPp-.js` | lazy | 462,482 | 137,070 | 114,441 |
| `assets/SpreadsheetViewer-BPvW2xNu.js` | lazy | 336,061 | 114,797 | 95,728 |
| `assets/DocxViewer-DzQv0Dfr.js` | lazy | 174,908 | 51,278 | 45,450 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 2 slice 2 | After this slice | Delta |
|---|---:|---:|---:|
| Raw | 767,628 B | 768,330 B | +702 B |
| Gzip | 238,434 B | 238,700 B | **+266 B** |
| Brotli | 200,264 B | 200,360 B | +96 B |

The initial JS gzip increase is far below the handoff stop threshold (+5 KB). The Query library foundation was already paid in the `/api/agents` slice.

## Static Call-Site Audit

- `grep -rEn '\bsearchDocs\b' apps/web/src` returns only:
  - `apps/web/src/lib/api.ts` export.
  - `apps/web/src/features/search/SearchProvider.tsx` import and Query runner call.
- `grep -rEn '\brunSearch\b' apps/web/src` shows the provider surface plus two AppShell call paths:
  - restored search after scan,
  - `handleSearch()` for active Search interactions.

## Changed Files

- `apps/web/src/features/search/SearchProvider.tsx` - added the Query runner, stable search filters, and reducer bridge through the existing `page/changed` action.
- `apps/web/src/app/AppShell.tsx` - replaced direct `searchDocs()` calls with `runSearch()` from `useSearch()`.
- `apps/web/src/lib/queryKeys.ts` - marked `search.results` as Query-owned.
- `ai_docs/performance/2026-05-20-fe-phase-2-search-slice.md` - this closeout.

## Verification

- `pnpm --filter @docs-workbench/web build` - passed. Existing Vite large-chunk warning persists on the residual main bundle.
- `pnpm --filter @docs-workbench/web lint` - passed. Runs component line cap and `tsc --noEmit`.
- `pnpm run smoke` - passed. `smoke:prefetch` passed; turbo reports 4/4 tasks successful.
- Node `zlib` asset-size capture - passed; numbers recorded above.
- Static call-site audit for `searchDocs` and `runSearch` - passed.

Not run:

- Live duplicate-fetch verification in a browser Network tab.
- Time-to-first-search-hit warm/cold runtime metrics.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 2.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous Query slice: [`2026-05-20-fe-phase-2-ai-sessions-slice.md`](./2026-05-20-fe-phase-2-ai-sessions-slice.md).

## Remaining Risk

- Search is now Query-owned through `queryClient.fetchQuery()` rather than a component-level `useQuery()` observer. This matches the product's click-to-run search semantics and preserves the existing reducer/UI contract, but it is a deliberate implementation adaptation from the handoff's generic `useQuery` template.
- Runtime cache evidence is still deferred until a representative vault is available.
- `/api/scan` is the only remaining Phase 2 endpoint from the original low-risk list.
