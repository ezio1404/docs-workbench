# Reader Performance Track

Date: 2026-05-17 (Asia/Manila)
Status: Complete. Phases 1/9 through 9/9 shipped.

This folder is the compact summary for the reader performance work. The dated
handoffs remain the detailed implementation record.

## Problem

The reader felt slower than it needed to feel because opening a document could
wait on critical and optional resources together. Warm tab switches, cold file
opens, annotations, bookmarks, AI memory, and prefetch all touched the same user
workflow, but the app did not yet have one bounded lifecycle for those resources.

The risk was adding a backend bundle endpoint too early. Without frontend cache,
prefetch, invalidation, and p95 measurement, `/api/read-bundle` could hide the
real bottleneck while adding another API contract to maintain.

## Goal

Make reading feel immediate without making the reader fragile:

- paint the document first,
- hydrate optional marks after or alongside the document,
- keep the latest user request authoritative,
- reuse warm documents and in-flight reads,
- prefetch only where user intent is strong,
- keep cache growth bounded,
- measure real p95 behavior before adding backend bundle complexity.

## Result

The frontend performance track is complete, and `/api/read-bundle` is deferred.

Final evidence:

- Phase 8/9 cold-heavy shuffled sample: 40 cold opens, cold p95 `227.7 ms`.
- Phase 9/9 attribution sample: `reader-pagination` completed 16 prefetches,
  produced 16 hits, and produced 0 waste.
- Broad expanded-tree prefetch was removed and guarded by `pnpm run
  smoke:prefetch`.
- Lint, smoke, and CDP reader measurement checks passed during closeout.

The current gate remains: revisit `/api/read-bundle` only if future
reason-attributed cold-open p95 exceeds `250 ms`.

## Phase Map

Detailed phase outcomes are in
[`phase-results.md`](./phase-results.md).

| Phase | Focus | Result |
|---|---|---|
| 1/9 | Critical document first paint | Document opens no longer depend on optional marks succeeding first. |
| 2/9 | Shared cache lifecycle | Reader resources gained bounded cache, refs, and in-flight dedupe foundations. |
| 3/9 | Bounded prefetch | Navigation intent started warming nearby documents without a separate data path. |
| 4/9 | Invalidation and metrics | Changed paths can evict stale cache entries and reader timing became observable. |
| 5/9 | ETag and stale-while-revalidate | Warm documents can paint while freshness is checked. |
| 6/9 | Browser-local aggregation | Reader performance events became decision-ready p50/p95 summaries. |
| 7/9 | Live CDP measurement | Real samples showed prefetch waste was the better problem to solve first. |
| 8/9 | Prefetch tuning | Broad visible-tree prefetch was removed; cold p95 stayed below the bundle gate. |
| 9/9 | Reason attribution and guard | Prefetch outcomes are attributed by reason and broad-prefetch regression is guarded. |

## Source Documents

- Strategy:
  [`../2026-05-16-reader-performance-integrated-strategy.md`](../2026-05-16-reader-performance-integrated-strategy.md)
- Closeout:
  [`../2026-05-17-reader-performance-track-closeout.md`](../2026-05-17-reader-performance-track-closeout.md)
- Final phase:
  [`../2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md`](../2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md)

## What We Did Not Do

- Did not add `/api/read-bundle`.
- Did not add a server-side metrics store.
- Did not add a visible metrics dashboard.
- Did not create a bundle ADR, because the measured gate did not justify the
  endpoint.

## Next Tracks

This track should stay closed at 9/9. Useful follow-up work should start a new
track:

- create the first intentional git baseline commit,
- reconcile stale root `NOW.md`, `BACKLOG.md`, and `TODO.md`,
- decompose `AppShell.tsx` into smaller reader, compare, search, ask, and shell
  modules,
- keep bundle work gated behind future reason-attributed p95 measurements.
