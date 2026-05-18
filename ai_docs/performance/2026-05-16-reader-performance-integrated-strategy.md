# Reader Performance: Integrated Strategy

Date: 2026-05-16
Status: Complete performance track; phases 1/9 through 9/9 shipped

Companion docs:

- Summary folder: [`reader-performance-track/`](./reader-performance-track/) - compact problem, goal, phase result map, final decision, and next-track guidance.
- [`2026-05-16-reader-tab-switch-cache-latest-wins.md`](./2026-05-16-reader-tab-switch-cache-latest-wins.md) - shipped cache-first tab switching, latest-wins cancellation, stable loading overlay, and lazy AI memory.
- [`2026-05-16-reader-tab-switch-followups.md`](./2026-05-16-reader-tab-switch-followups.md) - ranked gaps and follow-up work for cache freshness, UI state, testing, and backend support.
- [`reader-prefetch-cache-stable-layout.md`](./reader-prefetch-cache-stable-layout.md) - prefetch, cache, and stable-layout plan for making first opens feel immediate.
- Phase 1/9: [`2026-05-16-reader-performance-phase-1-handoff.md`](./2026-05-16-reader-performance-phase-1-handoff.md) - shipped critical document first paint and optional marks hydration.
- Phase 2/9: [`2026-05-16-reader-performance-phase-2-handoff.md`](./2026-05-16-reader-performance-phase-2-handoff.md) - shipped shared reader resource cache lifecycle, per-resource marks cache, and in-flight dedupe foundation.
- Phase 3/9: [`2026-05-16-reader-performance-phase-3-handoff.md`](./2026-05-16-reader-performance-phase-3-handoff.md) - shipped bounded document prefetch for pagination, tabs, tree rows, and the reader library.
- Phase 4/9: [`2026-05-16-reader-performance-phase-4-handoff.md`](./2026-05-16-reader-performance-phase-4-handoff.md) - shipped changed-path invalidation, reader performance events, and Server-Timing headers.
- Phase 5/9: [`2026-05-16-reader-performance-phase-5-handoff.md`](./2026-05-16-reader-performance-phase-5-handoff.md) - shipped reader resource ETag support and stale-while-revalidate cache freshness; `/api/read-bundle` remains gated.
- Phase 6/9: [`2026-05-16-reader-performance-phase-6-measurement-handoff.md`](./2026-05-16-reader-performance-phase-6-measurement-handoff.md) - shipped browser-local aggregation for reader performance events so the bundle gate can use p95 data.
- Phase 7/9: [`2026-05-16-reader-performance-phase-7-live-measurement.md`](./2026-05-16-reader-performance-phase-7-live-measurement.md) - added a local CDP measurement runner and recorded the first measured decision against the `/api/read-bundle` gate.
- Phase 8/9: [`2026-05-17-reader-performance-phase-8-prefetch-tuning.md`](./2026-05-17-reader-performance-phase-8-prefetch-tuning.md) - removed broad visible-tree prefetch, added shuffled measurement, and kept `/api/read-bundle` deferred after a cold-heavy sample.
- Phase 9/9: [`2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md`](./2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md) - shipped reason-attributed prefetch metrics and a broad-prefetch regression guard.
- Closeout: [`2026-05-17-reader-performance-track-closeout.md`](./2026-05-17-reader-performance-track-closeout.md) - final decision, verification, git state, and next-track recommendations.

## Goal

These documents are one performance track. The reader should feel instant without becoming fragile:

- warm tab switches should paint immediately,
- first-time opens should avoid waterfalls,
- rapid switching should never flash stale content,
- optional sidecar failures should not block reading,
- the current document should stay mounted while the next document loads,
- caches should stay bounded and invalidated by real file changes.

## Canonical Approach

Use **latest-wins + critical document first paint + optional hydration + bounded prefetch + stable layout**.

The important split is:

