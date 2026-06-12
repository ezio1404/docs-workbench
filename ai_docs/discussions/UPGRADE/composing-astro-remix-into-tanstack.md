# Composing The Best Of Astro And Remix Into A TanStack Stack

Date: 2026-05-18 (Asia/Manila)
Status: Discussion

## Purpose

This discussion records a conversation about how to take the most useful
flagship features from Astro (islands, view transitions, content collections)
and Remix / React Router Framework Mode (nested routes, parallel loaders,
actions, deferred streaming, optimistic UI, hover prefetch) and graft them
onto a Vite + React + TanStack-based stack inside the current `docs-workbench`
codebase.

It is a follow-up to
`ai_docs/discussions/react-framework-pivot-hydration-rendering.md`, which
concluded that a full framework pivot should be deferred. This document does
not overturn that conclusion. It explores what a TanStack-based recomposition
inside Vite would look like, what it can realistically deliver from each
flagship feature set, and what compromises remain.

No decision is taken in this document. It is durable guidance for the next
time the team revisits routing, data, hydration, or rendering architecture.

## What We Discussed

The conversation moved through five steps. Each step is recorded so future
readers do not have to reconstruct the path.

1. **Initial reaction to the pivot doc.** The earlier discussion already
   recommended staying on Vite + React, adding React Router, and measuring
   before any framework migration. The doc was praised for its Astro-fit
   analysis and Remix / React Router v7 framing, and critiqued for missing
   measurements, under-developing the Node-boundary cost argument,
   under-selling TanStack Router, and not quantifying the Phase 4 gate.
2. **Pros and cons of proceeding with Astro, Remix, TanStack Start, Next.js,
   and Docusaurus / Nextra.** Each framework was scored against the specifics
   of this app: FastAPI authority, deep provider tree, compact URL state,
   local-first execution. Astro and Next.js were judged poor fits for the
   primary runtime; React Router Framework Mode was judged the closest fit
   if a pivot is ever taken; TanStack Router was judged best for the URL-state
   requirement.
3. **What we lose if we use the flagship features instead of a generic
   migration.** Astro islands and Remix loaders/actions/`defer`/`useFetcher`
   were walked through with explicit "what it does here / what it breaks
   here" tables.
4. **The TanStack alternative.** TanStack Query plus a lazy-route-aware
   router was proposed as a way to get most of the developer-experience wins
   of Remix without running a Node server next to FastAPI.
5. **Caveats and compromises.** The honest tradeoffs of that proposal were
   enumerated: AI chat streaming does not fit query semantics, optimistic
   marks under content drift, dual-cache transition risk, URL vs localStorage
   precedence, shell weight that routing cannot reduce, search-param typing,
   provider tree that does not disappear, and the realistic 1.5x-2x estimate
   inflation.

The user then asked for this synthesis: take the best of Astro and Remix and
put it into TanStack, in detail, grounded in code.

## Grounding: What The Current App Actually Is

These facts are verified against the working tree at the time of writing.
They are the basis for every claim later in the document.

### Frontend Stack

- `apps/web/package.json` defines Vite 6, React 19, TypeScript 5.7, Tailwind
  3.4, `@vitejs/plugin-react` 5, `pdfjs-dist` 5, `docx-preview` 0.3,
  `markdown-it` 14, `xlsx` 0.18, `dompurify` 3, `lucide-react`, and the
  shadcn-style utility stack (`class-variance-authority`, `clsx`,
  `tailwind-merge`).
- There is no router dependency. There is no data layer dependency. No
  `react-router`, no `@tanstack/react-router`, no `@tanstack/react-query`,
  no `swr`, no `react-query`. State is owned by React providers.
- Lint is `tsc --noEmit` plus `node tools/check-web-file-lines.cjs`. The
  latter enforces a 500-line cap on files inside
  `apps/web/src/components/`.

### Provider Tree

`apps/web/src/App.tsx` composes the app through nine nested providers, in
this order from outer to inner:

1. `ThemeProvider`
2. `CommandPaletteProvider`
3. `VaultProvider`
4. `WorkspaceProvider` (seeded with `initialAiContextMode` and
   `initialPage` from `readCompactUrlState()`)
5. `ReaderProvider` (seeded with `initialRightPanelTab`)
6. `CompareProvider` (seeded with `initialCompareLimit`,
   `initialCompareMode`, `initialSyncScroll`)
