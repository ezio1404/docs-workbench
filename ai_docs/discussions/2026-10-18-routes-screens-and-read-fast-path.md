# Routes & Screens vs ZenNotes / Orca, and a Read-First Fast Path for File Switching

Date: 2026-10-18
Status: Research / proposal (no code changed)
Builds on: `2026-10-17-product-test-latency-and-category-comparison.md`
(measured baselines plus independent verification)

## 1. Short answer

**No, docs-workbench does not follow the ZenNotes/Orca model.** Both of those
apps are **store-driven**: the "screen" and the "open file" are fields in a
Zustand store, and the URL never changes. docs-workbench is **URL-driven**: a
TanStack Router route plus about 25 query keys own the screen and the open
file, and every file switch is a router navigation.

This would be a fair trade if the URL bought something, but today it buys
little:

- Every URL write uses `replace: true`, so **Back never returns to the
  previous file**.
- There is no in-app jump history (ZenNotes has `Ctrl-o` / `Ctrl-i`).

So each switch pays router overhead without delivering browser history.

**Yes, reading can be much faster.** A docs reader doesn't need an editor,
a router transition, or the server on a click. ZenNotes already shows the
target is achievable in this exact stack (React 19 + CM6 + Vite): 9–22 ms
cached, against our 37–64 ms in prod and ~800 ms in the dev build. §4 has the
plan.

## 2. How each app models "pages / screens"

| | docs-workbench | ZenNotes | Orca |
|---|---|---|---|
| Router | TanStack Router 1.170, 8 routes | **none**; the URL stays `/` (only `?exportNote=` for a print window) | **none** (no router dependency) |
| Where "which screen" lives | URL path: `/reader`, `/search`, `/compare`, `/ask`, `/board`, `/indexing`, `/documents/$id` | Store: everything is a **tab** in a pane layout. Screens are virtual tabs: `zen://tasks`, `zen://tags`, `zen://help`, archive, trash, `zen://asset/…`, `zen://diagram/…` (`lib/workspace-tabs.ts`) | Store: e.g. `RightSidebarRoute = { rightSidebarTab, rightSidebarExplorerView }`, an **in-store** "route" normalised on load (`store/right-sidebar-route.ts`) |
| Where "which file" lives | URL query `?d=<path>&h=<heading>&an=&bm=&panel=&q=&sh=…` (about 25 keys, `searchValidators.ts`) | Store: `paneLayout` leaf `activeTab` plus a `noteContents` map | Store |
| Switching screens | Router navigation. Reader/Search/Compare/Ask share **one `<Outlet>`** (`AppShellWorkspaceMain.tsx:73`), so the reader **unmounts** when you leave it | Activate a tab; nothing unmounts | Change a store field |
| Board / Indexing / Documents | "Standalone" routes **replace the whole AppShell** (`AppProviders.tsx:34,106`). Returning to Reader re-mounts the tree, providers and reader from cold. Board → Reader needs a sessionStorage hand-off (`takePendingOpen`) | Would be tabs | Panels |
| Deep links | Web URL (bookmarkable, but `vault_id` is not in it) | OS protocol `zennotes://open?path=` and `open-window`, used by the Raycast/CLI integration | Desktop app; CLI (`orca worktree create …`) |
| Back / forward | Every write is `replace: true` (`use*UrlOwnership.ts`), so **no history**. No in-app jump list | In-app jump history `Ctrl-o` / `Ctrl-i` | n/a |
| Session restore | URL plus `workspaceStorage` | Per-vault store persistence (tabs, splits, views, bounds) | Store persistence plus a `workspace-layout-cache` |
| Guarding against re-render cascades | Case studies after the fact | Selector subscriptions | **Tests in the store**: `react-commit-cascade-write-probe`, `store-identity-churn-probe`, `always-mounted-selector-scan-cost`, `store-listener-census` |

### What our URL model costs today (evidence)

