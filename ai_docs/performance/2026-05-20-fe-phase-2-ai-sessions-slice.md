# FE Phase 2 - TanStack Query Slice: `/api/ai/sessions`

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build/lint/smoke and static call-site audit. Live Network-tab duplicate-fetch evidence is deferred with the Phase 0 runtime fixture work.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 2.
Previous slice: [`2026-05-20-fe-phase-2-tanstack-agents-slice.md`](./2026-05-20-fe-phase-2-tanstack-agents-slice.md).

## Scope

- In: move the AI session list fetch (`GET /api/ai/sessions`) into TanStack Query with `qk.ai.sessions(vaultId)`, keep the existing reducer-driven `state.sessions` surface through a bridge effect, and wrap `POST /api/ai/sessions` in `useMutation`.
- In: invalidate `qk.ai.sessions(vaultId)` after session creation and before manual session refreshes triggered by AI runs that save a session.
- In: update `apps/web/src/lib/queryKeys.ts` ownership notes to mark `ai.sessions` as TanStack-owned.
- Out: `GET /api/ai/sessions/{session_id}` detail reads. Those still use the existing imperative `getAiSession()` effect and remain a later slice.
- Out: AI token streaming, search, scan, reader resource cache, annotations, bookmarks, memory, and optimistic UI.

## Implementation

`apps/web/src/features/ai/AIChatProvider.tsx` now owns the session list query:

```tsx
const sessionsQuery = useQuery({
  queryKey: qk.ai.sessions(workspace.vaultId),
  queryFn: () => listAiSessions(workspace.vaultId),
  enabled: Boolean(workspace.vaultId),
  staleTime: 30 * 1000,
});
```

A bridge effect filters the cached vault-wide list through the existing workspace rules (`sessionMatchesWorkspace`) and dispatches `sessions_loaded`, preserving the reducer/consumer contract used by `AIChatDrawer` and `AskWorkspace`.

Session creation now goes through `useMutation`. On success it invalidates `qk.ai.sessions(vaultId)` without forcing an extra active refetch; the existing `refreshSessions(preferredSessionId)` path then refetches through the Query observer and keeps the preferred session selection behavior intact.

The AI run stream is still reducer/SSE-owned. When the stream reports `session_saved`, the provider invalidates and refetches the session list through the same `refreshSessions()` helper. Token streams were not moved into Query.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1852 modules, 4.97 s).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 161 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-CXSdNv91.js` | initial | 715,452 | **228,035** | **191,380** |
| `assets/PdfViewer-BMrlRcXS.js` | lazy | 462,482 | 137,069 | 114,437 |
| `assets/SpreadsheetViewer-zoxip_qR.js` | lazy | 336,061 | 114,797 | 95,782 |
| `assets/DocxViewer-m4rZXHzn.js` | lazy | 174,908 | 51,278 | 45,448 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 2 slice 1 | After this slice | Delta |
|---|---:|---:|---:|
| Raw | 763,982 B | 767,628 B | +3,646 B |
| Gzip | 237,320 B | 238,434 B | **+1,114 B** |
| Brotli | 199,092 B | 200,264 B | +1,172 B |

The initial JS gzip increase is under the handoff stop threshold (+5 KB). This slice pays only local provider/query code; the TanStack Query library foundation was already paid in the `/api/agents` slice.

## Static Call-Site Audit

- `grep -rEn '\blistAiSessions\b' apps/web/src` returns only:
  - `apps/web/src/lib/api.ts` export.
  - `apps/web/src/features/ai/AIChatProvider.tsx` import and `useQuery` query function.
- `grep -rEn '\bcreateAiSession\b' apps/web/src` returns only:
  - `apps/web/src/lib/api.ts` export.
  - `apps/web/src/features/ai/AIChatProvider.tsx` import and `useMutation` mutation function.
- `grep -rEn '\bgetAiSession\b' apps/web/src` still returns the detail-read effect in `AIChatProvider.tsx`. That is intentional: `/api/ai/sessions/{session_id}` was not migrated in this slice.

No delete session mutation exists in the current generated API or backend routes, despite older handoff wording mentioning create/delete.

## Changed Files

- `apps/web/src/features/ai/AIChatProvider.tsx` - migrated session list and create-session write path to Query/mutation while preserving reducer state and SSE streaming.
- `apps/web/src/lib/queryKeys.ts` - marked `ai.sessions` as TanStack-owned and left `ai.session` detail reads as reserved.
- `ai_docs/performance/2026-05-20-fe-phase-2-ai-sessions-slice.md` - this closeout.

## Verification

- `pnpm --filter @docs-workbench/web build` - passed. Vite large-chunk warning persists on the residual main bundle, as before.
- `pnpm --filter @docs-workbench/web lint` - passed. Runs component line cap and `tsc --noEmit`.
- `pnpm run smoke` - passed. `smoke:prefetch` passed; turbo reports 4/4 tasks successful.
- Node `zlib` asset-size capture - passed; numbers recorded above.
- Static call-site audit for `listAiSessions`, `createAiSession`, and `getAiSession` - passed with the intentional detail-read caveat above.

Not run:

- Live duplicate-fetch verification in a browser Network tab. This still needs a running app plus representative vault, same blocker as Phase 0 runtime metrics.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 2.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous Query foundation slice: [`2026-05-20-fe-phase-2-tanstack-agents-slice.md`](./2026-05-20-fe-phase-2-tanstack-agents-slice.md).

## Remaining Risk

- The reducer bridge now dispatches from cached Query data. This preserves the current surface, but live duplicate-fetch evidence is still deferred until a representative vault can be exercised in a browser.
- `getAiSession()` detail reads remain imperative. That is deliberate scope control, but future slices should decide whether `qk.ai.session(sessionId)` should become TanStack-owned.
- `refreshSessions()` refetches after session-saving AI streams. This keeps behavior close to the old imperative path, but the stream itself remains outside Query by design.