7. `SearchProvider` (seeded with `initialQuery`)
8. `ReaderResourceCacheProvider`
9. `MarksProvider` (depends on `activeDocument` from `useReader()` and
   `vaultId` from `useVault()`, so it must mount inside both)

`AppShell` then renders inside `MarksProvider`. The provider tree is
not invented; it is the structural truth the doc must respect.

`AIChatProvider` is not in `App.tsx`. It lives in
`apps/web/src/components/AIChatProvider.tsx` and is mounted inside
`AppShell` as `<AIChatProvider workspace={...}>` close to the surfaces that
need it. This matters because conversations about "the provider tree" must
distinguish app-wide providers from the chat provider scoped to a workspace.

### App Shell

`apps/web/src/app/AppShell.tsx` is 2,384 lines. It composes:

- Top-bar controls (vault picker, scan, theme toggle, command palette open).
- Reader tabs, reader page, outline, annotations, bookmarks, and library
  panels (`ReaderWorkspace` exports re-exported through
  `components/reader/`).
- Compare workspace (`ComparePage`, `ComparePanel`,
  `components/compare/`).
- Search workspace (`SearchWorkspace`).
- Ask workspace (`AskWorkspace`).
- AI chat drawer and trigger (`AIChatDrawerHost`, `AIChatTrigger`,
  `AIChatProvider`).
- Image lightbox, lineage notice, first-run state, subject context bar.
- View-only readers in `components/view-only/` (`PdfViewer`, `DocxViewer`,
  `SpreadsheetViewer`, `HtmlViewer`, `UnsupportedViewOnlyViewer`).

`AppShell` is the entry chunk for everything except `App.tsx` and the
providers above it. A router would change how this composition happens but
not what is in it.

### URL State

`apps/web/src/lib/urlState.ts` (215 lines) defines:

- `CompactUrlState`: `page`, `doc`, `panel`, `heading`, `annotation`,
  `bookmark`, `query`, `compareFiles`, `compareMode`, `compareLimit`,
  `syncScroll`, `baseSource`, `aiContextMode`.
- A short-key encoding (`p`, `d`, `r`, `h`, `an`, `bm`, `q`, `f`, `m`, `n`,
  `s`, `bs`, `ctx`) plus long-key aliases.
- A 1,800-character total URL budget enforced by `fitBrowserUrl`, which
  drops fields in a documented order if the URL exceeds the budget.
- Per-field validators (`parsePage`, `parsePanel`, `parseCompareMode`,
  `parseAiContextMode`, `parseSyncScroll`, `parseCompareLimit`).

This is non-trivial encoded URL state. Any router that wants to own it must
either preserve `compactBrowserUrl` as a custom serializer or replace it
with a typed search-param schema.

`apps/web/src/features/url-state/useUrlSync.ts` writes the URL via
`window.history.replaceState` after a `readyRef` becomes true. There is no
router push or pop integration.

### Reader Resource Cache

`apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` is a
28-line wrapper. The behavior lives in
`apps/web/src/features/reader-cache/readerResourceCacheStore.ts`, which is
884 lines and declares:

- Four resource kinds: `document`, `annotations`, `bookmarks`, `memory`.
- Per-kind LRU caps: 30 documents, 100 marks entries, 30 memory entries.
- A document prefetch queue with concurrency cap
  `MAX_CONCURRENT_DOCUMENT_PREFETCHES = 2` and a backlog cap
  `MAX_DOCUMENT_PREFETCH_QUEUE = 40`.
- Three prefetch priorities: `"intent" | "visible" | "background"`.
- In-flight tracking with `AbortController` and a per-resource referrer
  set, exposed as `replaceReferrerScope`, `clearReferrerScope`,
  `releaseInFlight`.
- Conditional-fetch revalidation: the cache calls
  `readDocumentConditional`, `getAnnotationsConditional`,
  `getBookmarksConditional`, `getAiMemoryConditional` from
  `apps/web/src/lib/api.ts`. These are ETag-aware endpoints returning
  `{ status: "fresh" | "not_modified", etag }`.
- Pause/resume of prefetch (`setDocumentPrefetchPaused`).
- Cross-cutting writes: `setDocument`, `setMarks`, `setMemory`,
  `invalidatePaths`, plus refresh and revalidate functions.

