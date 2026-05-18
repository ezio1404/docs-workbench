# Reader Tab Switching: Follow-ups, Concerns, and Gaps

Date: 2026-05-16
Status: Proposed
Companion to: [`2026-05-16-reader-tab-switch-cache-latest-wins.md`](./2026-05-16-reader-tab-switch-cache-latest-wins.md)
Integrated strategy: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)

## Summary

The shipped work (cache-first opened tabs, latest-wins, parallel first-time opens, lazy AI memory) lands the main perceived-perf win. This document captures the remaining UX, frontend, and backend gaps surfaced during review, ranked by ROI.

---

## UX Gaps

### 1. Per-tab UI state is not restored on switch

**Symptom:** Even with cached document data, switching back to a tab loses scroll position, text selection, reading position, AI drawer open/closed state, and any in-progress annotation draft.

**Why it matters:** This is the *other half* of VS Code-like tab feel. Network caching makes the document appear instantly; per-tab UI state makes it feel like you never left.

**What to add:**

- Per-tab scroll offset, keyed by `vaultId:path`.
- Per-tab text selection / caret position (best-effort).
- Per-tab AI drawer state (open/closed, current thread).
- Per-tab in-progress annotation draft (so accidental tab switch does not destroy work).

**Suggested home:** A `readerViewStateRef` (or a `useReaderViewState` hook) parallel to `readDocumentCacheRef` in `apps/web/src/app/AppShell.tsx`, written on tab blur and read on tab focus.

**Done when:** switching to a previously-viewed tab restores, at minimum, the scroll offset and AI drawer open/closed state for that `vaultId:path`; an in-progress annotation draft survives a switch-away-and-back round trip.

### 2. No prefetch on hover or keyboard navigation

**Symptom:** First-time opens still pay full network cost. Hovering a tab in the file tree or arrowing through results provides no signal to start fetching.

**Why it matters:** Cheap perceived-latency win. The user has already expressed intent by hovering or moving focus.

**What to add:**

- Debounced hover prefetch (200ms) for items in the file tree.
- Keyboard-nav prefetch for the focused item in any list of openable documents.
- Reuse the existing latest-wins machinery so a prefetch that loses the race is cleanly cancelled.

**Guardrail:** Cap concurrent prefetches (e.g. 2) so prefetch does not starve user-initiated opens.

### 3. Scan refresh nukes the entire cache

**Symptom:** A single file change clears every warm tab. The next switch to any previously-open tab pays full network cost again.

**Why it matters:** Most scans touch a small subset of files. The current invalidation is much wider than the actual change set.

**What to add:**

- Per-key invalidation: when a scan reports changed paths, evict only those `vaultId:path` entries from `readDocumentCacheRef` and `marksCacheRef`.
- If the scan cannot report a path-level diff, fall back to current behavior.

### 4. No keyboard shortcuts documented for tab switching

**Symptom:** The shipped doc does not mention `Ctrl+Tab`, `Ctrl+PageUp/PageDown`, `Ctrl+W`, or `Ctrl+1..9`.

**Why it matters:** Tab feel is keyboard feel. If these are wired up, they should be documented; if not, this is the cheapest UX win remaining.

**What to add:** Audit and document tab keyboard shortcuts; wire any missing ones.

---

## Frontend Concerns

### 5. Unbounded ref caches will leak in long sessions

**Symptom:** Three caches are `Map`s held in refs with no size cap and no eviction on tab close:

- `readDocumentCacheRef` — `apps/web/src/app/AppShell.tsx:160`
- `marksCacheRef` — `apps/web/src/features/marks/MarksProvider.tsx:210`
- `memoryCacheRef` — `apps/web/src/components/AIChatProvider.tsx:360`

**Why it matters:** A user who opens 200 documents in a session keeps 200 documents, 200 annotation lists, 200 bookmark lists, and potentially 200 AI memory blobs in memory until reload.

**What to add:**

- LRU cap (suggested: 50 entries) on each cache.
- Eviction when a tab is explicitly closed.
- Optional: size-based cap for the document cache if individual documents can be large.

**Done when:** each of the three caches enforces a configurable max-entry cap (default 50) with LRU eviction, and an explicit tab close evicts its `vaultId:path` entry from all three immediately.

### 6. No stale-while-revalidate on cache hits