| Resource | Role | Failure behavior |
|---|---|---|
| `readDocument(...)` | Critical for first paint | If it fails, opening the document fails. |
| `getAnnotations(...)` | Optional reader marks hydration | If it fails, show the document and surface a marks warning. |
| `getBookmarks(...)` | Optional reader marks hydration | If it fails, show the document and surface a marks warning. |
| `getAiMemory(...)` | Optional AI drawer hydration | Load only when the AI drawer needs it. |
| Prefetched document reads | Optional latency reduction | Abort, drop, or ignore if stale or low priority. |

This gives the best of both worlds:

- `Promise.all` is still valid when every result is required together.
- `Promise.race` is not the right primitive for reader correctness.
- Latest-wins should remain `AbortController` plus request ids plus stale response checks.
- Document paint should not be blocked by annotations, bookmarks, or AI memory.
- Optional hydration should use `Promise.allSettled`, independent `.catch` handling, or a partial-result bundle.

## Current Evidence

The shipped foundation is already in the app:

- `apps/web/src/app/AppShell.tsx` uses the shared `readerCache` for cache-first document opening.
- `AppShell` uses request ids, cache referrers, and `pendingReaderPath` for latest-wins loading.
- `apps/web/src/components/ReaderWorkspace.tsx` keeps the current document mounted during switches.
- `apps/web/src/index.css` contains `.reader-content-stability` and the absolute loading overlay.
- `apps/web/src/features/marks/MarksProvider.tsx` hydrates marks through the shared reader cache.
- `apps/web/src/components/AIChatProvider.tsx` already lazy-loads and caches file memory.
- `apps/web/src/lib/api.ts` forwards `AbortSignal` through the reader read paths.
- `apps/web/src/features/reader-cache/readerPerfCollector.ts` exposes browser-local p95 summaries.
- `tools/reader-perf-cdp-measure.cjs` can drive local CDP measurement runs against the current app.

The current measured gap is no longer all-or-nothing marks hydration. After
Phase 9/9, broad expanded-tree prefetch has been removed, a cold-heavy shuffled
sample measured below the 250 ms p95 bundle gate, and prefetch outcomes are
attributed by reason. `/api/read-bundle` stays deferred unless future
reason-attributed measurements cross the gate again.

## How The Existing Docs Interlock

### 1. Shipped baseline

`2026-05-16-reader-tab-switch-cache-latest-wins.md` describes what exists now:

- cache-first warm tabs,
- stable paint-only loading,
- latest-wins cancellation,
- parallel first-time requests,
- lazy AI memory.

Keep it as the implementation record. Do not rewrite history, but amend this exact sentence from that doc:

> `Promise.race` is not the right tool here because the reader needs all of these results, not just the fastest one.

The `Promise.race` part is correct. The "reader needs all of these results" part is too broad: the reader needs the document for first paint; marks are useful hydration.

### 2. Gap backlog

`2026-05-16-reader-tab-switch-followups.md` is the follow-up backlog:

- bounded caches,
- per-key invalidation,
- SWR/ETag work,
- regression tests,
- metrics and rollback.

Treat the scroll-state item carefully. Scroll recording and restore already exist in `AppShell` and `ReaderProvider`; the remaining per-tab state gaps are more specific: draft annotation state, selection state, AI drawer/session state, and per-format viewer state.

### 3. Prefetch plan

`reader-prefetch-cache-stable-layout.md` is the next latency plan:

- visible row prefetch,
- hover/focus intent prefetch,
- adjacent tab and previous/next prefetch,
- in-flight request reuse,
- stable layout contract.

Prefetch must reuse the same cache and in-flight registry as click-open. It should not become a second data path with different cancellation or stale-response behavior.

## Frontend Contract

### Document first, marks after or alongside

The document open path should split critical and optional work:

