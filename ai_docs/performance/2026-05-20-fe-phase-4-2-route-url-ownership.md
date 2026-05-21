# FE Phase 4.2 - Route-Level Compact URL Ownership

Date: 2026-05-20 (Asia/Manila)
Status: Complete on lint / build / smoke / live 8-case CDP route compatibility. Phase 4 remains in compatibility soak.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 4.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-20-fe-phase-4-1-router-foundation.md`](./2026-05-20-fe-phase-4-1-router-foundation.md).

## Scope

- In: move compact URL write ownership from the AppShell URL-sync shim to TanStack route hooks.
- In: keep legacy compact long aliases parseable on read while route hooks write compact keys.
- In: route-owned URL builders for Reader, Search, Compare, and Ask.
- In: remove the obsolete `useUrlSync.ts` browser-history writer after route consumers replaced it.
- In: keep `urlState.ts` as read-compatibility and initial-hydration support.
- Out: provider hydration migration from `readCompactUrlState()` to router loaders.
- Out: search filter URL expansion beyond the previous compact writer's `q` behavior.
- Out: Phase 5 reader resource cache changes.

## Implementation

Route search builders now live in:

```ts
apps/web/src/features/url-state/routeSearchBuilders.ts
```

Builder signatures:

```ts
buildReaderSearch(state): CompactRouteSearch
buildCompareSearch(state): CompactRouteSearch
buildSearchSearch(state): CompactRouteSearch
buildAskSearch(state): CompactRouteSearch
compactRouteSearchEqual(left, right): boolean
```

Route hooks now own compact URL writes from inside route components:

```ts
useReaderUrlOwnership({ activeSearchHighlight, enabled })
useCompareUrlOwnership({ enabled, selectedDocs })
useSearchUrlOwnership({ enabled })
useAskUrlOwnership({ enabled })
```

Route hooks are mounted only under their owning routes:

```text
ReaderRoute.tsx  -> useReaderUrlOwnership()
SearchRoute.tsx  -> useSearchUrlOwnership()
CompareRoute.tsx -> useCompareUrlOwnership()
AskRoute.tsx     -> useAskUrlOwnership()
```

`p` is now read-compatible legacy state. Canonical page ownership is the route path
(`/reader`, `/search`, `/compare`, `/ask`). Other compact keys remain route search
params: `d`, `r`, `h`, `an`, `bm`, `q`, `sh`, repeated `f`, `m`, `n`, `s`,
`bs`, and `ctx`.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1986 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 266 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-Cdo9wiJo.js` | initial | 714,118 | **228,166** | **192,877** |
| `assets/routeSearchBuilders-7AmifPiQ.js` | lazy helper | 1,705 | 852 | 757 |
| `assets/ReaderRoute-BkC6_WuJ.js` | lazy route | 2,573 | 1,223 | 1,093 |
| `assets/SearchRoute-CIvJz8-M.js` | lazy route | 1,079 | 616 | 567 |
| `assets/CompareRoute-BLHaLv7a.js` | lazy route | 1,332 | 737 | 648 |
| `assets/AskRoute-qMTrp2ce.js` | lazy route | 1,125 | 652 | 584 |

Initial JS delta:

| Metric | Phase 4.1 | Phase 4.2 | Delta |
|---|---:|---:|---:|
| Raw | 716,033 B | 714,118 B | -1,915 B |
| Gzip | 228,679 B | 228,166 B | -513 B |
| Brotli | 193,304 B | 192,877 B | -427 B |

## AppShell.tsx Line Delta

`AppShell.tsx` remains the 29-line composition shell from Phase 3.11 / 4.1.

| File | Phase 4.1 | Phase 4.2 | Delta |
|---|---:|---:|---:|
| `apps/web/src/app/AppShell.tsx` | 29 | 29 | 0 |
| `apps/web/src/features/workspace/useAppShellController.ts` | 649 | 649 | 0 |
| `apps/web/src/features/url-state/routeSearchBuilders.ts` | 0 | 155 | +155 |

## URL Compatibility Audit

Live CDP route compatibility:

| Case | Result |
|---|---|
| legacy reader compact URL -> `/reader` -> Reader | Passed |
| legacy search compact URL -> `/search` -> Search | Passed |
| legacy compare compact URL -> `/compare` -> Compare | Passed |
| legacy ask compact URL -> `/ask` -> Ask | Passed |
| direct `/reader` route -> Reader | Passed |
| direct `/search` route -> Search | Passed |
| direct `/compare` route -> Compare | Passed |
| direct `/ask` route -> Ask | Passed |

Static URL ownership audit:

- `compactBrowserUrl`, `CompactUrlBuildState`, `useUrlSync`, and direct `history.replaceState` URL writing have zero call sites under `apps/web/src`.
- `ReaderRoute`, `SearchRoute`, `CompareRoute`, and `AskRoute` are the only route ownership hook mounts.
- `stringifyCompactRouteSearch()` appends arrays as repeated params, so compare files use repeated `f` in canonical route writes.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web lint` - passed.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large chunk warning remains.
- `pnpm run smoke` - passed.
- `node --check tools/router-url-compat-cdp-check.cjs` - passed.
- `git diff --check` - passed.
- `curl -s -I http://127.0.0.1:5173/reader` - HTTP 200.
- `curl -s -I http://127.0.0.1:8787/docs` - HTTP 200.
- `node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` - passed, 8/8 URLs.

## Changed Files

- `apps/web/src/features/url-state/routeSearchBuilders.ts` - new route-search builders and shallow compact-search equality.
- `apps/web/src/features/url-state/useReaderUrlOwnership.ts` - new Reader route URL writer for document, panel, heading, marks, and search-hit params.
- `apps/web/src/features/url-state/useSearchUrlOwnership.ts` - new Search route URL writer for query params.
- `apps/web/src/features/url-state/useCompareUrlOwnership.ts` - new Compare route URL writer for files, mode, limit, sync, and base source.
- `apps/web/src/features/url-state/useAskUrlOwnership.ts` - new Ask route URL writer for document and AI context mode.
- `apps/web/src/routes/ReaderRoute.tsx` - mounts Reader URL ownership.
- `apps/web/src/routes/SearchRoute.tsx` - mounts Search URL ownership.
- `apps/web/src/routes/CompareRoute.tsx` - mounts Compare URL ownership.
- `apps/web/src/routes/AskRoute.tsx` - mounts Ask URL ownership.
- `apps/web/src/lib/urlState.ts` - kept as read-compatibility and initial-hydration support; old compact writer removed.
- `apps/web/src/features/url-state/useUrlSync.ts` - removed obsolete AppShell browser-history writer.
- `ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md` - this closeout.

## Effect And Provider Ordering

Provider order is unchanged. Initial route hydration still flows through
`AppProviders -> readCompactUrlState()`, and route URL hooks defer writes until
`urlSyncReady` is true after scan/workspace hydration. This preserves initial
deep-link restoration before canonical route writes clean up the URL.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 4.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous closeout: [`./2026-05-20-fe-phase-4-1-router-foundation.md`](./2026-05-20-fe-phase-4-1-router-foundation.md).

## Remaining Risk

- `urlState.ts` remains necessary for initial compact URL reads and direct route path helpers; do not delete it yet.
- Full provider hydration from TanStack Router loaders is deferred.
- Search route URL ownership currently preserves the prior compact writer's shareable `q` behavior; source/extension/kind filter URL ownership remains future scope if product needs it.
- Real-vault runtime metrics remain recommended before product-level performance claims.
