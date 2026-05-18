# Reader Performance - Phase 8/9 Prefetch Tuning Handoff

Date: 2026-05-17 (Asia/Manila)
Status: Phase 8/9 shipped; `/api/read-bundle` remains deferred.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-7-live-measurement.md`](./2026-05-16-reader-performance-phase-7-live-measurement.md)

Note: measurement `generatedAt` values are UTC timestamps from 2026-05-16.

## What This Session Shipped

Phase 8/9 removes the broad automatic expanded-tree prefetch that caused high
reader cache churn in Phase 7.

### Frontend changes

- `apps/web/src/app/AppShell.tsx`
  - Removed automatic prefetch of the first expanded document rows across all
    visible sources.
  - Kept high-intent prefetch paths intact:
    - document tree hover/focus,
    - reader tab hover/focus,
    - reader pagination previous/next,
    - adjacent open reader tabs,
    - reader library hover/focus.
  - Reduced automatic reader-library warmup from 12 paths to 4 paths.
  - Delayed low-priority library warmup from 120 ms to 350 ms.

### Measurement tooling changes

- `tools/reader-perf-cdp-measure.cjs`
  - Dedupes candidate document buttons by path before sampling.
  - Adds deterministic shuffled sampling with `--shuffle` and `--seed`.
  - Keeps sample metadata in the JSON output so runs can be compared.

## Why This Was The Right Cut

Phase 7 showed that `/api/read-bundle` was not the immediate bottleneck. The
stronger signal was wasted prefetch work:

| Phase 7 run | Opened | Cold count | Cold p95 | Prefetch hits | Prefetch waste | Waste / opened |
|---|---:|---:|---:|---:|---:|---:|
| Offset 80 | 20 | 8 | 330.2 ms | 12 | 106 | 5.30 |
| Offset 40 | 20 | 11 | 251.7 ms | 9 | 137 | 6.85 |

The old visible-row heuristic was not truly viewport-aware. It walked expanded
tree state and queued many documents the user had not shown intent to read.

## Results After Tuning

Representative vault:

```text
/home/ejanton/personal/projects/finance-suite/ai_docs
```

Sequential reading samples:

| Run | Command shape | Opened | Cold count | Cold p95 | Click p95 | Marks p95 | Prefetch hits | Prefetch waste | Waste / opened |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Offset 40 | `--offset 40 --sample 20` | 20 | 1 | 44.1 ms | 211.5 ms | 132.0 ms | 19 | 0 | 0.00 |
| Offset 80 | `--offset 80 --sample 17` | 17 | 3 | 48.3 ms | 213.1 ms | 225.3 ms | 14 | 0 | 0.00 |

Cold-heavy shuffled sample:

| Run | Command shape | Opened | Cold count | Cold p95 | Click p95 | Marks p95 | Prefetch hits | Prefetch waste | Waste / opened |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Shuffle gate | `--sample 50 --shuffle --seed 20260517` | 50 | 40 | 227.7 ms | 227.7 ms | 83.4 ms | 7 | 62 | 1.24 |

The shuffled run intentionally jumps across the vault, so pagination prefetch is
expected to waste more work than sequential reading. The important result is
that the cold-heavy p95 is under the 250 ms bundle gate after the broad
visible-row prefetch was removed.

## Decision

Do not implement `/api/read-bundle`.

Reasons:

- The 40-cold-open shuffled gate measured cold p95 at 227.7 ms.
- Sequential reader flow has zero measured prefetch waste after tuning.
- Remaining shuffled waste is from non-linear navigation versus pagination
  prefetch, not from broad visible-row queueing.
- A new backend bundle endpoint would add HTTP contract complexity without a
  measured cold-open need.

## Recommended Next Phase

Phase 9 should improve metric attribution instead of adding `/api/read-bundle`.

Recommended scope:

- Track prefetch completion, hit, cancel, and waste by prefetch reason
  (`reader-pagination`, `adjacent-reader-tab`, `document-tree-intent`,
  `visible-reader-library`).
- Add a small regression test or smoke path that proves broad expanded-tree
  prefetch does not return.
- Keep `/api/read-bundle` gated until reason-attributed cold samples exceed
  250 ms again.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `node tools/reader-perf-cdp-measure.cjs --offset 40 --sample 20 --wait-ms 750 --summary-only` - passed.
- `node tools/reader-perf-cdp-measure.cjs --offset 80 --sample 17 --wait-ms 750 --summary-only` - passed.
- `node tools/reader-perf-cdp-measure.cjs --sample 50 --wait-ms 750 --shuffle --seed 20260517 --summary-only` - passed.
- `pnpm run lint` - passed.
- `pnpm run smoke` - passed. Vite reported the existing large chunk warning.