```ts
const documentController = new AbortController();
const marksController = new AbortController();
trackInFlightMarks(cacheKey, marksController);

const documentPromise = readDocument(vaultId, path, { signal: documentController.signal });
const marksPromise = isTextDocument
  ? Promise.allSettled([
      getAnnotations(vaultId, path, { signal: marksController.signal }),
      getBookmarks(vaultId, path, { signal: marksController.signal }),
    ])
  : Promise.resolve(null);

const document = await documentPromise;
if (!isLatestRequest(requestId)) return;

cacheDocument(vaultId, path, document);
applyOpenedDocument(document);

void marksPromise.then((results) => {
  if (!results || !isResourceStillReferenced(cacheKey)) return;
  const outcome = settledMarksToCacheEntry(results);
  primeMarksCache(vaultId, path, outcome.entry);
  recordMarksHydrationWarnings(cacheKey, outcome.warnings);
  if (isActiveReaderPath(cacheKey)) applyMarksHydrationOutcome(outcome);
}).finally(() => {
  releaseInFlightMarks(cacheKey, marksController);
});
```

Rules:

- A document failure blocks open.
- A marks failure does not block open.
- Stale marks may hydrate the cache only while their `vaultId:path` is still referenced; they must not dispatch visible marks unless that path is still the active reader document.
- In-flight marks for an unreferenced path must be aborted or ignored when the last referrer is released.
- `releaseInFlightMarks(cacheKey, controller)` decrements the referrer count and calls `controller.abort()` when no referrers remain.
- Marks failures should be visible enough to debug, but not loud enough to interrupt reading.

### Shared reader resource cache

Before adding prefetch broadly, extract or centralize the cache behavior. A `useReaderResourceCache` or similar module should own:

- keying by `vaultId:path`,
- document cache entries,
- marks cache entries,
- memory cache entries,
- in-flight promise dedupe,
- `AbortController` ownership,
- request id / stale response checks,
- LRU eviction,
- referrer tracking,
- last-referrer eviction,
- scan invalidation,
- prefetch priority.

The current ref caches are good implementation primitives, but they need a lifecycle. Starting caps are heuristics to tune with the metrics below, not final product constants:

- default cap: 30 document entries, because document payloads can be larger,
- default cap: 100 marks entries, because annotation/bookmark lists are usually smaller,
- default cap: 30 memory entries, because AI memory can grow with chat history,
- track referrers such as reader tab, active reader document, compare pane, AI drawer, and prefetch consumer,
- decrement a referrer on tab close or surface close,
- evict only when the last referrer is gone and no active request still owns the key,
- clear or selectively evict on scan/fingerprint changes,
- never let visible-row prefetch grow the cache without bounds.

### Prefetch priority

Use this priority order:

1. User intent: hover, keyboard focus, the current document's `ReaderPagination` previous/next links, and adjacent open reader tabs.
2. Visible rows: left tree, reader tabs, search results, recent/pinned lists.
3. Background work: idle-only, capped, and cancelled during scan or rapid navigation.

Guardrails:

- max 2 concurrent prefetches,
- no prefetch during scan refresh,
- no unlimited hidden/offscreen prefetch,
- reuse in-flight prefetch when the user clicks the same file,
- abort low-priority prefetch when a user-initiated open needs the lane,
- avoid heavy view-only viewer prefetch unless intent is strong.

### Stable layout remains mandatory

Performance here is not only network time. It is also layout stability.

During a switch, preserve:

- left tree width,
- reader tab strip height,
- document header height,
- main reader scroll container,
- right panel width,
- reader content wrapper min-height.

The current document should stay visible until the next document is ready. Loading feedback should be an absolute overlay inside `.reader-content-stability`, not a replacement skeleton that pushes content or changes scroll position.

## Backend And API Contract

### Keep split endpoints for now

The current API has separate read paths:

- `/api/read`
- `/api/annotations`
- `/api/bookmarks`
- `/api/ai/memory`

That is acceptable while the frontend removes the all-or-nothing first-paint behavior. A backend bundle should be a later optimization, not the first fix.

### If `/api/read-bundle` is added, make it partial

Do not make the bundle all-or-nothing. Document failure should still be an HTTP error, but optional resources should return embedded statuses.

Suggested shape:

