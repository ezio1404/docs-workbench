# FE Plan — Vite + React 19 + TanStack Router + TanStack Query (no framework pivot)

Status: Accepted / FE in progress. This remains the plan; implementation status lives in `HANDOFF.md` and per-slice closeouts. Synthesis of cgp_1, cgp_2, cgp_6, cgp_7, and `composing-astro-remix-into-tanstack.md`.

## 1. Goals and non-goals

### 1.1 Goals

1. Decompose the 2,729-line `apps/web/src/app/AppShell.tsx` so the root layout is intentionally boring and heavy workspaces/viewers do not live in the initial entry chunk.
2. Adopt **TanStack Router** for URL ownership (replace the 268-line ad hoc compact URL state in `apps/web/src/lib/urlState.ts` and `apps/web/src/features/url-state/useUrlSync.ts`).
3. Adopt **TanStack Query** for server-state caching (documents, annotations, bookmarks, memory, search results, compare results, AI sessions, agent lists).
4. Preserve the existing reader resource cache behavior (priority prefetch, concurrency caps, referrer-scoped holds, ETag conditional revalidation) by wrapping it around Query — not deleting it.
5. Preserve the existing `AIChatProvider` reducer/SSE pattern in `apps/web/src/features/ai/`. Token streams stay reducer-driven.
6. Establish measurement gates (cold-load JS, route chunks, TTI, time-to-first-document-content, time-to-first-compare-result) before any latency claim.
7. Lazy-load `pdfjs-dist`, `docx-preview`, `xlsx`, and the HTML/markdown viewer chunks per workspace route.

### 1.2 Non-goals

- No React Router Framework Mode, no TanStack Start, no Next.js, no Astro/Remix runtime. cgp_3/4/5 paths are explicitly rejected by cgp_6 §"Why this stack" and cgp_7 §"Resolving the user tensions".
- No SSR. The product is local-first per `docs/1-product/prd.md`; SSR adds a runtime boundary without solving a problem the app actually has.
- No replacement of `AIChatProvider` with Query.
- No move of every UI state into the URL. URL owns shareable workspace state only; ephemeral UI state stays in providers (cgp_2 §"Main risks" point 4; cgp_5 §"URL ownership").
- No optimistic annotations/bookmarks until the server enforces a document version / ETag guard (cgp_1 §"Optimistic UI correctness"; cgp_5 §"Mutation safety"). The FE plan still ships the affordance behind a feature flag, but it must remain off by default.

## 2. Current state (verified 2026-05-19)