1. **Two sources of truth.** `ReaderProvider.activePath` (state) and `?d=`
   (URL) must agree. `useReaderUrlOwnership` writes the URL from state, and
   `readerRouteLoader` (deps `[path]`) reads it back. That loop needed write
   guards (`useRouteUrlWriteGuard`) and produced past bugs: the 2026-05-21
   "route loader URL churn" bug and the "URL-ownership jump gap" memory.
2. **Router work on every click.** TanStack `navigate` / `commitLocation` runs
   twice per click (once inside the `flushSync` path, then again; verifier A's
   trace), and the route loader runs on every path change.
3. **Heading in the URL.** `h=` is rewritten as you scroll across sections, so
   the URL navigates while you read.
4. **Unmount on screen change.** Reader → Search → Reader rebuilds the reader;
   Reader → Board → Reader rebuilds the entire shell.
5. **No payoff in history.** With `replace: true` everywhere, Back leaves the
   app instead of going to the previous file.

### What the URL model does well (keep it)

docs-workbench is also a **web** app, and shareable, bookmarkable deep links
are a real advantage over ZenNotes and Orca. The fix is not to delete URLs.
It is to **demote** them: the store owns state and the URL **mirrors** it,
written after paint.

## 3. Where the time goes in a "read-only" switch today

Even in **Preview** (pure reading), opening a file still:

1. runs a synchronous `flushSync` re-render of the 898-line shell controller
   (`useAppShellController.ts:256`);
2. **re-renders all 268 tree rows and their icons** (verified in prod; ZenNotes
   re-renders 2);
3. performs a router navigation, runs the route loader, and rewrites the URL;
4. on a first open, swaps the body for `ReaderSwitchPendingSurface`, which
   **unmounts** it (`ReaderPage.tsx:133,290`) and causes a layout shift
   (CLS 0.14–0.42);
5. fetches `/api/read`, **then** `/api/files/content` (a waterfall), because
   `openEditorTab(path)` runs unconditionally (`EditableDocumentBody.tsx:67-72`);
6. **builds a CodeMirror `EditorView` that is hidden by CSS**. `EditorPane` is
   mounted whenever a session exists, and Preview only adds `className="hidden"`
   (`EditableDocumentBody.tsx:206-226`). Reading pays for an editor it never
   shows;
7. fetches annotations, bookmarks and backlinks, plus neighbour prefetches with
   **their** sidecars, partly inside the task that paints the content.

What is **already fast** and should be kept: markdown rendering is client-side
with an LRU HTML cache keyed by content (`lib/markdown/index.ts`,
`renderCache`), and hover/neighbour prefetch already pre-renders. The cost is
not markdown; it is everything around it.

```mermaid
flowchart LR
  subgraph Today["Today — every click"]
    A[click] --> B[flushSync shell render]
    B --> C[268 tree rows re-render]
    C --> D[router navigate + loader]
    D --> E[pending surface unmounts body]
    E --> F["GET /api/read"]
    F --> G["GET /api/files/content"]
    G --> H[new hidden EditorView]
    H --> I[render preview]
    I --> J[sidecars + neighbour sidecars]
  end
```

```mermaid
flowchart LR
  subgraph Fast["Read-first fast path — every click"]
    A2[click] --> B2["store.setActive(path)<br/>2 rows re-render"]
    B2 --> C2{"raw text in<br/>content store?"}
    C2 -- yes --> D2[cached HTML / Activity tab swap]
    C2 -- no --> E2["one GET (or batch)"] --> D2
    D2 --> F2[paint]
    F2 -.idle.-> G2["URL replaceState + sidecars"]
  end
```

## 4. Proposal: the Read-First Fast Path

Goal: **click → content in ≤1 frame (~16 ms) when cached, ≤30 ms uncached
on ext4**, in the production build. That is ZenNotes' measured range, so it
is achievable in this stack.

Ordered by value per effort. Each step can ship and be measured on its own.

