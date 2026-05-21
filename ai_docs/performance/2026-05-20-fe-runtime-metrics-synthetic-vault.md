# FE Runtime Metrics — Synthetic Mixed-Format Vault

Date: 2026-05-20 (Asia/Manila)
Status: Applied — local runtime gate captured for Phase 0/1 before Phase 4.

## Scope

Capture the deferred FE Phase 0/1 runtime numbers without requiring a private real-user vault. The fixture is synthetic but exercises the required format mix: Markdown with image, 10-page PDF, DOCX, multi-sheet XLSX, compare sibling files, Search text, and a saved `.airead` Ask session.

## Implementation

- Added `tools/create-runtime-metrics-fixture.py` to generate `/tmp/docs-workbench-runtime-vault`.
- Added `tools/runtime-metrics-cdp-measure.cjs` to drive the live UI through Chrome CDP.
- Added `apps/web/src/features/performance/runtimeMarks.ts`.
- Instrumented `SearchProvider.runSearch()` and compare interactions with browser performance marks.

## Runtime Numbers

Captured with:

```bash
node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333
```

Key single-run timings:

| Surface | Timing |
|---|---:|
| Cold `/reader` app shell ready | 194.4 ms |
| First contentful paint | 212.0 ms |
| Cold reader document first paint | 39.6 ms |
| Warm reader cache paint | 22.2-23.4 ms |
| Search time to first hit | 14.7 ms |
| Compare time to first result | 16.0 ms |
| Cold PDF first page rendered | 624.6 ms |
| DOCX ready | 378.5 ms |
| XLSX ready | 396.1 ms |

Full numbers are recorded in `ai_docs/performance/2026-05-20-fe-baseline-bundle.md`.

## Verification

- `python tools/create-runtime-metrics-fixture.py /tmp/docs-workbench-runtime-vault` — passed.
- `node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` — passed.
- `pnpm --filter @docs-workbench/web lint` — passed.
- `pnpm --filter @docs-workbench/web build` — passed.
- `pnpm run smoke` — passed.
- `git diff --check` — passed.

## Phase Status

Phase 0 is complete for the local synthetic gate. Phase 1 is complete with post-split runtime smoke evidence. Phase 4 may start next.

## Remaining Risk

The fixture is synthetic, not a real user vault. Rerun the same harness on a real representative vault before making user-facing performance claims or treating these numbers as production latency.