- `apps/web/package.json` → React 19, Vite 6, `pdfjs-dist@5.7`, `docx-preview@0.3`, `xlsx@0.18`, `markdown-it@14`, no router, no Query.
- `apps/web/src/app/AppShell.tsx` → 2,729 lines. This is the AppShell-decomposition problem cgp_1 §"What is bad or risky" and cgp_2 §"AppShell" both warn about.
- `apps/web/src/lib/urlState.ts` → 268 lines of compact URL serializer.
- `apps/web/src/features/url-state/useUrlSync.ts` → keeps DOM URL in sync with `urlState`.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` → the custom cache cgp_1, cgp_2, and cgp_7 explicitly call out as not-merely-a-cache. Wraps fetch, prefetch priority, in-flight tracking, ETag, referrer holds.
- `apps/web/src/features/ai/{AIChatProvider.tsx,aiChatReducer.ts,aiChatTypes.ts}` → reducer + SSE consumer; stays as-is.
- `apps/web/src/components/` → AskWorkspace, CompareWorkspace, SearchWorkspace, ReaderWorkspace, ViewOnlyReaders, ImageLightbox, plus `compare/`, `reader/`, `ui/`, `view-only/` subfolders. These are the workspace boundaries that route splitting will line up against.
- `apps/web/src/features/{ai,command-palette,compare,marks,persistence,reader,reader-cache,search,theme,url-state,vault,workspace}/` — current feature folders; the plan reuses them rather than collapsing into routes.
- Line cap policy: `tools/check-web-file-lines.cjs` enforces 500 lines per file under `apps/web/src/components/`. The AppShell decomposition has to respect this in the new shell layout.

## 3. Phase ladder

The order matters. cgp_2 §"What I would change in the plan" is the source for steps 0 → 3 → 4. cgp_1 §"What I would change before approving it" is the source for step 0. cgp_7 §"Where this fits the dimension roadmap" is the source for not bundling everything into one PR.

### Phase 0 — Measurement and bundle audit (precondition)

**Deliverables.**

1. `vite-bundle-visualizer` run captured as a baseline artifact (commit the report to `ai_docs/performance/<date>-fe-baseline-bundle.md` per `docs/3-dev/ai-documentation-policy.md` routing of performance baselines).
2. Numbers recorded:
   - Total initial JS bytes (gzip + brotli).
   - Largest 10 chunks by gzip size.
   - First-paint TTI on a cold reload of `/reader` with a representative vault (a vault that exercises PDF, DOCX, XLSX, Markdown, and an Ask session).
   - Time-to-first-document-content for a known-warm reader cache and a known-cold reader cache.
   - Time-to-first-compare-result for a known compare pair.
   - Time-to-first-search-hit for a representative query.
3. A "should be in the initial chunk" list and "should not be in the initial chunk" list, written down before any code moves.

**Acceptance gate.** No router work begins until Phase 0 numbers are committed. cgp_1 §"What I would change before approving it" makes this non-negotiable.

**Status note, 2026-05-20.** Phase 0 numbers are committed for a generated synthetic mixed-format fixture in `ai_docs/performance/2026-05-20-fe-baseline-bundle.md` and summarized in `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md`. This clears the local Phase 4 start gate, but a real-vault rerun is still required before making product-level performance claims.

**Risk.** Skipping this means later steps cannot prove they reduced latency.

### Phase 1 — Lazy-load heavy viewers (independent win, low risk)

The point of doing this first is that it gives the largest measurable latency reduction without touching the router or any server contract. cgp_2 §"What I would change in the plan" identifies this as the lowest-risk first win.

**Concrete moves.**

1. `pdfjs-dist` → `import()` it from inside `apps/web/src/components/view-only/` (the PDF view-only reader) only. Confirm no eager import is left in `apps/web/src/components/ViewOnlyReaders.tsx` or `AppShell.tsx`.
2. `docx-preview` → same treatment from the DOCX viewer.
3. `xlsx` → same treatment from the spreadsheet viewer.
4. `dompurify` → already small, but verify it is not imported into the initial chunk by an unrelated module.
5. Add a thin "viewer-lazy boundary" component per type: `PdfReader.lazy.tsx`, `DocxReader.lazy.tsx`, `XlsxReader.lazy.tsx`. Each is a `React.lazy(() => import('./PdfReader'))` shell with a `<Suspense>` fallback that re-uses the existing loading affordance.
6. Re-export from `components/view-only/index.ts` (or equivalent barrel) so that anything reading `ViewOnlyReaders` does not pull all three libraries up the import chain.
7. Audit `markdown-it` plugin imports: each markdown-it plugin should be imported only where used.

**Acceptance gate.**

- Bundle visualizer shows none of `pdfjs-dist`, `docx-preview`, `xlsx` in the initial chunk.
- The viewer chunks open under a Suspense boundary that does not regress reader open time on the warm-cache path.
- Cold open of `/reader` for a PDF still hits "first page rendered" within the previous baseline (no regression).

**Risk.**

- Cold-open of a PDF gets slightly slower because the library now loads on demand. Mitigation: hover/intent prefetch of the viewer chunk from the document tree (per TanStack Router's preloading docs — applied later in Phase 4).
- If a test mounts a workspace and expects synchronous availability of `pdfjs-dist`, those tests will need an `await screen.findBy…` pattern. Document this in the bundle baseline note.

### Phase 2 — TanStack Query introduction (no router yet)

**Why before the router.** TanStack Query can be added incrementally to one read endpoint at a time. The router is a bigger change because it owns URL semantics. cgp_2 §"What I would change in the plan" reorders the cgp_1 plan for this reason.

**Concrete moves.**

1. Add `@tanstack/react-query` and `@tanstack/react-query-devtools` to `apps/web/package.json`. Wrap the existing app with `<QueryClientProvider client={queryClient}>` inside the current providers tree (do not put it inside AppShell yet — put it next to other providers).
2. Define `apps/web/src/lib/queryKeys.ts` exporting **stable key factories** (cgp_6 §"Query keys"; cgp_1 §"Where the proposal overclaims" §"Query key normalization"):

```ts
// apps/web/src/lib/queryKeys.ts
export const qk = {
  vaults: {
    list: () => ['vaults', 'list'] as const,
    detail: (vaultId: string) => ['vaults', vaultId] as const,
  },
  documents: {
    list: (vaultId: string) => ['documents', vaultId, 'list'] as const,
    detail: (vaultId: string, path: string) => ['documents', vaultId, 'detail', path] as const,
    versions: (vaultId: string, path: string) => ['documents', vaultId, 'versions', path] as const,
    chunks: (vaultId: string, versionId: string) => ['documents', 'chunks', versionId] as const,
  },
  reader: {
    document: (vaultId: string, path: string) => ['reader', vaultId, 'document', path] as const,
    annotations: (vaultId: string, path: string) => ['reader', vaultId, 'annotations', path] as const,
    bookmarks: (vaultId: string, path: string) => ['reader', vaultId, 'bookmarks', path] as const,
    memory: (vaultId: string, path: string) => ['reader', vaultId, 'memory', path] as const,
  },
  compare: {
    selected: (vaultId: string, paths: readonly string[], opts: object) =>
      ['compare', vaultId, [...paths].sort(), opts] as const,
  },
  search: {
    results: (vaultId: string, q: string, filters: object) =>
      ['search', vaultId, q.trim().toLowerCase(), filters] as const,
  },
  ai: {
    sessions: (vaultId: string) => ['ai', vaultId, 'sessions'] as const,
    session: (sessionId: string) => ['ai', 'session', sessionId] as const,
    agents: () => ['ai', 'agents'] as const,
  },
  jobs: {
    detail: (jobId: string) => ['jobs', jobId] as const,
  },
} as const;
```

   - `compare.selected` sorts paths to avoid duplicate cache entries (called out by cgp_1 §"Query key normalization").
   - `search.results` trims/lowercases the query (same source).
3. Migrate the **lowest-risk reads first**, in this order (cgp_2 §"What I would change in the plan"):
   - `GET /api/scan` → `useQuery({ queryKey: qk.documents.list(vaultId), … })`.
   - `GET /api/search` → `useQuery({ queryKey: qk.search.results(…), … })`.
   - `GET /api/agents` → `useQuery({ queryKey: qk.ai.agents(), … })`.
   - `GET /api/ai/sessions` → same.
4. Then migrate annotations, bookmarks, memory reads (still keyed by path, not by `document_version_id` until the BE plan lands document versioning).
5. **Reader resource cache is NOT migrated in this phase.** It is a Phase 5 item because of the custom scheduler behavior. Leave `ReaderResourceCacheProvider` in place and untouched.
6. Tests: rewrite the affected unit tests to use a fresh `QueryClient` per test (`new QueryClient({ defaultOptions: { queries: { retry: false } } })`) and `<QueryClientProvider>` in the test harness.

**Acceptance gate.**

- Duplicate fetch count drops to zero for the migrated endpoints across navigation churn.
- `tools/check-web-file-lines.cjs` still passes for every component in `components/`.
- Time-to-first-search-hit unchanged or improved on warm cache.

**Risk.** Two caches (Query + reader resource cache) hold overlapping data during the transition. Document the exact endpoint ownership in `apps/web/src/lib/queryKeys.ts` header to prevent silent ownership drift.

### Phase 3 — AppShell decomposition (precondition for router)

`AppShell.tsx` is the single largest entry-path file. cgp_1 §"What I would change before approving it" and cgp_2 §"Right now" both say the router cannot deliver an initial-load win unless this file is reduced.

**Concrete moves.**

1. Audit imports of `apps/web/src/app/AppShell.tsx`. List every workspace, drawer, command palette, viewer it pulls in synchronously. (Done — see `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md`; that audit also carves Phase 3 into 11 sub-slices.)
2. Reduce the file to: top chrome, providers (Theme, Vault, AIChat, ReaderResourceCache, QueryClient), the workspace mount point, and global modals/drawers that must be present at the shell level (e.g. command palette container, image lightbox container).
3. Move workspaces (`ReaderWorkspace`, `CompareWorkspace`, `SearchWorkspace`, `AskWorkspace`) out of the AppShell's static imports. They become `React.lazy()`-wrapped components mounted by a switch over `activePage` (mirroring the Phase 1 viewer pattern). When Phase 4 lands, the switch is replaced by `<Outlet />` and the lazy shells become route components — see Amendment B (2026-05-20) below.
4. Extract any inline hooks/handlers > 50 lines into `apps/web/src/features/workspace/` or the matching feature folder.
5. Respect the line caps: the new AppShell.tsx should be under 200 lines, ideally under 150. `tools/check-web-file-lines.cjs` enforces 500 lines under `components/` and 900 lines under `features/` (Amendment A, 2026-05-20).

**Amendments (2026-05-20):**

- **A — `features/` line cap.** The 500-line cap previously only checked `components/`. After Phase 2, `features/ai/AIChatProvider.tsx` already sat at 510 lines and `features/reader-cache/readerResourceCacheStore.ts` at 885 lines. The cap tool now also checks `features/` at 900 lines (calibrated just above the reader-cache store, which Phase 5 rewrites by wrapping rather than splitting). Decision recorded in `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md` §"Plan amendments".
- **B — `<Outlet />` placeholder replaced by lazy-switch.** Phase 4 (TanStack Router) is blocked on the deferred Phase 0 runtime metrics, so Phase 3 cannot use `<Outlet />` literally. Phase 3 instead lazy-wraps the four workspaces (parallel to Phase 1 viewer lazy shells) and AppShell renders `{activePage === "reader" ? <ReaderWorkspaceLazy /> : ...}`. When Phase 4 lands, the switch is replaced by `<Outlet />` mechanically. Decision recorded in the same audit.

**Acceptance gate.**

- `AppShell.tsx` ≤ 200 lines.
- Bundle visualizer shows AppShell's chunk no longer contains the four workspaces transitively (each workspace is its own lazy chunk).
- Manual smoke: open `/reader`, switch to compare, search, ask; switching does not regress. Phase 0/1 synthetic runtime metrics are now captured; repeat on a real representative vault before external performance claims.

**Risk.** Provider order changes can break context consumers. Keep provider order identical to today's tree; document the order in a comment block at the top of the new AppShell. Hook-extraction order can change effect-firing order even when the dependency arrays stay the same; each sub-slice's closeout calls out any effect-order delta vs the original.

### Phase 4 — TanStack Router introduction

**Status note, 2026-05-21.** Phase 4.1 router foundation is complete in
`ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`: pinned
TanStack Router packages, code-based routes for `/reader`, `/search`,
`/compare`, and `/ask`, root compact-URL redirects, `<Outlet />` in the
workspace body, and an 8-case Chrome CDP URL compatibility check. Phase 4.2
route-level compact URL ownership is complete in
`ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md`.
`urlState.ts` remains load-bearing for initial compact URL reads and path
helpers, but there is no standalone `useAppShellUrlSync.ts` file in the current
tree; route-local `useSearch()` / `useNavigate()` ownership hooks superseded the
AppShell-level URL writer.

**Concrete moves.**

1. Add `@tanstack/react-router` and `@tanstack/router-devtools` to `apps/web/package.json`. Pin to a known-good version.
2. Create `apps/web/src/routes/` with one file per route segment. Use file-based routing if the team accepts the generator, otherwise code-based — either works. The synthesis suggests **code-based** routes because the route count is small and code-based routes integrate cleanly with the existing `features/` folder. cgp_1 §"What is good" notes TanStack Router's typed nav, nested/layout routes, path/search validation, and search-param middleware all map to the existing `urlState.ts` shape.
3. Initial route map (from `composing-astro-remix-into-tanstack.md` and cgp_6 §"Frontend route map"):

```text
/                          → redirect to /reader
/reader                    → ReaderWorkspace
  search params:
    p (active path)
    d (drawer state)
    r (right panel)
    h (heading anchor)
    an (annotation id)
    bm (bookmark id)
    n (current note pointer)
    s (selection state)
    bs (block selection)
    ctx (reader context flags)