This is not a thin cache that TanStack Query subsumes wholesale. It is a
prefetch scheduler plus a conditional ETag cache plus a referrer-counted
in-flight tracker. Roughly 70-80% of its responsibility is covered by
TanStack Query primitives. The remaining 20-30% (priority queue,
referrer scopes, ETag-driven revalidation) is custom and would need to
move into a thin wrapper if the cache is migrated.

### AI Chat

`apps/web/src/components/AIChatProvider.tsx` (460 lines) is built around a
`useReducer` (`aiChatReducer` from
`apps/web/src/features/ai/aiChatReducer.ts`) and a streaming API call
`runAiAgentStream` defined in `apps/web/src/lib/api.ts`. The stream
delivers four event types into the provider via callback: `pack`,
`stdout`, `stderr`, `error`, `result`. Tokens are appended into reducer
state through `run_log_appended` and finalized through `run_result`.

The chat provider also reads memory through the reader resource cache
(`useReaderResourceCache().getMemory / loadMemory / refreshMemory`), tracks
in-flight memory requests through a referrer named `"ai-memory-request"`,
and reserves drawer-scoped cache holds through
`replaceReferrerScope("ai-memory-drawer", ...)`.

This is the part of the app that least resembles a typed
request/response. Any plan that claims to "delete the providers" or
"move data into queries" must say what happens to streamed-token state.

### FastAPI Boundary

`docs/2-architecture/system-design.md` confirms the boundary:

```
[React + Vite frontend]  ->  HTTP /api/*  ->  [FastAPI backend]  ->  filesystem
```

The exported functions in `apps/web/src/lib/api.ts` include `scan`,
`readDocument`, `readDocumentConditional`, `searchDocs`, `getAnnotations`,
`getAnnotationsConditional`, `createAnnotation`, `updateAnnotation`,
`deleteAnnotation`, `getBookmarks`, `getBookmarksConditional`,
`createBookmark`, `updateBookmark`, `deleteBookmark`, `compareSiblings`,
`compareSelected`, `getAiAgents`, `packAiContext`, `runAiAgent`,
`runAiAgentStream`, `listAiSessions`, `createAiSession`, `getAiSession`,
`getAiMemory`, `getAiMemoryConditional`, plus folder open/pick and vault
fingerprint helpers.

The conditional endpoints already implement HTTP-level ETag revalidation,
which means the project has already committed to the boundary contract a
data layer should respect: the server is the authority, the client caches
with `If-None-Match`.

## Flagship Features We Want To Steal

This is the explicit list. For each item we record the source framework,
the user-facing benefit, and the architectural assumption that makes the
feature work in its native home.

### From Astro

| Feature | Benefit | Native assumption |
|---|---|---|
| Islands hydration | Ship zero JS for non-interactive markup, hydrate interactive components on demand | The page is mostly static HTML produced at build time or at server render time |
| `client:load`, `client:idle`, `client:visible`, `client:media`, `client:only` directives | Per-island control of when hydration runs | Islands are isolated; cross-island state uses a store, not React context |
| View Transitions API integration | Cross-route morph animations without a router rewrite | The Astro router owns the navigation lifecycle |
| Persistent islands (`transition:persist`) | Keep a component instance alive across page transitions | Multi-page application, not a single SPA |
| Content collections | Type-safe MDX/markdown with frontmatter schemas | Content lives in the repo, not behind an API |
| `<ClientRouter />` view-transition mode | SPA-like in-place navigation while keeping SSR | Astro server pipeline |

### From Remix / React Router Framework Mode

| Feature | Benefit | Native assumption |
|---|---|---|
| Nested routes with layout outlets | Real route ownership for hierarchical UI | Route definitions own data and code |
| Parallel `loader` functions | Eliminate fetch waterfalls across nested routes | Loaders run on the framework server |
| Server `action` functions | Mutations via standard `<Form>` submissions; auto-revalidation | Actions run on the framework server |
| `defer` + `<Await>` streaming | Render shell now, stream slow data later | Server can hold a connection open |
| `useFetcher` | Optimistic UI and background mutations without navigating | Framework owns request lifecycle |
| Route-level code splitting | Smaller initial chunks; per-route chunks loaded on navigation | Bundler integrates with router |
| Hover prefetch (`<Link prefetch="intent">`) | Warm code and data before navigation | Router owns link primitives |
| Progressive enhancement via `<Form>` | App works without JavaScript | Server handles non-JS submissions |

