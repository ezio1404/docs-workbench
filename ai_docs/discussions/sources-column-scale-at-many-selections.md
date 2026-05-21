# Sources Column — Behavior And Scale At Many Selections

Date: 2026-05-18 (Asia/Manila)
Status: Discussion — describes current behavior, no change implied

## Purpose

Document how the left-hand "Sources" column in the AppShell is currently
implemented, and what happens to it as the number of selected sources grows
into the hundreds or thousands. This is a snapshot of present-day behavior so
future scale, virtualization, or URL-persistence work has a grounded starting
point.

Grounded in `apps/web/src/app/AppShell.tsx` as of 2026-05-18. No persistence in
`apps/web/src/lib/urlState.ts` or `apps/web/src/lib/workbench.ts` was found for
the selection state described below.

## Terminology

In this UI, a "source" is a top-level folder discovered by the scanner and
returned in `scanResult.sources`. Sub-folders inside the tree are not
independently selectable — they only expand or collapse. "Selecting N folders"
therefore means toggling N top-level sources into `selectedSourceFilters`.

## Current Implementation

### State

`apps/web/src/app/AppShell.tsx`:

- Line 252: `sourceColumnMode: "tree" | "sources"` — local `useState`, toggles
  between the collapsible tree view and the flat source-selector view.
- Line 253: `selectedSourceFilters: string[]` — local `useState`, holds the
  selected source identifiers.
- Line 483: `selectedSourceSet = new Set(selectedSourceFilters)` — memoized
  for O(1) membership checks.
- Lines 484–487: `visibleSources` — `sources` filtered by
  `selectedSourceSet`, or all sources when nothing is selected.
- Lines 495–500: effect that prunes stale entries from `selectedSourceFilters`
  when `sources` changes after a rescan.

Neither `sourceColumnMode` nor `selectedSourceFilters` is persisted to URL
state, query params, or local storage.

### Layout

Lines 2140–2149: the column lives in the left `<aside>` of a 3-column CSS
grid — `lg:grid-cols-[300px_minmax(0,1fr)_360px]`, or
`lg:grid-cols-[300px_minmax(0,1fr)]` on the Ask page. Fixed `300px` width.
Hidden when `readerLayoutFocused` is true.

### Header

Lines 2150–2196:

- Title "Sources" plus a counter that shows either "N selected" or
  "N sources" via `compactCount(selectedSourceFilters.length)` /
  `compactCount(sources.length)`.
- A pill-style segmented control with two buttons (Tree / Sources) that flips
  `sourceColumnMode`.
- A context-sensitive action button: "Collapse" (tree mode →
  `collapseAllFolders`) or "Clear" (sources mode →
  `setSelectedSourceFilters([])`).

### Body

Lines 2204–2243+:

- Iterates `sourceColumnMode === "sources" ? sources : visibleSources`.
- **Sources mode**: each source renders as a flat `<button>` that toggles
  inclusion in `selectedSourceFilters`. Shows a folder icon, the label, a
  "Selected" pill if active, and a doc count.
- **Tree mode**: each source renders as a collapsible `<section>` with a
  chevron header, then a nested file tree pulled from
  `treesBySource[source]`.

### Derived data

Lines 482–523:

- `sources` from `scanResult.sources`.
- `treesBySource` built once via `buildTree` for every source — line 490–493.
- `documentsBySource` and `compareDocumentsBySource` grouped maps.
- `compareSources` — sources usable for compare (excludes `.` and empties).
- Line 728–730: `treeFolderKeys = visibleSources.flatMap(...)` — feeds the
  "Collapse all" action.

## Behavior At ~1000 Selected Folders

### What stays cheap

- `selectedSourceFilters` is an array of strings — 1000 entries is trivial.
- `selectedSourceSet` rebuilds on change, O(N) build, O(1) lookups.
- `visibleSources` is a single O(N) filter.
- The selection-count badge is just a number rendered via `compactCount`.
- The prune-on-rescan effect is one filter pass.

### What does not scale

1. **No virtualization.** The map at line 2205 renders every selected source
   into the DOM in one pass. Tree mode is worse — each `<section>` also
   mounts its child file tree. `closedTreeKeys` hides the children of a
   closed source, but the section root, chevron, icon, and label still mount
   per source.
2. **`treesBySource` is built eagerly for every source.** Lines 490–493
   build trees for the full `sources` list regardless of selection, so the
   cost is paid up front on every `scanResult` change.
3. **`treeFolderKeys` flattens all visible sources plus all their folder
   keys.** Line 728–730. Recomputed whenever `visibleSources` or
   `treesBySource` changes, and grows with both source count and average
   tree depth.
4. **No URL persistence.** `selectedSourceFilters` and `sourceColumnMode`
   live only in `useState` — a reload silently drops the selection. Sharing
   a link with a curated multi-source filter is not currently possible.
5. **No upper bound or chunking.** There is no cap, no warning, and no
   batching when selection grows. Clicking keeps pushing into the array.

