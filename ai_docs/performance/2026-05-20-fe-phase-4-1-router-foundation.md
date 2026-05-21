# FE Phase 4.1 - TanStack Router Foundation

Date: 2026-05-20 (Asia/Manila)
Status: Complete for router foundation on lint / build / smoke / 8-case CDP URL compatibility check. Phase 4 remains in progress.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 4.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-20-fe-phase-3-11-final-appshell-compaction.md`](./2026-05-20-fe-phase-3-11-final-appshell-compaction.md).

## Scope

- In: add the TanStack Router foundation with pinned packages:
  - `@tanstack/react-router` `1.170.4`
  - `@tanstack/router-devtools` `1.167.0`
- In: introduce a code-based route tree for `/`, `/reader`, `/search`, `/compare`, and `/ask`.
- In: redirect legacy root compact URLs (`/?p=r`, `/?p=s`, `/?p=c`, `/?p=a`) to route paths while preserving compact search params.
- In: replace the Phase 3 active-workspace switch with a TanStack `<Outlet />`.
- In: keep existing provider contracts and bridge route paths back to `WorkspaceProvider.activePage`.
- In: add an 8-case Chrome CDP regression check for direct route URLs and legacy compact URLs.
- Out: route-level `useSearch()` / `useNavigate()` ownership for every compact key.
- Out: deletion of `urlState.ts` or `useAppShellUrlSync`.
- Out: Phase 7 operational routes such as `/documents/$documentId` and `/indexing`.

## Implementation

The app root now mounts:

```tsx
<RouterProvider router={router} />
```

The previous provider tree moved into `AppProviders`, preserving the provider order documented in code:

```text
server cache -> theme/commands -> vault -> workspace -> reader -> compare -> search -> reader cache -> marks -> shell
```

New router surfaces:

```ts
apps/web/src/routes/router.tsx
apps/web/src/routes/searchValidators.ts
apps/web/src/routes/workspaceRouteContext.tsx
apps/web/src/routes/{ReaderRoute,CompareRoute,SearchRoute,AskRoute}.tsx
```

`AppShellWorkspaceMain` now wraps the existing workspace props in `WorkspaceRouteContextProvider` and renders `<Outlet />`. Each route component reads the route context and renders the already-lazy workspace component for that workspace.

`useWorkspaceRouting()` keeps the old workspace state and the new URL path in sync during the transition:

```ts
export function useWorkspaceRouting();
```

`urlState.ts` gained path helpers and parser support for both repeated `f` params and TanStack Router's array-encoded `f` values:

```ts
workspacePageFromPath(pathname)
workspacePathForPage(page)
```

`zod` was intentionally removed from this first slice after bundle inspection. The current search validator is a small manual validator for string and string-array compact keys. Add a schema library later only if route search complexity justifies the entry-path cost.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1983 modules transformed; build passed). `pnpm run smoke` rebuilt the same asset set.

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 266 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-DpQvcQtH.js` | initial | 716,033 | **228,679** | **193,304** |
| `assets/ReaderRoute-YMmRVBu3.js` | lazy route | 1,808 | 857 | 763 |
| `assets/SearchRoute-8vLCMEK0.js` | lazy route | 784 | 464 | 411 |
| `assets/CompareRoute-DaQiu_Wp.js` | lazy route | 770 | 464 | 413 |
| `assets/AskRoute-LUlEZMQ8.js` | lazy route | 719 | 437 | 387 |
| `assets/SearchWorkspace-GldX0W8S.js` | lazy workspace | 8,499 | 2,788 | 2,499 |
| `assets/ComparePage-uET9MHqg.js` | lazy workspace | 8,674 | 2,713 | 2,410 |
| `assets/ReaderPage-B_B7D6BY.js` | lazy workspace | 22,448 | 7,234 | 6,457 |
| `assets/AskWorkspace-D6g_yiYd.js` | lazy workspace | 66,260 | 23,200 | 20,782 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.11 | After Phase 4.1 | Delta |
|---|---:|---:|---:|
| Raw | 678,879 | 768,209 | +89,330 B |
| Gzip | 209,991 | 239,077 | +29,086 B |
| Brotli | 177,188 | 202,190 | +25,002 B |

Initial JS gzip delta vs Phase 3.11 (`199,535 B`) is +29,144 B, above the +5 KB stop signal. The accepted justification is that this slice introduces the core router runtime and typed route ownership needed for Phase 4. It is not being presented as a speed win. The mitigation already applied in this slice:

