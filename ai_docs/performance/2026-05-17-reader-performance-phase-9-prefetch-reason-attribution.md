# Reader Performance - Phase 9/9 Prefetch Reason Attribution Handoff

Date: 2026-05-17 (Asia/Manila)
Status: Phase 9/9 shipped; `/api/read-bundle` remains deferred.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-17-reader-performance-phase-8-prefetch-tuning.md`](./2026-05-17-reader-performance-phase-8-prefetch-tuning.md)

Note: measurement `generatedAt` values are UTC timestamps from 2026-05-16.

## What This Session Shipped

Phase 9/9 adds reason-attributed prefetch metrics and a regression guard for the
Phase 8 policy.

### Frontend changes

- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - Tracks each document prefetch job's original reason.
  - Emits `prefetch_hit`, `prefetch_cancelled`, and `prefetch_waste` with
    `reason` set to the prefetch origin.
  - Emits a separate `cause` field for mechanics such as `cache`,
    `in-flight`, `user-open`, `queue-trim`, `invalidation`, and
    `cache-eviction`.
- `apps/web/src/features/reader-cache/readerPerf.ts`
  - Adds the optional `cause` field to reader performance events.
- `apps/web/src/features/reader-cache/readerPerfCollector.ts`
  - Adds `summary().prefetch.completed`.
  - Adds `summary().prefetch.byReason`, keyed by prefetch reason.
  - For each reason, reports `hits`, `waste`, `cancelled`, `completed`, and
    `wasteRate`.

### Guardrail changes

- `tools/reader-prefetch-policy-check.cjs`
  - Fails if broad expanded-tree prefetch tokens return.
  - Requires the high-intent prefetch reason strings to remain present.
- `package.json`
  - Adds `smoke:prefetch`.
  - Runs `smoke:prefetch` before the existing Turbo smoke.

## Live Measurement

The active local vault during the Phase 9 measurement was:

```text
/home/ejanton/personal/projects/docs-workbench/docs
```

Command:

```bash
node tools/reader-perf-cdp-measure.cjs --offset 0 --sample 20 --wait-ms 750 --summary-only
```

Result:

| Metric | Value |
|---|---:|
| Opened | 20 |
| Click p95 | 201.1 ms |
| Cold p95 | 201.1 ms |
| Warm p95 | 137.9 ms |
| Prefetch hits | 16 |
| Prefetch waste | 0 |
| Prefetch completed | 16 |

Reason attribution:

```json
{
  "reader-pagination": {
    "cancelled": 0,
    "completed": 16,
    "hits": 16,
    "waste": 0,
    "wasteRate": 0
  }
}
```

## Decision

Do not implement `/api/read-bundle`.

The current final state is:

- Phase 8 cold-heavy gate stayed under 250 ms p95.
- Phase 9 confirms prefetch reason attribution works in the browser-local
  collector.
- The regression guard now blocks the old broad expanded-tree prefetch path
  from returning unnoticed.

## Verification

- `pnpm run smoke:prefetch` - passed.
- `pnpm --dir apps/web run lint` - passed.
- `pnpm run lint` - passed.
- `pnpm run smoke` - passed. Vite reported the existing large chunk warning.
- `node tools/reader-perf-cdp-measure.cjs --offset 0 --sample 20 --wait-ms 750 --summary-only` - passed and produced `prefetch.byReason.reader-pagination`.