| # | Change | What it removes | Size | Expected effect (estimate; verify with the §3.1 harness) |
|---|---|---|---|---|
| 0 | **Use the prod build daily** (desktop shell loads `dist/`) | React dev overhead, `console.createTask` | launcher only | ~800 → ~50 ms. Already measured. |
| 1 | **Reading doesn't touch the editor.** In Preview, skip `openEditorTab` and don't mount `EditorPane`; create the session lazily on the first Editor/Split toggle. Pair it with a **"Reading" default mode** setting (Settings already has `defaultMode`; it is the owner's call to flip it) | The `files/content` fetch, the `EditorView` build, and the waterfall, on every read | small (~2 files) | Biggest per-file win in reading mode. Removes 1 request and the CM construction per open. |
| 2 | **Selection is O(1).** Move `activePath` (and the intent highlight) to a tiny external store (`useSyncExternalStore`, or Zustand, which both ZenNotes and Orca use). Tree rows subscribe to `isActive(path)`. Delete the `flushSync` | 266 of 268 row re-renders, the sync flush, and part of the 8–16 commits | medium (`DocumentTree`, `useAppShellController`, `ReaderProvider`) | Click handler ~14 ms → ~1 ms (ZenNotes' value) |
| 3 | **URL mirrors state, never drives it.** The file switch updates the store; the URL is written by `history.replaceState` (or `navigate` with `replace`) in an idle callback after paint. Remove `loaderDeps: path` and seed sidecars inside the store action instead. Write `h=` debounced (~300 ms after scrolling stops). Optionally make doc switches **push** history so Back works, or add an in-app jump list | Router transition and loader on every click; the double `commitLocation`; URL churn while scrolling | medium | Removes the router from the click path; fixes the Back button |
| 4 | **No unmount while switching.** Keep the previous doc visible (slightly dimmed, with a thin progress bar) until the next one is ready, instead of `ReaderSwitchPendingSurface` | Body unmount, layout shift | small | CLS → ~0, and no blank flash |
| 5 | **Keep-alive tabs with React 19.2 `<Activity>`.** React 19.2.6 is installed. Wrap each open tab's rendered reader in `<Activity mode={active ? "visible" : "hidden"}>` and cap it at about 6 kept-alive tabs. Add `content-visibility: auto` on long docs | Re-render and re-layout of a tab you have already opened; scroll restoration logic | small to medium | Tab switch ≈ 1 frame, with scroll position preserved for free |
| 6 | **Content store for reading.** A client map `{path → {raw, mtime_ns (string), html}}`. Prefetch raw text for **visible tree rows** (ZenNotes' `useSidebarVisibleNotePrefetch` pattern) via one new **batch endpoint** (`POST /api/files/batch`, N paths in one round trip). Persist to IndexedDB keyed by `vault + path + mtime_ns`, so the app starts warm | Network on click; the first-open cost after restart | medium (FE + 1 BE endpoint) | Uncached → cached for anything visible. The whole real vault (53 docs) or this repo's `ai_docs` (3.3 MB) fits in memory comfortably |
| 7 | **Sidecars after paint, never for neighbours, and batched.** One `GET /api/doc-meta?path=` returning annotations, bookmarks and backlinks together, fired in `requestIdleCallback` after the content paints | 2–3 requests per click and neighbour fan-out on the 9p mount | small (FE) + small (BE) | Removes ~25–70 ms of contention per click on `/mnt/c` |
| 8 | **Push file watching.** `watchfiles` server-side, pushed over SSE; on change, invalidate the content store entry. (Orca uses `@parcel/watcher`; ZenNotes uses a WebSocket watcher) | 15 s polling (off by default) | medium | Freshness without polling, which also makes aggressive caching (step 6) safe |
| 9 | **Screens as panels/tabs, not shell swaps.** Render Board/Indexing inside the AppShell (or as virtual tabs like `zen://board`). Keep Search/Compare/Ask mounted via `<Activity>` instead of a single `<Outlet>` | AppShell cold re-mount; the sessionStorage hand-off for Board → Reader | larger | Instant screen switches; simpler navigation code |
| 10 | **Guard it like Orca.** A commit-cascade probe in dev (count commits per click, fail above 3) plus a `perf:switch` Playwright budget | Silent regressions | small | Keeps the gains |

### Minimum viable "fast reading" bundle

Steps **0 + 1 + 2 + 4** need no new backend endpoint and no URL redesign. They
remove the editor build, the second fetch, the whole-tree re-render, the sync
flush and the unmount flash. This is the shortest path to a reader that
*feels* like ZenNotes.

Add steps **5 + 6** to get one-frame tab switches and network-free clicks.

### Route cleanup (optional, after the fast path)

| Today | Suggested | Why |
|---|---|---|
| `/reader?d=ai_docs/x.md&h=slug&an=…&bm=…&panel=…&sh=…` | `/read/<path>#<heading>` (heading in the **hash**, which the router ignores) plus a few named params | Readable and shareable; scrolling no longer touches the router |
| `p=` page param redundant with the pathname; index `/` redirects | Drop `p=`; `/` → last screen from the store | Less parsing and validation code (`searchValidators.ts`, `urlState.ts`, `routeSearchBuilders.ts` ≈ 520 lines) |
| `vault_id` not in the URL | Optional short vault slug: `/v/<slug>/read/<path>` | Links survive a vault switch |
| `replace: true` everywhere | Push on file switch, replace on scroll/panel | Back/forward works like a docs site |
| `/board`, `/indexing` outside the shell | Inside the shell (or as tabs) | No cold re-mount |

## 5. Risks and decisions for the owner

- **Default mode.** Step 1 delivers the most when reading is the default.
  "Editor" is the default today by owner decision; a "Reading" (Preview)
  default is your call.
- **Correctness.** Step 6 must carry `mtime_ns` as a **string**
  (`parseJsonPreservingMtime`) or saves will spuriously 409 (known issue). Step
  8 makes the cache safe.
- **Security.** Any backend path-check speed-up must keep symlink containment
  (see the 2026-10-17 report §8 step 5). The batch endpoint must validate
  every path through the same `safe_path`.
- **Scope.** Steps 2, 3 and 9 overlap the existing `fe-route-page-separation`
  direction. Do them incrementally behind the perf harness, not as a rewrite.

## Sources

- docs-workbench: `apps/web/src/routes/router.tsx`, `routes/readerRouteLoader.ts`,
  `routes/searchValidators.ts`, `features/url-state/*`, `app/AppProviders.tsx:34,106`,
  `components/AppShellWorkspaceMain.tsx:73`, `features/editor/EditableDocumentBody.tsx:67-72,206-226`,
  `lib/markdown/index.ts` (renderCache); React/React-DOM 19.2.6 installed.
- ZenNotes (`/home/ejanton/personal/repos/zennotes`): `apps/web/src/main.tsx`
  (no router), `packages/app-core/src/lib/workspace-tabs.ts`, `lib/asset-tabs.ts`,
  `lib/diagram-tabs.ts`, `store.ts` (`noteContents`, `prefetchNotes`), `Sidebar.tsx`
  (visible-row prefetch), `docs/how-to/use-raycast.md` (`zennotes://open`).
- Orca: [package.json](https://raw.githubusercontent.com/stablyai/orca/main/package.json)
  (no router; zustand, @tanstack/react-virtual, @parcel/watcher),
  [store directory](https://github.com/stablyai/orca/tree/main/src/renderer/src/store),
  [right-sidebar-route.ts](https://raw.githubusercontent.com/stablyai/orca/main/src/renderer/src/store/right-sidebar-route.ts),
  [react-commit-cascade-write-probe.ts](https://raw.githubusercontent.com/stablyai/orca/main/src/renderer/src/store/react-commit-cascade-write-probe.ts).

## Telemetry

- Main agent: Claude Opus 5.5 (1M context). No subagents in this follow-up.
- Session totals are recorded in the 2026-10-17 report's telemetry section
  (same session). The CLI `/cost` figure is authoritative.