```json
{
  "document": {
    "status": "ok",
    "etag": "doc-etag",
    "data": {}
  },
  "annotations": {
    "status": "ok",
    "etag": "annotations-etag",
    "data": {}
  },
  "bookmarks": {
    "status": "error",
    "etag": null,
    "data": null,
    "error": {
      "code": "invalid_json",
      "message": "Invalid bookmark file"
    }
  },
  "meta": {
    "vault_id": "vault-id",
    "path": "reads/example.md",
    "source_version": {
      "mtime_ns": 123,
      "size": 456
    }
  }
}
```

Use `200` when the document succeeds, even if optional sidecars fail. Use an HTTP error only when the document itself cannot be read.

### ETag and SWR are a workstream, not a small toggle

ETag support is valuable, but it touches both sides:

- backend must emit stable `ETag` values,
- backend must honor `If-None-Match`,
- backend must set an explicit `Cache-Control` policy,
- CORS must expose `ETag` and `Server-Timing` if the frontend is cross-origin,
- frontend request helpers must handle `304 Not Modified` responses with no JSON body,
- cache entries must store response metadata,
- tests must cover both `200` and `304` paths.

Recommended ETag seeds:

- documents: source file `mtime_ns:size`; include parser/schema version only when `/api/read` returns transformed parsed output whose shape can change without file bytes changing,
- annotations/bookmarks: sidecar version plus source document version,
- AI memory: memory file version plus source document version.

For this local filesystem app, path-level scan invalidation may deliver more value before full HTTP SWR. Build SWR after metrics show freshness checks are worth the added complexity.

When ETag/SWR, CORS exposure, or `/api/read-bundle` lands, write an ADR under `docs/2-architecture/adr/`. Those are HTTP contract changes, not only performance tuning notes.

### Path-level invalidation

The backend fingerprint already has per-file `path`, `mtime_ns`, and `size`. The frontend watcher currently reports only a changed count. The next useful step is to expose changed paths so the cache can evict only affected entries.

Done when:

- scan/fingerprint refresh can report changed paths,
- document cache evicts only changed document keys when possible,
- marks cache evicts changed sidecar keys and source-file dependent marks,
- memory cache evicts changed memory/source-file keys,
- fallback remains full cache clear if path-level diff is unavailable.

## Metrics

Add lightweight measurements before building bigger backend features:

Client metrics:

- `click_to_document_paint_ms`
- `marks_hydration_ms`
- `cache_hit`
- `prefetch_hit`
- `prefetch_cancelled`
- `prefetch_waste`, meaning completed prefetches that were never consumed before eviction,
- `stale_response_ignored`
- `aborted_request`
- `sidecar_hydration_error`
- `swr_not_modified`
- `swr_revalidated`

The browser-local collector stores recent events in localStorage and exposes
`window.docsWorkbenchReaderPerf.summary()` for p50/p95 summaries. Use
`window.docsWorkbenchReaderPerf.summary().measurements.coldDocumentFirstPaint.p95`
for the `/api/read-bundle` gate.

Backend metrics:

- `Server-Timing: read`
- `Server-Timing: annotations`
- `Server-Timing: bookmarks`
- `Server-Timing: ai_memory`
- `Server-Timing: read_bundle` if a bundle is added

Decision thresholds:

- warm tab switch: under one frame for the active document paint,
- cold document first paint p95: initial gate is greater than 250 ms after Phase 3 on a representative local vault; tune this threshold if measured hardware or vault size makes it unrealistic,
- build `/api/read-bundle` only if measured cold-open p95 justifies replacing three parallel requests with one partial-result endpoint.

## Implementation Order

### Phase 1/9 - Critical document first paint

- Split `AppShell.openDocument(...)` so `readDocument(...)` is the only critical await before first paint.
- Load annotations and bookmarks with `Promise.allSettled` or separate handlers.
- Own marks in-flight work per `vaultId:path` with a controller that can be aborted when the path loses its last referrer.
- Prime marks cache from successful optional results.
- Surface optional marks errors without blocking reading.

### Phase 2/9 - Cache lifecycle

- Centralize document, marks, memory, referrers, and in-flight request handling.
- Add LRU caps.
- Evict resource caches only when the last referrer closes, not on every tab close.
- Keep scan refresh as full clear until path-level invalidation lands.