### Practical impact

The JS state work is sub-millisecond at 1000. The bottleneck is React
rendering and DOM mount cost: a single `setSelectedSourceFilters` triggers a
re-derivation of `visibleSources` and `treeFolderKeys`, and React re-renders
the entire list. The first paint after a large selection change, and every
subsequent toggle, will jank. In practice the column feels fine up to low
hundreds of selected sources and degrades past that, with the failure mode
being UI sluggishness rather than data loss — except on reload, where the
selection is lost entirely.

## Improvement Directions (Not Yet Planned)

The load-bearing stack, in priority order:

1. **Virtualization** — biggest single render win, works against today's
   API, no backend churn. Apply `react-virtual` or equivalent in both
   Tree and Sources modes so DOM cost is bounded by the visible viewport
   rather than the selection size. Targets bottleneck #1
   (DOM mount of 1000 `<section>`s).
2. **URL-persist `selectedSourceFilters`** (and `sourceColumnMode`) —
   fixes silent reload data loss. Small, independent, lives in
   `apps/web/src/lib/urlState.ts`. Targets bottleneck #4
   (no URL persistence).
3. **API split + TanStack Query** — eliminates eager `treesBySource`
   build; this is where caching becomes meaningful. Split the monolithic
   `POST /api/scan` into `GET /api/scan/sources` and
   `GET /api/scan/sources/{source}/tree`, then drive each tree as a
   per-source TanStack Query keyed by source. Targets bottlenecks #2
   (eager tree build) and #3 (`treeFolderKeys` flatten). Neither half
   delivers on its own — see [Patterns Considered](#patterns-considered).
4. **Debounce** — only if/when selection drives a server call. Trailing
   ~300–500ms with optional max-wait ~1500ms; cancel in-flight requests
   on newer selections. Not needed today since `selectedSourceFilters` is
   a pure client filter; prerequisite is server-side filtering or
   selection persistence.

Secondary affordance, not part of the load-bearing stack:

- **"Too many selected" UX** — soft cap, "select all" toggle, or a
  search/filter input above the source list once the list reliably
  exceeds a few hundred entries. Quality-of-life only; does not move
  scale.

Each of these should be scoped and accepted as a separate plan before
implementation; this discussion only documents the present-day shape.

## Patterns Considered

This section captures alternatives evaluated during the discussion. None are
adopted; each is recorded so future planning can skip the dead ends and
recognize where the leverage actually lives.

### TanStack Query (client-side cache layer)

Verified: not currently used in `apps/web` (no `@tanstack/*` dependency, no
import in `apps/web/src`).

What it would solve:

- Server-state caching, deduplication, stale-while-revalidate, background
  refetch, invalidation on rescan.
- Clean cache key per source if the data fetch is split — see API split
  below.
- Replaces ad-hoc `useEffect` + `useState` fetch glue.

What it would not solve at 1000 selected sources:

- DOM mount cost at `AppShell.tsx:2205` — TanStack Query does not virtualize
  React lists.
- Eager `treesBySource` build at lines 490–493 — that is a client-side
  derivation off the fetched `scanResult.documents`. Caching the fetch does
  not change the derivation cost; only changing the data shape does.
- URL persistence of `selectedSourceFilters` — that is `urlState.ts` work.

Net: useful infrastructure win, not a scale fix on its own. Doing it without
splitting the API is mostly a refactor with little user-visible benefit at
scale.

### FastAPI per-source endpoint split

Today: `POST /api/scan` (apps/api/docs_workbench_api/main.py:232) returns a
single monolithic `ScanResult { sources, documents }`
(apps/api/docs_workbench_api/models.py:87–91). This shape forces the client
to materialize trees for every source up front.

Proposed split (illustrative, not yet planned):

- `GET /api/scan/sources` — cheap list of source names plus counts.
- `GET /api/scan/sources/{source}/tree` — tree for one source, fetched on
  expand or prefetch.
- Optionally `GET /api/scan/sources/{source}/documents?cursor=...` for very
  large individual sources.

Why this matters: the monolithic contract is what makes the client hold and
derive over all documents. Splitting it lets the client never materialize
trees for unselected sources, which directly eliminates the eager
`treesBySource` build and shrinks `treeFolderKeys` to fetched trees only.

TanStack Query becomes load-bearing under this contract: each source's tree
is its own query, cached by source key, fetched on expand, evicted on
rescan. Neither half delivers on its own; together they are the real
backend-side scale lever.

### Streaming or chunked transport

Possible forms: streamed NDJSON of the same monolith, chunked transfer
encoding, SSE, cursor-paginated `/api/scan/documents?cursor=...`.

What chunking actually buys:

- **Cold-start latency** on big vaults: client can render the source list
  as soon as the first chunk arrives.
- **Server memory** on huge scans: avoids materializing the whole
  `ScanResult` (today `scan_cached` at vault.py:434 builds the full result).
- **Cancellation**: a streamed response can be cut on navigation; a
  monolith cannot.

What chunking does **not** fix:

- DOM mount cost — same client-side render bottleneck.
- Eager `treesBySource` build — only fixed if the chunking is *shaped* so
  the client can defer the build (per-source endpoints or
  tree-skeleton-then-leaves), not just by streaming the same `documents`
  array.
- URL persistence and the no-upper-bound UX problem.

Key framing: **chunk the contract, not just the bytes.** Streaming the same
monolith faster is a perf polish. A per-source paginated contract is the
actual scale fix.

### Progressive scan UI with hover-prefetch

UX pattern: stream sources as they are discovered, render each row as it
arrives (skeleton → real), cache results, and prefetch a source's tree on
hover so click feels instant.

Decomposed wins:

| Piece | Real win | Helps 1000-selected-sources render? |
|---|---|---|
| Progressive scan UI | Perceived load latency on cold scans. | No, unless rendering is viewport-clipped. |
| Cache results | Re-opens and tab switches are free. | Indirectly — only if cache key is per source. |
| Hover-prefetch | Click-to-content feels instant. | No. Makes opening one source cheap; does not make rendering 1000 cheap. |

The "scroll spy" framing matters: if it is *truly viewport-driven* — only
rows currently in view render real content, others stay as skeletons or
unmounted — that is virtualization, which is the rendering fix. If it is
just a top-of-list progress indicator while everything below still mounts
eagerly, jank at 1000 is unchanged.

Implementation hazards worth flagging up front:

- **Hover-prefetch fires too many requests at scale.** Needs hover-delay
  debounce (~120–200ms), a concurrency cap (TanStack Query has no built-in
  limiter — wrap `queryClient.prefetchQuery` behind a queue), and LRU
  eviction so the cache does not grow unbounded.
- **Hover does not exist on touch.** Fallback: `IntersectionObserver`
  prefetches rows as they enter the viewport — dovetails with the
  scroll-spy idea.
- **Streaming requires API changes.** Hover-prefetch is useless without
  per-source endpoints; there is nothing granular to prefetch.
- **Cache invalidation on rescan.** Per-source query keys plus
  `invalidateQueries` is the obvious pattern, but it has to be applied
  uniformly.

Sequencing if this UX is adopted:

1. API split first — `/scan/sources` + `/scan/sources/{name}/tree`.
2. TanStack Query for both endpoints.
3. Virtualize the Sources column list — `react-virtual` over
   `visibleSources` / `sources`. This is what makes 1000 viable.
4. Hover-prefetch with debounce + concurrency cap.
5. `IntersectionObserver` fallback for touch and for fast-scroll cases.
6. Skeleton rows during scan, replaced as data arrives.

Steps 1–3 are the load-bearing scale fixes. Steps 4–6 are the polish that
makes it *feel* like the proposal.

### Debounced selection vs Firehose-style buffering

Proposal evaluated: wait ~5 seconds after selection changes, then send a
batched payload to the API in a Firehose/Kinesis-style buffer.

Why this is the wrong tool here:

- **There is no per-toggle API call today.** `selectedSourceFilters` is a
  pure client-side filter on already-fetched `scanResult.documents`.
  Buffering "nothing" delays whatever you eventually wire to the
  selection.
- **Firehose semantics do not match the use case.** Firehose is for
  high-throughput fan-in from many producers to a durable sink, with
  partitioning, ordering, retries, and bounded delivery latency. One user
  toggling checkboxes is the wrong scale and the wrong domain.
- **A 5-second window is the wrong duration for a foreground UI filter.**
  Users expect feedback in 200–500ms. A 5s buffer breaks the deliberate
  single-click case (feels frozen) and the slow-deliberation case (every
  click resets the window, nothing ever fires).

What is actually wanted: **trailing-edge debounce** of ~300–500ms, with an
optional max-wait (~1500ms) so a slow-clicking user still gets a flush.
TanStack Query mutations expose `AbortSignal`; cancel any in-flight request
when a newer selection arrives. Four lines of code, no infrastructure.

Prerequisite worth flagging: this debounce only matters once the selection
actually drives a server call. Today it does not. The prerequisite is
server-side filtering or selection persistence, not the buffer.

When Firehose-style buffering *is* the right tool:

- Telemetry or analytics events — many small events, durability matters
  more than latency, multi-second window is fine.
- Audit log of selection changes — append-only, off the user's critical
  path.
- Expensive server-side index refresh triggered by selection — debounce on
  the server side, longer window, but still debounce, just at a different
  tier.

None of those describe "filter docs by selected source." That is a
foreground UI operation and wants foreground latency.

## Related Code

- `apps/web/src/app/AppShell.tsx` — column rendering and selection state.
- `apps/web/src/lib/urlState.ts` — current URL-state surface (no source
  selection today).
- `apps/web/src/lib/workbench.ts` — workbench helpers (no source selection
  today).
