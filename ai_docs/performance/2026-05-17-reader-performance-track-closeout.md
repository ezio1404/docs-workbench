# Reader Performance Track Closeout

Date: 2026-05-17 (Asia/Manila)
Status: Complete. Phases 1/9 through 9/9 are shipped.

Source of truth: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Compact summary: [`reader-performance-track/`](./reader-performance-track/)
Final phase handoff: [`2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md`](./2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md)

## Final Decision

Do not implement `/api/read-bundle` now.

The performance track shipped the frontend and measurement changes needed to
avoid a premature backend endpoint:

- critical document first paint,
- optional marks hydration,
- shared reader resource cache,
- bounded intent prefetch,
- path-level invalidation,
- reader performance events,
- Server-Timing headers,
- ETag/SWR support,
- browser-local p95 summaries,
- CDP measurement tooling,
- broad visible-tree prefetch removal,
- prefetch reason attribution,
- a smoke guard against broad expanded-tree prefetch returning.

The final measured state does not justify a new bundled read endpoint:

- Phase 8 cold-heavy shuffled gate: 40 cold opens, cold p95 `227.7 ms`.
- Phase 9 attribution sample: `reader-pagination` completed 16 prefetches, 16
  hits, 0 waste.
- The `/api/read-bundle` gate remains: revisit only if reason-attributed cold
  p95 exceeds `250 ms`.

## Current Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `pnpm run smoke` - passed. Vite reported the existing large chunk warning.
- `node tools/reader-perf-cdp-measure.cjs --offset 0 --sample 20 --wait-ms 750 --summary-only` - passed and produced `prefetch.byReason.reader-pagination`.

## Git State

Git is initialized at:

```text
/home/ejanton/personal/projects/docs-workbench
```

The current branch is `main`, but it has no commits yet:

```text
fatal: your current branch 'main' does not have any commits yet
```

Because there is no baseline commit, `git status --short` reports the whole
project as untracked. Do not stage everything blindly. Before the first commit,
choose one of these approaches:

1. Baseline commit: review `.gitignore`, then intentionally stage the whole
   project as the initial baseline.
2. Partial commit: stage only the reader performance files, knowing the commit
   will not represent a complete runnable baseline.

The cleaner path is a reviewed baseline commit first, then smaller feature
commits after that.

## Recommended Next Work

The reader performance track is closed. Useful next work should be a new track,
not Phase 10/9:

- product cleanup: reconcile stale root `NOW.md`, `BACKLOG.md`, and `TODO.md`
  with the real docs-workbench app state,
- frontend architecture: decompose `AppShell.tsx` into smaller reader, compare,
  search, ask, and shell modules,
- git baseline: review ignored files and create the first intentional baseline
  commit,
- bundle watch: keep `/api/read-bundle` gated behind future reason-attributed
  measurements.