**Symptom:** Once a tab is cached, it stays cached until scan refresh. If the underlying file changes server-side between scans, the user sees stale content.

**Why it matters:** Freshness without sacrificing instant paint is a solved pattern (SWR). The current design is "fast or fresh, pick one."

**What to add:**

- On cache hit, paint immediately AND fire a background revalidate using an `If-None-Match` or mtime-based conditional GET.
- On 304, do nothing. On 200, swap the cache entry and reconcile the UI.
- Requires backend ETag support (see Backend Gaps).

### 7. Rolling our own cache instead of using a vetted library

**Symptom:** Cache, dedupe, abort, latest-wins, and (eventually) SWR are being hand-rolled. TanStack Query and SWR solve all of these and are well-tested.

**Why it matters:** Maintenance cost compounds. Future maintainers will be tempted to rip this out. If there is a reason to hand-roll (bundle size, offline-first, control over invalidation), it should be documented.

**What to add:**

- A one-paragraph ADR (`docs/3-development/adr/`) explaining the decision: "We chose hand-rolled over TanStack Query because X."
- If the decision was implicit, revisit it: a focused spike on TanStack Query for the reader paths would either validate the current approach or replace ~200 lines of custom code with library calls.

### 8. AppShell mixes shell orchestration with data layer

**Symptom:** `apps/web/src/app/AppShell.tsx` owns layout, navigation, AND the reader document cache plus first-time fetch orchestration (2,300+ lines).

**Why it matters:** Hard to test the cache behavior in isolation. Future changes to either concern risk regressing the other.

**What to add:**

- Extract `useReaderCache(vaultId, path)` that returns `{ data, isLoading, isStale, prefetch, invalidate }`.
- `AppShell` becomes a consumer of the hook, not the owner of the cache.
- Test target: "switching to a warm tab fires zero network calls" becomes a unit test of the hook, not an e2e check of the shell.

### 9. Cache state in refs cannot drive UI affordances

**Symptom:** Refs do not trigger re-renders. If the product later wants a "cached" badge, a devtools panel, or a "last refreshed N seconds ago" indicator, this state will need to be mirrored into render state.

**Why it matters:** Not a problem today, but a constraint to be aware of. Easy to forget when designing future features.

**What to add:** Note this constraint in the `useReaderCache` hook docstring so future contributors do not silently break it.

---

## Backend Gaps

### 10. No ETags or conditional GETs on read paths

**Symptom:** `/api/read`, `/api/annotations`, `/api/bookmarks`, and `/api/ai/memory` respond with full payloads on every fetch. No `ETag`, `If-None-Match`, or `Cache-Control` handling exists anywhere in `apps/api/docs_workbench_api/`. No 304 path.

**Why it matters:** ETags are the cheapest backend change that unlocks SWR on the frontend. 304s cost a fraction of a 200 and round-trip in roughly one RTT.

**What to add:**

- ETag header on each read endpoint (content hash or version counter).
- Honor `If-None-Match` and return 304 with no body when matched.
- Pairs naturally with the frontend SWR work in concern 6 (tracked together in the cache-freshness workstream).

### 11. First-time opens still pay 3 RTTs in parallel

**Symptom:** Parallel `/api/read` + `/api/annotations` + `/api/bookmarks` is bounded below by the slowest of the three. On a high-RTT link the floor is real.

**Why it matters:** The shipped doc defers `/api/read-bundle`. That is defensible, but the deferral should be data-driven, not permanent.

**What to add:**

- Capture p50 / p95 first-open latency for a week.
- If p95 exceeds the target (suggested: 250ms on a representative connection), build `/api/read-bundle` returning `{ document, annotations, bookmarks, readerMetadata }`.
- If p95 is within target, document the measurement and close the deferral.

### 12. AI memory is lazy on the client but not precomputed on the server

**Symptom:** Even when the AI drawer opens, the first request pays a full computation if memory is not precomputed.

**Why it matters:** If AI drawer engagement is high, a server-side precompute on document open (via the websocket the app likely already has, or as part of `/api/read-bundle`) would make the drawer feel instant.

**What to add:**

- Measure: what fraction of document opens result in an AI drawer open within N seconds?
- If high (>30%), precompute memory server-side on document open and include it in the read bundle.
- If low, current lazy behavior is correct.

### 13. No HTTP cache headers on read responses