- removed `zod` from the entry path and package graph;
- kept router devtools behind a dev-only lazy import so production builds do not emit devtools chunks;
- preserved workspace and viewer lazy chunks.

The initial JS remains 228,679 B gzip vs the Phase 0 baseline of 519,020 B gzip, down 290,341 B (-55.9%).

## URL Compatibility Audit

`tools/router-url-compat-cdp-check.cjs` opens eight URLs against the running app through Chrome CDP and checks both route path and active workspace tab:

```text
legacy reader compact URL  -> /reader  -> Reader
legacy search compact URL  -> /search  -> Search
legacy compare compact URL -> /compare -> Compare
legacy ask compact URL     -> /ask     -> Ask
direct /reader route       -> /reader  -> Reader
direct /search route       -> /search  -> Search
direct /compare route      -> /compare -> Compare
direct /ask route          -> /ask     -> Ask
```

All eight passed. Current compatibility note: the legacy compare root redirect serializes repeated `f` params as a JSON-style array in the URL search string, but the compact parser accepts both that form and repeated `f` params.

## Line Delta

`AppShell.tsx` remains the 29-line composition shell created in Phase 3.11. New route and provider files are small:

```text
apps/web/src/app/AppProviders.tsx 82
apps/web/src/routes/router.tsx 78
apps/web/src/routes/searchValidators.ts 66
apps/web/src/routes/workspaceRouteContext.tsx 52
apps/web/src/features/workspace/useWorkspaceRouting.ts 30
tools/router-url-compat-cdp-check.cjs 173
```

## Verification Commands Run

- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps plus `tsc --noEmit`.
- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `node --check tools/router-url-compat-cdp-check.cjs` - passed.
- `curl -s -I http://127.0.0.1:5173/reader` - HTTP 200.
- `curl -s -I http://127.0.0.1:5173/search?q=runtime-marker` - HTTP 200.
- `curl -s -I http://127.0.0.1:8787/docs` - HTTP 200.
- `node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` - passed, 8/8 URLs.

## Changed Files

- `apps/web/package.json` - added pinned TanStack Router packages; removed `zod` after bundle review.
- `pnpm-lock.yaml` - lockfile updates for router packages.
- `apps/web/src/App.tsx` - now mounts `RouterProvider`.
- `apps/web/src/app/AppProviders.tsx` - previous provider tree plus dev-only router devtools.
- `apps/web/src/routes/router.tsx` - code-based TanStack route tree.
- `apps/web/src/routes/searchValidators.ts` - compact route search validator and route path helpers.
- `apps/web/src/routes/workspaceRouteContext.tsx` - route-to-workspace prop bridge.
- `apps/web/src/routes/{ReaderRoute,CompareRoute,SearchRoute,AskRoute}.tsx` - lazy route components.
- `apps/web/src/components/AppShellWorkspaceMain.tsx` - replaces active-page switch with `<Outlet />`.
- `apps/web/src/features/workspace/useWorkspaceRouting.ts` - route path and `WorkspaceProvider.activePage` bridge.
- `apps/web/src/features/workspace/useAppShellController.ts` - uses router bridge for workspace activation.
- `apps/web/src/lib/urlState.ts` - path helpers and route-aware compact URL compatibility.
- `tools/router-url-compat-cdp-check.cjs` - CDP URL compatibility smoke.
- `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md` - this closeout.

## Effect And Provider Ordering

Provider order is preserved inside `AppProviders`. The only intentional behavior shift is navigation ownership for workspace tab activation: `useWorkspaceRouting()` calls TanStack Router navigation and then mirrors the active page into the existing `WorkspaceProvider` state. Existing provider APIs are unchanged.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 4.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Codex handoff: [`../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md).

## Remaining Risk

- Phase 4 is not complete. `urlState.ts` and `useAppShellUrlSync` remain compatibility shims, and route-level `useSearch()` / `useNavigate()` ownership is still owed.
- The legacy compare redirect's array-style `f` serialization is parsed correctly, but the next slice should either normalize it back to repeated `f` params or document the new canonical route form.
- The first router slice increases initial JS gzip by about 29 KB. This is justified as route architecture cost, not a performance improvement.
- Real-vault runtime metrics remain recommended before product-level performance claims.
