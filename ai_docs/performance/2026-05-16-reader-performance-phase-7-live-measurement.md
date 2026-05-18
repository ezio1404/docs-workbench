# Reader Performance - Phase 7 Live Measurement Handoff

Date: 2026-05-16
Status: Phase 7 complete; `/api/read-bundle` remains deferred pending prefetch tuning and a larger cold-only sample.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-6-measurement-handoff.md`](./2026-05-16-reader-performance-phase-6-measurement-handoff.md)

## What This Session Shipped

Phase 7 turns the Phase 6 browser-local collector into a repeatable local
measurement workflow.

- `tools/reader-perf-cdp-measure.cjs`
  - Connects to a running Chromium CDP endpoint.
  - Navigates to the local app.
  - Clears `window.docsWorkbenchReaderPerf`.
  - Opens a sampled set of document buttons.
  - Prints the collector summary as JSON.
  - Supports `--sample`, `--offset`, `--wait-ms`, `--url`, `--cdp`, and
    `--summary-only`.
  - Includes `availableCount` and sample metadata so empty offsets are visible.

## Measurement Setup

App endpoints were already running locally:

- API: `http://127.0.0.1:8787/api/health`
- Web: `http://127.0.0.1:5173`

MCP Playwright could not be used because the configured `chrome-for-testing`
browser was not installed. The measurement used the cached Chromium binary with
remote debugging and the CDP script above.

Representative vault loaded by the app:

```text
/home/ejanton/personal/projects/finance-suite/ai_docs
```

Measurement command pattern:

```bash
node tools/reader-perf-cdp-measure.cjs --offset 40 --sample 20 --wait-ms 750 --summary-only
```

## Results

| Run | Offset | Opened | Cold count | Cold p95 | Click p95 | Marks p95 | Prefetch hits | Prefetch waste | Waste rate |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 0 | 15 | 1 | 222.3 ms | 231.4 ms | 172.8 ms | 13 | 0 | 0.0% |
| B | 80 | 20 | 8 | 330.2 ms | 209.6 ms | 147.3 ms | 12 | 106 | 89.8% |
| C | 40 | 20 | 11 | 251.7 ms | 251.7 ms | 136.2 ms | 9 | 137 | 93.8% |

One attempted run at offset `120` opened no documents and was discarded as a
sample-quality failure.

## Decision

Do not implement `/api/read-bundle` yet.

The data is not clean enough to justify a new HTTP contract:

- Run A was mostly warm or prefetched and had only one cold sample.
- Runs B and C crossed the 250 ms cold p95 gate, but only with 8 and 11 cold
  samples.
- Prefetch waste is the stronger signal: 89.8% and 93.8% waste in the populated
  deeper runs.
- A partial read bundle would reduce request fanout, but it would not fix the
  current over-prefetching behavior.

The bundle is now eligible for an ADR only if a follow-up cold-only or
prefetch-tuned sample still shows cold document first paint p95 above 250 ms on
a representative vault.

## Recommended Next Phase

Phase 8 should tune visible-row prefetch before adding backend surface area.

Recommended scope:

- Reduce visible-row prefetch aggressiveness or make it viewport/intent tighter.
- Keep hover, focus, pagination previous/next, and adjacent tab prefetch as the
  highest-value paths.
- Add a measurement command note or script wrapper so the same CDP sample can be
  rerun after changes.
- Repeat a cold-heavy sample with at least 30 cold opens.
- Move `/api/read-bundle` to ADR only if the tuned cold p95 remains above the
  gate.

## Verification

- `node tools/reader-perf-cdp-measure.cjs --sample 15` - completed and produced Run A.
- `node tools/reader-perf-cdp-measure.cjs --offset 80 --sample 20 --wait-ms 750` - completed and produced Run B.
- `node tools/reader-perf-cdp-measure.cjs --offset 40 --sample 20 --wait-ms 750 --summary-only` - completed and produced Run C.
- `node tools/reader-perf-cdp-measure.cjs --offset 120 --sample 1 --wait-ms 100 --summary-only` - passed after adding sample metadata.
- `pnpm run lint` - passed.
- `pnpm run smoke` - passed. Vite reported the existing large chunk warning.