**Symptom:** No mention of `Cache-Control`, `Vary`, or any caching policy on read responses.

**Why it matters:** Browsers, service workers, and CDNs cannot help if responses are uncacheable by default. Even `Cache-Control: private, max-age=0, must-revalidate` paired with ETags unlocks 304 short-circuits.

**What to add:** Define and document the caching policy for each read endpoint as part of the ETag work.

---

## Testing and Operational Gaps

### 14. No regression test for the core invariant

**Symptom:** The shipped doc verifies the new behavior manually ("Switching between already-open tabs produced no new `/api/read` calls"). Nothing prevents a future change from regressing this.

**Why it matters:** Perf wins decay silently. The first developer to refactor `AppShell` without knowing this invariant will regress it.

**What to add:**

- Unit test against `useReaderCache` (after extraction in concern 8): warm tab switch fires zero network calls.
- E2E or Playwright smoke that asserts on the network panel for the warm-switch path.
- A line in the shipped doc pointing at the test as the canonical proof.

### 15. No target metric or SLA

**Symptom:** The doc describes the change qualitatively ("felt jittery", "VS Code-like") but does not set a target.

**Why it matters:** Without a number, future regressions are arguments instead of decisions.

**What to add:**

- Target: warm tab switch < 16ms (one frame).
- Target: cold first-open p95 < 250ms on representative connection.
- Record these in the shipped doc and revisit quarterly.

### 16. No rollback plan

**Symptom:** The doc does not describe how to disable cache-first behavior if a bug surfaces in production.

**Why it matters:** Cache bugs are subtle (stale data, ghost annotations). Having a feature flag or a fast-revert path matters more for cache work than for most features.

**What to add:**

- A flag (e.g. `readerCache.enabled`) that bypasses `readDocumentCacheRef` and routes every open through the first-time path.
- Document the flag and the rollback steps in the shipped doc.

---

## Workstreams

Some items only deliver value together. Track them as bundles, not isolated tickets.

- **Cache freshness** — concerns 6 (frontend SWR), 10 (backend ETag + `If-None-Match`), 13 (`Cache-Control` policy). The frontend revalidate is dead code without an `ETag`; the `ETag` is wasted without a revalidate path; both want a documented caching policy. **Done when:** read endpoints emit a stable `ETag`, return `304 Not Modified` on `If-None-Match` match, declare an explicit `Cache-Control` policy, and the frontend cache hit paints immediately then conditionally revalidates — `304` leaves the cache, `200` swaps the cache entry and reconciles the UI.
- **First-open latency, data-driven** — concerns 11 (`/api/read-bundle`), 12 (AI memory precompute), 15 (target metric). Each is a "measure first, then build" decision; sequence them after the metric is in place.

## Ranked Follow-up List (by ROI)

| Rank | Item | Why it ranks here |
|------|------|-------------------|
| 1 | Per-tab UI state (#1) | Biggest remaining UX gap vs VS Code; cache alone does not deliver tab feel. |
| 2 | LRU cap on ref caches (#5) | Prevents a real leak; one-day change. |
| 3 | ETags + SWR (#6, #10) | Unlocks freshness without giving up instant paint; backend change is small. |
| 4 | Extract `useReaderCache` (#8) | Makes everything else testable and replaceable. |
| 5 | Regression test for warm-switch (#14) | Protects the win that was just shipped. |
| 6 | Per-key scan invalidation (#3) | Preserves warmth across edits; small change. |
| 7 | Hover / keyboard prefetch (#2) | Cheap perceived-latency win on first opens. |
| 8 | Target metrics and rollback flag (#15, #16) | Operational hygiene; should land before further perf work. |
| 9 | `/api/read-bundle` (#11) | Build only after measurement justifies it. |
| 10 | TanStack Query ADR or migration (#7) | Strategic; revisit once #4 and #5 are done. |
| 11 | AI memory precompute (#12) | Build only after engagement data justifies it. |

## Open Questions

- Are there per-tab UI states (e.g. PDF viewer page, code editor fold state) that vary by document type? If yes, the per-tab state store needs a per-type strategy, not a single shape.
- Does the backend already have a notion of document version / content hash that could be reused as an ETag, or would this be net-new?
- Is there an existing websocket channel that could deliver path-level scan diffs, or does scan refresh only carry a "something changed" signal?