### What We Are Explicitly Not Stealing

- Astro multi-page model. This app is a single connected workspace.
- Astro's MDX-as-pages pipeline. Documents are read from a vault by
  FastAPI; they are not authored as routes.
- Remix server actions in the sense of "server-rendered HTML response."
  FastAPI is the server.
- Remix progressive enhancement. The app is local-first; there is no
  no-JS user path.
- Remix `loader`s as a server-side data composition layer. We will use
  the *shape* of loaders without running them on a Node server.

## Mapping Each Flagship Into A TanStack Stack

The proposed stack is:

```
Vite 6  +  React 19  +  TanStack Router  +  TanStack Query  +  FastAPI (unchanged)
```

TanStack Router was preferred over React Router because the existing
`CompactUrlState` schema (13 fields with validators and a 1,800-character
budget) is closer to TanStack Router's typed search-params model than to
React Router's `URLSearchParams`-only API. TanStack Router can be adopted
without TanStack Start; Start is the SSR runtime, and we are explicitly
not running a second server.

The mappings below say, feature by feature, what we can reproduce and what
we cannot.

### Islands -> Lazy Routes And Lazy Components

| Astro feature | TanStack equivalent | Coverage |
|---|---|---|
| `client:load` island | Route component imported via `lazy: () => import(...)` in TanStack Router | High |
| `client:idle` island | `React.lazy()` component plus a `requestIdleCallback`-gated mount | Medium |
| `client:visible` island | `React.lazy()` plus `IntersectionObserver` | Medium |
| `client:only` island | `React.lazy()` with no SSR; we already do not SSR | High |
| Persistent island across pages | Mount above the router outlet, keyed off route params | High |
| Zero-JS for non-interactive markup | Not achievable. Vite ships a single SPA bundle plus its lazy chunks | None |
| View Transitions API morphing | Native browser API, framework-agnostic; wire it into TanStack Router's `onBeforeNavigate` / route transitions | Medium |

**Honest assessment.** TanStack Router's route-level code splitting
delivers the *practical* benefit Astro islands deliver for this app:
chunks that load on demand. It does not deliver Astro's flagship
"ship-zero-JS-for-static-markup" benefit, because the shell is not
static. For a workbench whose first paint is always behind an AppShell
with nine providers, the Astro flagship is unreachable. We accept that
loss and aim for the achievable: smaller per-surface chunks, deferred
hydration of expensive viewers, intent/visible-keyed prefetch.

### Remix Loaders -> TanStack Router Loaders With TanStack Query

| Remix feature | TanStack equivalent | Coverage |
|---|---|---|
| Nested routes | TanStack Router nested routes | Full |
| Parallel `loader` | TanStack Router route `loader` calling `queryClient.ensureQueryData` in parallel via `Promise.all` | Full for the request-graph; loaders run in the browser, not on a server |
| Auto-revalidation after `action` | `queryClient.invalidateQueries({ queryKey })` after a `useMutation` | Full, but invalidation is explicit |
| `defer` + `<Await>` | `Promise` returned from loader + React 19 `<Suspense>` boundaries + `use(promise)` | Partial. We can stream UI between fast and slow queries; we cannot do server-streamed responses |
| `useFetcher` optimistic UI | `useMutation` with `onMutate` / `onError` / `onSettled` snapshot+restore | Full for the pattern; rollback logic is manual |
| `<Form>` submitting to action | `<form onSubmit>` calling a `useMutation().mutate` | Full for the user experience; loses progressive enhancement, which we do not need |
| Hover prefetch | `<Link preload="intent">` in TanStack Router or `queryClient.prefetchQuery` on `onPointerEnter` | Full |
| Route-level code splitting | `lazy: () => import(...)` per route | Full |

**Honest assessment.** The loader/action flow translates cleanly because
TanStack Router was designed to host TanStack Query loaders. The gap is
streaming: Remix's `defer` is a server feature. We can emulate the *user
experience* of "shell first, slow data later" by returning unresolved
promises from a route loader and resolving them with `<Suspense>`, but
the network round-trip still starts from the browser. For a
local-first app whose server is on the same machine, this gap is small.

