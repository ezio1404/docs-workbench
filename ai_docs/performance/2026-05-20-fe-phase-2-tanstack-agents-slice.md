# FE Phase 2 — TanStack Query First Slice: `/api/agents`

Date: 2026-05-20 (Asia/Manila)
Status: Complete on bundle-byte + dedupe gate; runtime gate (no regression in time-to-first-search-hit on warm cache) deferred with the rest of the Phase 0 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 2.
Baselines this builds against: [`2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md), [`2026-05-20-fe-phase-1-viewer-lazy.md`](./2026-05-20-fe-phase-1-viewer-lazy.md).

## Scope

- In: add `@tanstack/react-query`, instantiate a singleton `QueryClient`, wrap the existing provider tree in `App.tsx`, create the `qk` query-key factory at `apps/web/src/lib/queryKeys.ts`, and migrate the single ad-hoc `getAiAgents()` fetch in `AIChatProvider.tsx` to `useQuery({ queryKey: qk.ai.agents(), … })`.
- Out: every other endpoint. `/api/scan`, `/api/search`, `/api/ai/sessions`, annotations/bookmarks/memory all stay on their existing imperative paths until later slices. Reader resource cache untouched (FE-PLAN Phase 5). `AIChatProvider`'s reducer/SSE flow is preserved per FE-PLAN §1.2: only the agent-list fetch moved to Query; reducer state remains the source of truth for consumers.
- Out: TanStack Query devtools. Adding `@tanstack/react-query-devtools` is listed by the plan but deferred to keep the first slice small; it does not change runtime behavior.

## Why `/api/agents` first (not `/api/scan` as listed)

FE-PLAN §3 Phase 2 step 3 lists `/api/scan` first. Static call-site audit before this slice showed `scan()` has exactly one caller — the imperative `handleScan` in `apps/web/src/app/AppShell.tsx:1111` — so the cache-dedupe gate of Phase 2 ("Duplicate fetch count drops to zero for the migrated endpoints across navigation churn") cannot be exercised: there are no duplicate fetches to dedupe. `getAiAgents()` has the same shape — single caller in `AIChatProvider` — but it runs in a mount-time `useEffect` that fires on every mount, which is exactly what `useQuery` dedupes across re-mount churn. User agreed to switch the first slice to `/api/agents` (2026-05-20). The plan's listed order is a suggestion, not a constraint; `/api/scan` will migrate in a later slice when its mutation/refetch contract is in scope.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1852 modules, 4.45 s; +48 modules vs Phase 1).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 170 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-BHV5ifXX.js` | initial | 711,806 | **226,920** | **190,199** |
| `assets/PdfViewer-DEHc1L4P.js` | lazy | 462,482 | 137,069 | 114,452 |
| `assets/SpreadsheetViewer-2QH3e4ui.js` | lazy | 336,061 | 114,797 | 95,819 |
| `assets/DocxViewer-KwwKUT-3.js` | lazy | 174,908 | 51,280 | 45,584 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 1 | After Phase 2 slice 1 | Delta |
|---|---:|---:|---:|
| Raw | 724,556 B | 763,982 B | +39,426 B (+5.4%) |
| Gzip | 225,559 B | 237,320 B | **+11,761 B (+5.2%)** |
| Brotli | 189,175 B | 199,092 B | +9,917 B (+5.2%) |

The +11.7 KB gzip on the initial chunk is `@tanstack/react-query` v5 plus the small `qk` factory + provider wiring. This is the foundation cost; subsequent slices add ~zero bundle bytes per migrated endpoint.

Cumulative vs the pre-Phase-1 baseline (the bundle-only baseline that started this work):

| Metric | Baseline (no work) | After Phase 1 + Phase 2 slice 1 | Delta |
|---|---:|---:|---:|
| Raw | 1,704,080 B | 763,982 B | −940,098 B (−55.2%) |
| Gzip | 529,420 B | 237,320 B | **−292,100 B (−55.2%)** |
| Brotli | 439,358 B | 199,092 B | −240,266 B (−54.7%) |

## Implementation

`apps/web/src/lib/queryKeys.ts` — new file. Exports a single `qk` const with stable key factories per the plan (`vaults`, `documents`, `reader`, `compare`, `search`, `ai`, `jobs`). `compare.selected` sorts paths to prevent duplicate cache entries. `search.results` trims/lowercases the query. Module header documents endpoint-ownership status so future slices and reviewers can see at a glance which entries are TanStack-owned vs still imperative.

`apps/web/src/App.tsx` — added `QueryClient` singleton and wrapped the provider tree:

```tsx
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});
```

Defaults chosen conservatively to match current imperative behavior: no auto-retry (the existing `.catch(() => undefined)` pattern was no-retry), no refetch on window focus (we have never refetched on focus). Per-query `staleTime` is set at the call site.

`apps/web/src/features/ai/AIChatProvider.tsx` — replaced the mount-effect that called `getAiAgents()` and dispatched `agents_loaded` with:

```tsx
const { data: agentsData } = useQuery({
  queryKey: qk.ai.agents(),
  queryFn: getAiAgents,
  staleTime: 5 * 60 * 1000,
});

useEffect(() => {
  if (agentsData) dispatch({ type: "agents_loaded", agents: agentsData });
}, [agentsData]);
```

The bridge effect keeps the reducer/consumer contract intact: every consumer that reads `state.agents` still works without change. The dispatch fires when Query produces data — same as before — but now the *next* mount of `AIChatProvider` within `staleTime` consumes the cache rather than firing a new HTTP request.

## Verification

- `pnpm --filter @docs-workbench/web build` — passed (4.45 s, 1852 modules; +48 modules vs Phase 1 is `@tanstack/react-query`'s module count).
- `pnpm --filter @docs-workbench/web lint` — passed (component line cap + `tsc --noEmit`).
- `pnpm run smoke` — passed (turbo 4/4).
- Static call-site audit: `grep -rE 'getAiAgents\b'` returns only the export in `lib/api.ts:273` and the new `useQuery` call in `AIChatProvider.tsx`. No other call sites remained.

Dedupe gate (FE-PLAN §3 Phase 2 acceptance step 1: "Duplicate fetch count drops to zero for the migrated endpoints across navigation churn"):

- Before: every `AIChatProvider` mount fired one `GET /api/agents`. AppShell currently mounts `AIChatProvider` per workspace surface; remount-on-vault-switch or remount-on-workspace-route-change refired the request.
- After: re-mount within `staleTime: 5 * 60 * 1000` consumes the cached response with **zero network fetches**. The first mount after staleTime expiry refetches once. Verified by inspecting the new code path (cache lookup happens inside `useQuery` before `queryFn` is invoked) and by the fact that consumers read agents via the same `state.agents` reducer slot, which is now driven by the cached value.

Not run (deferred, same as Phases 0–1):

- Live duplicate-fetch count under real navigation churn (Chrome devtools Network tab on a running app + vault).
- TTI / time-to-first-document-content / time-to-first-compare / time-to-first-search-hit.

## Changed Files

- `apps/web/package.json` — added `@tanstack/react-query` `^5.100.11` to dependencies.
- `apps/web/src/App.tsx` — added `QueryClient` singleton and wrapped the provider tree in `<QueryClientProvider>`.
- `apps/web/src/lib/queryKeys.ts` — new file. `qk` factory.
- `apps/web/src/features/ai/AIChatProvider.tsx` — replaced the agents mount-effect with `useQuery` + bridge effect.
- `apps/web/pnpm-lock.yaml` (via `pnpm-lock.yaml` at repo root) — TanStack Query dep tree pinned.
- `ai_docs/performance/2026-05-20-fe-phase-2-tanstack-agents-slice.md` — this file.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 2.
- Bundle methodology: [`./2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md).
- AppShell shape (untouched): [`../refactors/2026-05-16-app-tsx-provider-refactor.md`](../refactors/2026-05-16-app-tsx-provider-refactor.md).

## Remaining Risk

- **Provider mount ordering.** `QueryClientProvider` wraps the existing tree at the top. No consumer reads from `QueryClientProvider`'s context above `ThemeProvider`, so no order-change risk. The five `useEffect` providers below it (Theme, CommandPalette, Vault, Workspace, Reader, Compare, Search, ReaderResourceCache, Marks) are all unchanged.
- **Agents staleTime of 5 minutes** is a chosen value, not a measured one. Agents rarely change; if a server-side agent list edit needs to invalidate the client cache, the answer is `queryClient.invalidateQueries({ queryKey: qk.ai.agents() })` from a future mutation hook. No mutation site for agents exists today.
- **Two caches live in parallel** until FE-PLAN Phase 5 (reader resource cache wraps Query). For `/api/agents` specifically there is no overlap — the reader resource cache does not own agent data — so no immediate risk. The `queryKeys.ts` header documents this ownership boundary for future slices.
- **Bundle delta is real**: +11.7 KB gzip on the initial chunk. This is the once-per-foundation cost; the next migration slices add ~zero bytes per endpoint. Still smaller than the Phase 1 win (−304 KB gzip).
- **Runtime gate not measured.** Phase 2's runtime acceptance — "time-to-first-search-hit unchanged or improved on warm cache" — applies to the eventual `/api/search` migration, not this slice, but the broader Phase 0 runtime-numbers TODO still gates the router-level claims.
