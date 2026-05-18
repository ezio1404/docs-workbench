# Reader Performance Phase Results

Date: 2026-05-17 (Asia/Manila)
Status: Complete. This is the phase-by-phase result ledger for the 1/9 through
9/9 reader performance track.

## Summary

The track started with a laggy reader workflow and ended with a measured,
bounded frontend path. The important product result is that the reader can keep
the document as the critical resource, treat marks and memory as optional
hydration, and use intent-based prefetch without creating broad background
churn.

## Phase Results

| Phase | Problem | Goal | What Changed | Result |
|---|---|---|---|---|
| 1/9 | Document open could be coupled to optional annotations and bookmarks. | Paint readable content first. | Split critical document read from optional marks hydration. | Document first paint is the critical path; marks failures do not block reading. |
| 2/9 | Reader caches and in-flight requests had no shared lifecycle. | Centralize resource ownership. | Added shared reader resource cache behavior with bounded entries, referrers, and in-flight dedupe. | Warm tabs and repeated opens can reuse resources without unlimited growth. |
| 3/9 | Cold opens still paid full read latency. | Warm likely next reads without a second data path. | Added bounded document prefetch for pagination, tabs, tree rows, and reader library intent. | User-intent navigation can hit warm cache and reuse in-flight reads. |
| 4/9 | Cache freshness and performance were hard to reason about. | Invalidate by real changes and expose timing. | Added changed-path invalidation, reader performance events, and Server-Timing headers. | Stale entries can be evicted by changed paths, and timings can be measured. |
| 5/9 | Freshness checks could still require full reload behavior. | Paint warm content while revalidating. | Added reader ETag support and stale-while-revalidate cache behavior. | Cached documents can paint quickly while unchanged resources are confirmed. |
| 6/9 | Raw performance events were not enough for a bundle decision. | Turn browser events into local p95 evidence. | Added browser-local aggregation and `window.docsWorkbenchReaderPerf.summary()`. | The bundle gate can use p50/p95 timing data instead of guesses. |
| 7/9 | The track still needed real local measurements. | Measure the current app through browser behavior. | Added `tools/reader-perf-cdp-measure.cjs` and recorded live samples. | Measurements showed prefetch waste was a clearer problem than a missing bundle endpoint. |
| 8/9 | Broad visible-tree prefetch created unnecessary reads. | Keep useful intent prefetch and remove broad churn. | Removed broad expanded-tree prefetch, capped library warmup, and added shuffled/deduped measurement options. | Cold-heavy shuffled sample stayed below the `250 ms` bundle gate at `227.7 ms` p95. |
| 9/9 | Remaining prefetch outcomes needed origin-level attribution. | Explain hits, waste, and cancellations by reason. | Added `prefetch.byReason`, separated `reason` from `cause`, and added a broad-prefetch policy smoke. | `reader-pagination` sample produced 16 completed prefetches, 16 hits, and 0 waste; regressions are guarded. |

## Verification Record

The closeout verification recorded these checks:

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `pnpm run smoke` - passed with the existing Vite large chunk warning.
- `node tools/reader-perf-cdp-measure.cjs --offset 0 --sample 20 --wait-ms 750 --summary-only` - passed and produced `prefetch.byReason.reader-pagination`.

## Final Decision

Do not implement `/api/read-bundle` now.

The endpoint remains a future option, but only after reason-attributed
cold-open p95 exceeds `250 ms` and the measurement points to backend request
bundling as the correct fix.