/search                    → SearchWorkspace
  search params:
    q (query)
    f (filters)
    m (mode)
/compare                   → CompareWorkspace
  search params:
    files (sorted array of paths)
    mode
    limit
    syncScroll
/ask                       → AskWorkspace
  search params:
    doc
    ctx
    session
/documents/$documentId     → document metadata / versions / chunks debug view (Phase 7)
/indexing                  → extraction job dashboard (Phase 7; pairs with BE Phase A-5)
```

4. Define **search-param validators** for every route. Use `zod` only when the schema complexity justifies the entry-path cost; Phase 4.1 uses a manual compact-key validator to keep the router foundation lean. Each `validateSearch` returns the typed object the route component consumes. Migrate `urlState.ts` keys one route at a time; do not delete `urlState.ts` until every route has a validator.
5. URL compatibility: write a regression test that opens each known compact URL shape (per cgp_1 §"What I would change before approving it" — `p`, `d`, `r`, `h`, `an`, `bm`, `q`, `f`, `m`, `n`, `s`, `bs`, `ctx`) and asserts that the rendered workspace matches the expected one. Use Playwright (already present in the discussion roadmap) or a Vitest+jsdom integration test if Playwright is not yet wired.
6. Convert workspace components into lazy route components: each route file does `component: lazyRouteComponent(() => import('./ReaderWorkspace'))` (use the TanStack Router-supplied helper).
7. Replace `useUrlSync` with route-level `useSearch()` + `useNavigate()` calls inside the workspace components. `useUrlSync` can stay around as a thin compatibility shim during the transition; remove it only after every consumer is migrated.

**Status note, 2026-06-26.** Compatibility soak **closed** — Phase 4 complete.
Router compatibility held across the soak window (8-case CDP compact-URL check
from 4.1, no regressions). `urlState.ts` did **not** become deletable: it stayed
load-bearing for initial compact-URL reads and path helpers (10+ importers), so
the "schedule deletion after soak" item is dropped, not actioned. Decision in
DECISIONS.md 2026-06-26.

**Acceptance gate.**

- Every known compact URL still opens the same workspace as before.
- ~~`urlState.ts` is deletable, schedule deletion after one release of soak~~ — moot; it stayed load-bearing, keep it.
- Bundle visualizer shows separate chunks for reader, search, compare, ask.
- No initial chunk contains compare/search/ask code on a cold open of `/reader`.

**Risk.** Search-param middleware can silently drop keys that previously round-tripped. The URL regression test is the safety net.

### Phase 5 — Reader resource cache wrap, not replace

The existing reader resource cache is a scheduler + ETag store + referrer holder. cgp_1 §"What is bad or risky" point 2 and cgp_2 §"Main risks" point 1 both explicitly forbid wholesale deletion.

**Concrete moves.**

1. Refactor `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` so the **bottom layer** is a TanStack Query call (`queryClient.fetchQuery(qk.reader.document(vaultId, path))`).
2. The **top layer** keeps:
   - priority prefetch queue,
   - concurrency cap,
   - referrer-scoped holds,
   - ETag conditional revalidation (this becomes a `meta.etag` on the query and a `fetchFn` that issues `If-None-Match`),
   - abort/in-flight tracking,
   - cross-resource invalidation helpers.
3. Public surface (`ReaderResourceCacheProvider` + the hook the readers use) does not change in this phase. The wrapper is internal.
4. Tests: keep the existing cache tests; they assert the priority queue / referrer hold / ETag behavior. Add new tests for the Query interop (e.g. invalidating `qk.reader.document(...)` triggers a refetch through the wrapper).

**Acceptance gate.**

- Hit-rate metric (added in Phase 0) unchanged or improved.
- No duplicate requests for the same `(vaultId, path)` across reader tab churn.
- ETag round-trip preserved (server still receives `If-None-Match`; client honors `304`).
- When scanResult/documentsByPath/assetsByPath changes, the markdown render cache is either invalidated or its key includes a stable token derived from the ScanFingerprint. Stale data-doc-path spans or missing-link artifacts must not be observable after a vault rescan.

**Risk.** Two caches owning the same key. Mitigation: the wrapper is the **only** writer to `qk.reader.document(...)`; route loaders that need the document fetch through the wrapper, not directly.

### Phase 6 — Prefetch and deferred data (opt-in by surface)

cgp_1 §"What is bad or risky" point 4 and cgp_2 §"What it improves" both warn that hover-prefetching a large PDF or spreadsheet can be wasteful.

**Status note, 2026-05-21.** First slice complete in
`ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`: a shared
`routePreload.ts` helper now gates route preload targets, reader document body
prefetch is allow-listed to text-capable documents, workspace tabs and Reader
handoff buttons route-preload on hover/focus, and a live CDP check confirms
view-only PDF hover does not call `/api/read` while Markdown hover still
prefetches the body. Deferred route data and hit-rate telemetry remain open.

**Status note, 2026-05-21.** Second slice complete in
`ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`:
annotations/bookmarks remain in the deferred `MarksProvider` lane, selected-file
memory remains drawer-open only, sidecar hydration start metrics are emitted,
and a live CDP check confirms Markdown content renders while `/api/annotations`
and `/api/bookmarks` are paused. Router-loader migration remains open until the
route layer can access vault/provider context without duplicating reader cache
ownership.

**Concrete moves.**

1. Enable **intent preload** (TanStack Router's `preload: 'intent'`) on `<Link>` to `/search?q=…`, `/reader?p=…` for Markdown/text paths, and `/ask?doc=…`. These are cheap to prefetch.
2. Do **not** enable hover prefetch for PDF/DOCX/XLSX reader links. Add an explicit allow-list in the route preload helper.
3. Use **deferred data loading** for reader routes: critical content (path tree, current document text) blocks render; annotations, bookmarks, memory, lineage data load behind `<Await>` so the route renders without waiting on the long tail.
4. Add a `routePreload.ts` helper that the link components consult to decide whether to preload the chunk only or chunk + data.

**Acceptance gate.**

- Hover-prefetch hit rate (added in Phase 0) > 50% on intentful navigations.
- No measurable bandwidth regression on cold loads.
- View-only document hover never triggers a body fetch.

### Phase 7 — Operational routes and dashboards

**Status note, 2026-06-19 — foundation-aligned first slice shipped.** The two
routes now exist as the *foundation* versions backed by BE/DB Phase 1 read models
(not the extraction/citation versions below, which stay gated on BE A-5 / B):

- `/indexing` — read-only Search-4 status page (`GET /api/indexing`):
  durable/indexed/stale/last-built/fingerprint. No SSE job dashboard yet (needs
  BE A-5).
- `/documents/$documentId` — document metadata view (`GET /api/documents/{id}`):
  title/path/renderer/size/version-token/headings. No versions/chunks/citation
  debug yet (needs BE B + DB chunk tables).

**Architecture (owner-directed — separation of concerns, scalability, perf):**
both render as **standalone pages without the AppShell chrome**, code-split into
their own chunks (`IndexingRoute-*.js`, `DocumentRoute-*.js`). The workspace
provider stack stays **always mounted** (`WorkspaceLayout` under `RootLayout`); a
`WorkspaceChrome` component *below* the providers branches by pathname — standalone
paths render a bare `<Outlet/>`, everything else renders `AppShell`. So ops pages
skip the heavy part (the tree + reader render) but the cheap context providers stay
up. Why always-mounted, not branched at the provider level: branching providers by
pathname tears them down for one frame while the leaving workspace route still
renders, crashing its `useMarks`/`useReader`/`useWorkspaceRouteContext` calls — the
workspace route components now also guard on a null route-context for that window.
No change to the `WorkspacePage` union or its chrome sites. Reachable via a
command-palette entry ("Open Indexing status"). Verified in-browser at 1280×900
(`apps/web/playwright/phase-7-*.png`), incl. reader↔indexing round-trips with no
console errors. **Follow-on:** a layout route would let the providers themselves be
scoped per-route (the full separation), but it folds the layout id into TanStack's
typed route ids — deferred as its own slice.

The full dashboards remain as written, gated on the BE feature lanes:

1. `/indexing` — extraction job dashboard. Subscribes to `GET /api/jobs/{id}/events` via SSE (BE Phase A-5). Renders queued/running/done/failed with retry affordance. Uses the same reducer envelope as `AIChatProvider` (BE Phase F-23) so we do not invent a second event shape.
2. `/documents/$documentId` — metadata + versions + chunks debug view. Backed by BE Phase B citation API and DB Phase 1/2.
3. `/ask` becomes the Studio entry surface (BE Phase C generators each get a button on this route).

### Phase 8 — Optimistic UI only after server version guard

**Do not enable in earlier phases.**

1. Wait until BE adds `document_version_id` (or ETag/fingerprint) to mutation payloads (BE Phase B + DB Phase 2).
2. Enable optimistic UI per surface, behind a per-surface feature flag:
   - annotations,
   - bookmarks,
   - memory promotions,
   - rename/move (BE Phase E-20).
3. Each optimistic mutation reads the current `document_version_id` from the Query cache and sends it as part of the mutation; on conflict, roll back and surface a toast.

## 4. State ownership rule

The split is enforced by code review. cgp_5 §"URL ownership" is the canonical statement; this is the FE adaptation.

| Concern | Owner | Example |
|---|---|---|
| URL-addressable workspace state | TanStack Router search params | `/reader?p=foo.md&h=section-2` |
| Server-derived data | TanStack Query | annotations, bookmarks, search results, memory, sessions |
| Long-lived reader cache | ReaderResourceCacheProvider (wraps Query) | priority prefetch, referrer holds, ETag |
| AI token stream state | `AIChatProvider` reducer | active run, pending stdout/stderr, thinking clock |
| Ephemeral UI state | Local component state or context | drawer open, scroll, hover, transient selection |
| Cross-cutting flags | Theme/Vault providers | theme, vault selection, command-palette open |

## 5. File-level seam map

These are the concrete files the plan touches. Each is grounded in `git ls-files`.

- `apps/web/package.json` — add `@tanstack/react-router`, `@tanstack/react-query`, `@tanstack/react-query-devtools`, and `@tanstack/router-devtools`; do not add `zod` unless a later route-search slice justifies the bundle cost.
- `apps/web/src/main.tsx` — instantiate `QueryClient`, `Router`.
- `apps/web/src/App.tsx` — `<RouterProvider>` + `<QueryClientProvider>`.
- `apps/web/src/app/AppShell.tsx` — reduce to ≤ 200 lines; becomes the route-level layout host (`/`).
- `apps/web/src/routes/` — new directory; one file per route plus `__root.tsx`.
- `apps/web/src/lib/queryKeys.ts` — new file.
- `apps/web/src/lib/urlState.ts` — kept during Phase 4; flagged for deletion one release after Phase 4 ships.
- `apps/web/src/features/url-state/useUrlSync.ts` — compatibility shim during Phase 4; deleted after.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` — refactored in Phase 5 to wrap Query.
- `apps/web/src/features/ai/*` — unchanged.
- `apps/web/src/components/{ReaderWorkspace,CompareWorkspace,SearchWorkspace,AskWorkspace}.tsx` — become route components in Phase 4; lazy-imported.
- `apps/web/src/components/view-only/` — viewer wrappers gain `*.lazy.tsx` shells in Phase 1.
- `tools/check-web-file-lines.cjs` — extend to cover `apps/web/src/routes/` once the directory exists.