### Content Collections -> Not Adopted

Astro's content collections are designed for documents authored *as*
routes. This app reads documents from a vault through FastAPI on demand.
The architectural premise is different. We will not adopt content
collections; we will not type document frontmatter at the frontend
collection level. Frontmatter typing belongs in
`apps/api/docs_workbench_api/file_parsers/` if it is ever needed.

If the project ever exports a published static docs site as a parallel
surface, content collections become relevant for *that* surface, not for
the workbench.

### View Transitions -> Adopt Selectively

The View Transitions API is browser-native and does not require a
framework. TanStack Router can wrap navigations in
`document.startViewTransition`. This is independent of the rest of the
stack and can be added or removed without architectural impact.

## The Proposed Composed Architecture

The intent is to leave the FastAPI boundary untouched, leave the React
component tree mostly intact, and replace two subsystems:

1. The bespoke `ReaderResourceCacheProvider` becomes a thin wrapper around
   TanStack Query. The wrapper preserves the prefetch priority queue and
   the referrer-counted in-flight tracking, because TanStack Query does
   not natively express either.
2. `AppShell`'s page switch (currently driven by `WorkspacePage` state in
   `WorkspaceProvider`) becomes TanStack Router routes mounted under a
   layout route that owns the existing shell chrome.

Concretely:

```
<ThemeProvider>
  <CommandPaletteProvider>
    <VaultProvider>
      <QueryClientProvider>            (new)
        <RouterProvider router={...}>  (new)
          <AppShellLayout>             (existing AppShell chrome, slimmed)
            <Outlet />                 (new)
          </AppShellLayout>
        </RouterProvider>
      </QueryClientProvider>
    </VaultProvider>
  </CommandPaletteProvider>
</ThemeProvider>
```

`WorkspaceProvider`, `ReaderProvider`, `CompareProvider`, `SearchProvider`,
and `MarksProvider` stay. They own client-only UI state (panel selection,
compare mode, scroll sync, selected sources). They do not own server data
after the migration; that lives in the query cache.

`AIChatProvider` stays. Streaming state is owned by its `useReducer`.
The chat provider continues to integrate with the reader resource cache
through the same referrer-scoped interface; only the cache implementation
underneath changes.

Routes map to the existing `WorkspacePage` union (`reader | compare |
search | ask`) plus the reader's deep-linkable parameters:

```
/                            -> redirect to /reader
/reader                      -> layout
  /reader/$doc?              -> ReaderWorkspace
    panel, heading, annotation, bookmark in typed searchParams
/compare                     -> CompareWorkspace
  files[], mode, limit, syncScroll, baseSource in typed searchParams
/search                      -> SearchWorkspace
  q in typed searchParams
/ask                         -> AskWorkspace
  doc, ctx in typed searchParams
```

The encoding produced by `compactBrowserUrl` is preserved by mapping each
field through TanStack Router's `parseSearch` / `stringifySearch`
overrides, so existing short-key URLs continue to load. The 1,800-char
budget logic in `fitBrowserUrl` becomes a custom `stringifySearch`
implementation.

Query keys follow a per-resource factory:

```
reader.document(vaultId, path)
reader.annotations(vaultId, path)
reader.bookmarks(vaultId, path)
reader.memory(vaultId, path)
vault.scan(path, preferAiDocs)
search.results(vaultId, query)
compare.siblings(vaultId, path, options)
compare.selected(vaultId, paths, options)
ai.agents()
ai.sessions(vaultId)
ai.session(vaultId, sessionId)
```

The reader-cache wrapper retains:

- `prefetchDocument(vaultId, path, { priority })` -> calls
  `queryClient.prefetchQuery` while enforcing the concurrency cap of 2
  and the backlog cap of 40, with priority ordering by the existing
  scheme.
- `replaceReferrerScope(scope, entries)` -> manages an external map of
  "scope -> set of cache keys held" so cache keys can be evicted only
  when no scope holds them. TanStack Query's `gcTime` / `staleTime` is
  not enough on its own; the wrapper provides explicit pinning.
- `invalidatePaths(vaultId, paths)` -> calls
  `queryClient.invalidateQueries` for the right key prefixes.