### Phase 3/9 - Bounded prefetch

- Add intent prefetch for hover/focus, adjacent open reader tabs, and the active document's `ReaderPagination` previous/next links.
- Add visible-row prefetch behind an idle queue.
- Cap concurrent prefetches.
- Reuse prefetch promises for click-open.

### Phase 4/9 - Path-level invalidation and metrics

- Expose changed paths from fingerprint/watch flow.
- Evict only affected cache keys.
- Add client timing and backend `Server-Timing` instrumentation.
- Add a regression smoke for warm tab switch network silence.

### Phase 5/9 - Optional SWR and partial read bundle

- Add ETag/conditional GET support only after the request helper, CORS, metadata, and tests are planned together.
- Add `/api/read-bundle` only if Phase 4 metrics show cold document first paint p95 still exceeds 250 ms after bounded prefetch ships.
- Keep bundle responses partial so corrupt optional sidecars never block source document reading.
- Add or update an ADR under `docs/2-architecture/adr/` before shipping these HTTP contract changes.

### Phase 6/9 - Browser-local measurement collector

- Store recent `reader-perf` events in localStorage.
- Expose `window.docsWorkbenchReaderPerf.summary()`, `snapshot()`,
  `exportJson()`, and `clear()`.
- Use `coldDocumentFirstPaint.p95` as the bundle gate input.

### Phase 7/9 - Live measurement

- Add a local CDP measurement runner.
- Measure a representative local vault through real reader clicks.
- Keep `/api/read-bundle` deferred because the first measured signal points to
  excessive visible-row prefetch waste before backend request bundling.

### Phase 8/9 - Prefetch tuning before bundle ADR

- Reduce visible-row prefetch waste while preserving high-intent prefetch.
- Repeat a cold-heavy measurement with at least 30 cold opens.
- Start a `/api/read-bundle` ADR only if tuned cold p95 remains above 250 ms.

### Phase 9/9 - Prefetch reason attribution

- Track prefetch hit, cancel, and waste by reason.
- Add a regression smoke or test that prevents broad expanded-tree prefetch from
  returning.
- Revisit `/api/read-bundle` only if reason-attributed cold-open p95 crosses the
  gate again.

## Tests And Proof

Minimum proof for the integrated strategy:

- Every frontend phase: run `just lint`; run `just test` when behavior changes; run `just smoke` before marking a performance phase ready. The underlying package scripts can still call the app-specific `pnpm` commands.
- Phase 1 regression: add a Playwright network smoke with route interception where `/api/read` succeeds and `/api/bookmarks` or `/api/annotations` fails; assert the document still paints and a marks warning is visible.
- Phase 1 rapid-switch smoke: use Playwright to delay the first `/api/read`, open a second document, then assert the delayed first response never paints.
- Phase 2 cache test: once the cache is extracted, add a Vitest + MSW hook/unit test for warm tab switch using zero `/api/read` calls.
- Phase 3 prefetch test: assert a hover/focus prefetch is reused by click-open and increments `prefetch_hit` rather than issuing a duplicate request.
- Layout smoke: use Playwright screenshot or geometry assertions to confirm switching documents does not resize the reader shell or replace the document with a full spinner.

## Non-goals

- Do not fetch every file during scan.
- Do not prefetch unlimited hidden rows.
- Do not replace the current document with a full loading state.
- Do not make `/api/read-bundle` all-or-nothing.
- Do not precompute AI memory unless usage metrics show the AI drawer usually opens soon after document open.
- Do not use `Promise.race` as a substitute for latest-wins cancellation; this amends the `Promise.race` discussion in the companion implementation note.

## Short Version

The performance path is:

1. Paint the document first.
2. Hydrate marks and memory separately.
3. Keep stale requests from winning.
4. Reuse one bounded cache/in-flight layer for opens and prefetch.
5. Keep the layout stable while work happens.
6. Add backend bundle/SWR only when metrics prove they are worth the complexity.