## 6. Risks (rolled up from cgp_1, cgp_2, cgp_7)

| Risk | Source | Mitigation |
|---|---|---|
| AppShell remains heavy after the router lands → no latency win | cgp_1 §"What is bad or risky" #1; cgp_2 §"Right now" | Phase 3 is a hard precondition for Phase 4. |
| Reader cache regression (priority/ETag/referrer holds break) | cgp_1 §"Cache behavior regression"; cgp_2 §"Main risks" #1 | Phase 5 wraps, does not replace. Keep existing tests; add Query-interop tests. |
| Optimistic UI corruption on content drift | cgp_1 §"Optimistic UI correctness"; cgp_5 §"Mutation safety" | Phase 8; gated on BE+DB version guard. |
| Prefetch waste on heavy viewers | cgp_1 §"Prefetch waste"; cgp_2 §"What it improves" | Phase 6 allow-list. |
| URL compatibility regression | cgp_1 §"What I would change before approving it" | Phase 4 regression test on every compact key. |
| Query key drift / duplicate cache entries | cgp_1 §"Query key normalization" | Phase 2 key factory; sort/normalize at construction. |
| Two caches during Phase 2 → Phase 5 window | cgp_2 §"Main risks" #2 | Document endpoint ownership in `queryKeys.ts` header; clear hand-off in Phase 5. |
| Markdown render cache key missing registry context | Adversarial review | Render cache key must include scan fingerprint token to avoid stale link resolution after file renames/additions. |
| Dev expectation that "TanStack = faster" is unmet | cgp_1, cgp_2 verdicts | Phase 0 numbers committed before any router work; comms framing is "architecture cleanup with measured wins", not "latency project". |