- Conditional revalidation continues to call the existing
  `*Conditional` API functions from `apps/web/src/lib/api.ts`. The
  `queryFn` shape becomes "fetch with `If-None-Match` from the cached
  ETag; return fresh value or treat `not_modified` as a no-op while
  refreshing the ETag." This is a `queryFn` choice, not a framework
  feature, and it preserves the existing server contract.

## Migration Sequencing

The plan is intentionally a series of independently shippable steps. Each
step is reversible if the next reveals a problem.

1. **Add `@tanstack/react-query` and wire `QueryClientProvider`.**
   No queries migrated yet. Devtools added in dev only. Confirms the
   query client is reachable from existing components.
   *Estimated:* 0.5 day.
2. **Migrate `scan` to a query.** Cold-start scan is read-only and
   relatively low risk. Confirms the `queryFn` error normalization
   pattern works against the existing API client.
   *Estimated:* 0.5 day.
3. **Migrate document, annotations, bookmarks, memory reads.** Keep
   `ReaderResourceCacheProvider` as a wrapper that delegates to
   `queryClient.ensureQueryData` and `queryClient.prefetchQuery` while
   preserving the priority queue and referrer scopes. Conditional
   endpoints stay as the underlying `queryFn`s.
   *Estimated:* 2 days.
4. **Migrate mark/bookmark/annotation writes to `useMutation`.** Add
   optimistic UI only for the most-used path (create annotation, create
   bookmark, toggle bookmark color). Add an explicit content-version
   guard before applying optimism (see Caveats).
   *Estimated:* 1 day.
5. **Add `@tanstack/react-router` with a layout route hosting the
   existing `AppShell` chrome.** Keep current `WorkspacePage` enum,
   define routes one-to-one with it. No code splitting yet. Wire
   `parseSearch` / `stringifySearch` to `compactBrowserUrl` /
   `readCompactUrlState`.
   *Estimated:* 1 day.
6. **Convert each workspace route to `lazy: () => import(...)`.**
   `ComparePage`, `ComparePanel`, `SearchWorkspace`, `AskWorkspace`, and
   the view-only viewers (`PdfViewer`, `DocxViewer`,
   `SpreadsheetViewer`, `HtmlViewer`) each become per-route chunks.
   *Estimated:* 0.5 day.
7. **Add `<Link preload="intent">` and route loader prefetch.** Wire
   hover prefetch to call `queryClient.prefetchQuery` for the resources
   the destination route will use.
   *Estimated:* 0.5 day.
8. **Wrap navigation in `document.startViewTransition` where supported.**
   Optional polish step.
   *Estimated:* 0.5 day.

Happy-path total: **6.5 days.** Realistic total accounting for the
caveats below: **9-13 days.**

These steps land independently in real PRs. Step 3 should land in the
same PR series, ideally the same week, as step 4 to avoid prolonged
dual-cache windows (see Caveats).

## Caveats And Compromises

The following are honest tradeoffs. None of them are deal-breakers; all of
them are work the happy path does not show.

### Architectural Caveats

- **AI chat streaming does not fit query semantics.** `runAiAgentStream`
  emits `pack`, `stdout`, `stderr`, `error`, `result` events into a
  `useReducer`. TanStack Query is request/response. The chat reducer
  stays. The "delete providers" framing is wrong for chat; this
  provider remains.
- **The reader resource cache is not just a cache.** It is also a
  prefetch scheduler with priority and concurrency caps, plus a
  referrer-counted pin system. TanStack Query covers the cache layer.
  The scheduler and pin system must be re-implemented as a thin wrapper.
  Roughly 200-300 lines of the current 884 in
  `readerResourceCacheStore.ts` survive the migration.
- **Conditional ETag revalidation is a `queryFn` concern.** TanStack
  Query revalidates by `staleTime` and refetch triggers, not by ETag. We
  keep the existing `*Conditional` endpoints and wire them into
  `queryFn`s. This is a contract decision: the FastAPI side already
  ships ETags; we will not throw that away.
- **Persistent islands across pages have no direct analog.** TanStack
  Router can keep components above the outlet alive across route
  changes, but state restoration on back/forward navigation depends on
  query cache survival and on the providers above the router. This must
  be tested per surface.

### State Ownership Caveats

