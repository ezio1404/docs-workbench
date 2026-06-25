# Closeout — FE Phase 7 Operational Routes (foundation slice)

Date: 2026-06-19
Workstream: `ai_docs/_ONGOING/upgrade-plan` — FE Phase 7.
Depends on: BE/DB foundation Phase 1 (1.1 `/api/documents`, 1.2 `/api/indexing`).

## Goal

Ship `/indexing` and `/documents/$id` as real routes over the new read models —
the foundation versions (status + metadata), not the extraction/citation
dashboards (those stay gated on BE A-5 / B). Owner directive drove the
architecture: **separate per-route pages, no god shell, scalability + performance**
([[fe-route-page-separation]]).

## Architecture decision

The blocker: every route rendered inside one `AppShell` whose chrome is driven by
a `WorkspacePage` union used in ~21 sites. Ops pages aren't content workspaces, so
folding them into that union (or stuffing them in the shell Outlet) was the wrong
abstraction.

Chosen: **standalone pages without the AppShell chrome**, branched *below* the
always-mounted workspace providers (not a pathless layout route — that folded
`workspace` into TanStack's typed route ids and broke every
`useNavigate({ from: "/reader" })`; reverted):

```
RootLayout (Query/Theme/Settings/CommandPalette/Vault)
  └─ WorkspaceLayout (Editor/Workspace/Reader/Compare/Search — always mounted)
       └─ WorkspaceChrome: isStandalonePath(pathname)
            ├── true  → <Outlet/>   // /indexing, /documents/* render bare (no AppShell)
            └── false → <AppShell/> // reader/search/compare/ask chrome + Outlet
```

**Why always-mounted providers, not branched at the provider level:** a first cut
branched the providers by pathname in `RootLayout`. That tore the providers down
for one frame during navigation while the router still rendered the *leaving*
workspace route (lazy-chunk pending window) — it crashed on
`useWorkspaceRouteContext`, then `useMarks`, then `useReader`. Keeping the providers
mounted and branching only the chrome eliminates the race; the four workspace route
components additionally guard on a null route-context and render nothing for that
one frame. Verified: reader↔indexing↔workspace round-trips, no console errors.

Wins: ops pages skip the heavy AppShell render (tree + reader); both are code-split
(`IndexingRoute-*.js`, `DocumentRoute-*.js`); **zero** changes to the
`WorkspacePage` union or the content-route ids. Trade: the cheap context providers
stay mounted on ops pages (no active doc ⇒ no fetches). Full per-route provider
*scoping* needs the layout-route path (deferred — see the id-folding note above).

## What changed (`apps/web`)

- `app/AppProviders.tsx` — `RootLayout` (global providers) → always-mounted
  `WorkspaceLayout` (workspace providers) → `WorkspaceChrome` (AppShell vs bare
  `<Outlet/>` by pathname).
- `routes/router.tsx` — root component = `RootLayout`; added `indexing` and
  `documents/$documentId` routes (lazy/code-split) as siblings of the content
  routes (ids unchanged).
- `routes/workspaceRouteContext.tsx` + the 4 workspace route components
  (`ReaderRoute`/`SearchRoute`/`CompareRoute`/`AskRoute`) — `useWorkspaceRouteContext`
  now returns `null` instead of throwing; each route calls its URL-ownership hook
  with `enabled` gated on context presence, then returns `null` when absent (the
  one-frame transition window).
- `routes/IndexingRoute.tsx`, `routes/DocumentRoute.tsx` — the two standalone
  pages (+ a shared `OpsPage`/`Empty` shell). Read vault id from
  `getActiveVaultId()` (storage), so they don't depend on the workspace scan.
- `features/command-palette/useCommandItems.ts` — two commands so both ops routes
  are reachable in-app: "Open Indexing status" (`navigate({ to: "/indexing" })`)
  and "Open document details" for the active reader doc (async: `getDocumentByPath`
  mints the id server-side, then `navigate({ to: "/documents/$documentId", params })`).
- `lib/api.ts` — added `getDocumentByPath` (`GET /api/documents?path=`) so the FE
  can mint a `/documents/$id` link from a path it holds without duplicating the
  server's id encoding.
- `lib/api.ts` (`getIndexingStatus`, `getDocumentDetailById` + types),
  `lib/queryKeys.ts` (`indexing.status`, `documents.byId`),
  `lib/generated/api-types.ts` (regenerated against the API).

## Verification

- `tsc -b` clean; `vite build` clean (ops routes confirmed as separate chunks).
- In-browser (Playwright, 1280×900, against the live preview origin with proxied
  API): `/indexing` renders Healthy / 254 indexed / not stale / fingerprint;
  `/documents/$id` renders title/path/renderer/size/version-token + 7 headings.
  Command palette → "Open Indexing status" navigates correctly. **reader → indexing
  (palette) → back to workspace → search** round-trip: workspace tree re-renders,
  reader restores (`?d=README.md&h=ai-docs`), **no console/page errors** in any
  transition (this is what the always-mounted-providers + null-context-guard fix
  closed). Screenshots: `apps/web/playwright/phase-7-*.png`.

## Notes / follow-ups

- No deep-link "open in reader" from the document page yet — avoided hand-building
  compact URLs (`p` is the page selector, `d` is the doc path). Add via typed
  `<Link>` later.
- `/indexing` has a manual Refresh button rather than polling (don't hammer
  `scan_fingerprint` on the slow mount).
- Next: the gated dashboards (SSE jobs, citation/chunks) when BE A-5 / B land; and
  incrementally pulling content-page providers down per-route (the scalability
  follow-on this seam enables).