## 7. Acceptance gates per phase

Each phase exits only when the listed gate passes. Defer any phase that cannot meet its gate; do not bundle.

| Phase | Exit gate |
|---|---|
| 0 | Baseline numbers committed in `ai_docs/closeouts/`. |
| 1 | Bundle visualizer free of heavy viewers in initial chunk; cold-reader PDF open under previous baseline. |
| 2 | Migrated endpoints show zero duplicate fetches; tests pass with per-test QueryClient. |
| 3 | AppShell ≤ 200 lines; workspaces no longer in initial chunk. |
| 4 | URL parity test passes for every compact key; route chunks separate. |
| 5 | Reader cache hit-rate unchanged or improved; ETag round-trip preserved. |
| 6 | Hover-prefetch hit rate > 50% on intentful nav; no view-only body fetch on hover. |
| 7 | `/indexing` shows live extraction state from BE; `/documents/$id` shows versions + chunks. |
| 8 | Optimistic per surface, conflict path rolls back and toasts. |

## 8. Dependencies on other plans

- DB Phase 1 (durable SQLite FTS5 `MATCH`) → unlocks measurable search latency win on FE Phase 6.
- BE Phase A (extraction lane) → unlocks `/reader` for view-only formats and Phase 4's `/ask` over PDFs.
- BE Phase B-6 (citation API) → unlocks `/documents/$id` and Studio surfaces in `/ask`.
- BE Phase A-5 (extraction job SSE) → unlocks `/indexing`.
- BE + DB document versioning → unlocks Phase 8 optimistic UI.

## 9. What we do NOT do (carry-over)

- Do not introduce a Node server.
- Do not migrate AI streaming into Query.
- Do not enable optimistic mutations before version guard.
- Do not prefetch heavy viewer bodies on hover.
- Do not put every UI state into the URL.
- Do not delete `urlState.ts` or `useUrlSync.ts` until one full release after Phase 4 ships.