- **URL vs `localStorage` precedence must be written down.** Today the
  app reads `CompactUrlState` once at boot (`App.tsx` line 16). After
  routes own URL state, there are two sources: the URL and any
  workspace storage written by `useWorkspacePersistence`. Rule: URL
  wins; `localStorage` hydrates only when URL is absent. Encode this in
  a single boot reconciler, not scattered through providers.
- **Providers do not disappear.** Theme, vault, workspace, reader,
  compare, search, marks, and AI chat stay. Routing replaces page
  switching, not state ownership. Contributors will assume otherwise.
  This must be called out in `docs/3-dev/coding-standards.md` if and
  when the migration starts.
- **Cross-route shared state remains in providers.** For example,
  "currently active document" is shared between `/reader` and `/ask`.
  That stays in `WorkspaceProvider` or moves to query cache by document
  key, not into a route param.

### Data And Mutation Caveats

- **Optimistic marks under content drift.** A mark anchored at offsets
  in a document can become invalid if the document changes between the
  optimistic apply and the server confirm. Today's synchronous flow
  makes this bug impossible. Mitigation: include the document ETag (or
  the existing vault fingerprint from `getVaultFingerprint`) in the
  mutation request and reject server-side if the document changed.
  Without that guard, optimistic UI is *unsafe* to enable.
- **Dual-cache transition window.** Between step 3 starting and step 3
  finishing, both `ReaderResourceCacheProvider`'s store and TanStack
  Query may hold the same data. Treat step 3 as a single PR series and
  land it within one cycle; do not leave the wrapper half-converted.
- **Cache invalidation surface area.** The current
  `invalidatePaths(vaultId, paths)` invalidates documents, annotations,
  bookmarks, and memory together. The TanStack equivalent must call
  `invalidateQueries` for each key prefix. Forgetting one will produce
  "I edited but the panel still shows the old data" bugs. A single
  helper that mirrors the current API prevents drift.

### Bundle And Performance Caveats

- **The shell is the elephant.** Lazy routes only help non-default
  surfaces. The entry chunk still contains AppShell, the provider tree,
  React, the design system, `markdown-it`, `lucide-react`, and the
  shell's own logic. If the entry chunk is larger than the user is
  willing to wait for, route splitting cannot fix it. A separate
  bundle-audit pass is needed.
- **Big viewer libraries stay big.** `pdfjs-dist`, `docx-preview`, and
  `xlsx` are large. Lazy-loading defers the cost; it does not reduce
  it. A user who opens a PDF immediately pays the full cost at that
  moment.
- **Shared dependencies across lazy routes may not deduplicate.** Vite
  usually extracts a shared chunk when two route chunks both import
  `docx-preview`, but not always. If duplication shows up in the
  bundle analyzer, `rollupOptions.output.manualChunks` is the lever.

### Tooling And Process Caveats

- **TypeScript inference drifts under refactor.** Query keys as tuples
  must match `queryFn` return shapes; renames are not caught
  automatically. The `reader.document(vaultId, path)` factory pattern
  is a discipline, not a guarantee.
- **Devtools overlay congestion.** TanStack Router devtools, TanStack
  Query devtools, React DevTools. Useful but visually crowded; do not
  ship them in production.
- **Storybook (if added later) needs query and router wrappers.** Not a
  blocker today; called out so a future Storybook PR does not stall.
- **Tests against the existing cache.** Any test or workflow that
  mocks `ReaderResourceCacheProvider` needs to be rewritten against
  the new wrapper, ideally using a real `QueryClient` configured for
  tests.

### Schedule Caveats

- **The 6.5-day estimate is generous about uninterrupted work.**
  Realistic factor: 1.5x-2x, so 9-13 days. The largest source of
  inflation is step 3 (the cache rewrite), because the wrapper must
  preserve behavior that TanStack Query does not natively express.
- **Partial migrations live forever.** If step 3 ships but step 4 does
  not, the team loses motivation to finish. Plan to commit through step
  6 in a single milestone or do not start.
- **Other branches will conflict.** AppShell is 2,384 lines and is
  actively edited. Step 5 (introducing routing) will cause rebases for
  any branch touching `AppShell.tsx` or the workspace providers.

### Honest Reset On Earlier Phrasing

An earlier version of this conversation claimed "70% of Remix benefit at
10% of the cost." That was a vibe estimate. The grounded version:

- The 70% benefit assumes nested routes, parallel loaders, optimistic
  mutations, route splitting, and hover prefetch are the benefits that
  matter for this app. They are. SSR, server actions, and progressive
  enhancement are not.
- The 10% cost assumes no surprises in the four caveats marked
  *Architectural*. With the AI chat exception and the prefetch
  scheduler retention, the real cost is closer to 25-35% of a full
  React Router Framework Mode migration. That is still a substantial
  saving, and it preserves the FastAPI boundary; it is not a free
  lunch.

## Open Questions That Need A Decision Before Starting

This document does not decide any of these. They are recorded so a future
session can answer them deliberately.

1. Do we want hover prefetch on `<Link>` from day one, or only after
   measurement justifies it? Each prefetch is bandwidth that may not be
   used.
2. Do we ship optimistic UI for marks, or do we keep synchronous
   confirmation until the content-drift guard is implemented and
   tested?
3. Do we keep `compactBrowserUrl`'s 1,800-character truncation behavior
   in the typed search-param world, or do we accept longer URLs in
   modern browsers and drop the truncation logic?
4. Does the AI chat reducer stay where it is, or move into a small
   Zustand store to reduce coupling with React rendering? (Out of
   scope of the routing migration, but adjacent.)
5. Do we publish a parallel static surface for `ai_docs/` using Astro
   content collections, and if so, how does linking between the
   workbench and the published site work?
6. What measurement gates the start of this work? The
   parent discussion (`react-framework-pivot-hydration-rendering.md`)
   asked for measurement before any framework move and this document
   inherits that gate. Concrete candidates: cold-load JS bytes,
   time-to-interactive for the shell, time-to-content for the first
   reader open, time-to-content for first compare.

## What This Discussion Does Not Decide

- No framework pivot is accepted.
- No router is adopted.
- No data layer is adopted.
- No code is moved or rewritten.
- The current Vite + React + provider-tree architecture remains the
  baseline.

This document is durable guidance for the next time the team revisits the
question. If the team accepts the proposed direction, the next artifact
should be:

- A lightweight decision in `DECISIONS.md` recording that TanStack Router
  plus TanStack Query is the chosen recomposition path, and that React
  Router Framework Mode, Astro, and Next.js are explicitly not adopted.
- An ADR in `docs/2-architecture/adr/` for the change to the data layer,
  because replacing `ReaderResourceCacheProvider` is an architectural
  decision with lasting consequences under the project's CPO/CTO rule.
- A plan in `ai_docs/refactors/` for the actual migration steps.

## Source Links

Repository evidence:

- `apps/web/package.json`
- `apps/web/src/App.tsx`
- `apps/web/src/app/AppShell.tsx`
- `apps/web/src/components/AIChatProvider.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/components/CompareWorkspace.tsx`
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts`
- `apps/web/src/features/ai/aiChatReducer.ts`
- `apps/web/src/features/ai/aiChatTypes.ts`
- `apps/web/src/features/url-state/useUrlSync.ts`
- `apps/web/src/lib/urlState.ts`
- `apps/web/src/lib/api.ts`
- `docs/2-architecture/system-design.md`
- `docs/1-product/ai-docs-reader-docusaurus-prd.md`
- `tools/check-web-file-lines.cjs`
- `ai_docs/discussions/react-framework-pivot-hydration-rendering.md`

External references:

- Astro islands: <https://docs.astro.build/en/concepts/islands/>
- Astro client directives: <https://docs.astro.build/en/reference/directives-reference/#client-directives>
- Astro view transitions: <https://docs.astro.build/en/guides/view-transitions/>
- Astro content collections: <https://docs.astro.build/en/guides/content-collections/>
- React Router v7 modes: <https://reactrouter.com/start/modes>
- React Router v7 / Remix direction: <https://remix.run/blog/react-router-v7>
- TanStack Router overview: <https://tanstack.dev/router/latest/docs/framework/react/overview>
- TanStack Router search params: <https://tanstack.dev/router/latest/docs/framework/react/guide/search-params>
- TanStack Router code splitting: <https://tanstack.dev/router/latest/docs/framework/react/guide/code-splitting>
- TanStack Query overview: <https://tanstack.dev/query/latest/docs/framework/react/overview>
- TanStack Query optimistic updates: <https://tanstack.dev/query/latest/docs/framework/react/guides/optimistic-updates>
- View Transitions API: <https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API>
