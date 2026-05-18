# Reader Performance - Phase 6 Measurement Handoff

Date: 2026-05-16
Status: Phase 6 shipped; `/api/read-bundle` remains gated pending collected data.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-5-handoff.md`](./2026-05-16-reader-performance-phase-5-handoff.md)

## What This Session Shipped

Phase 6 adds a browser-local measurement collector for the reader performance
track. Phase 4 emitted raw `reader-perf` events; this phase makes those events
usable for the `/api/read-bundle` gate.

### Frontend changes

- `apps/web/src/features/reader-cache/readerPerf.ts`
  - Exports `ReaderPerfEvent` so emitted event payloads have a concrete type.
- `apps/web/src/features/reader-cache/readerPerfCollector.ts`
  - New browser-local collector installed at app startup.
  - Stores the most recent 1,000 `reader-perf` events in localStorage under
    `docs-workbench.reader-perf.v1`.
  - Exposes `window.docsWorkbenchReaderPerf` with:
    - `summary()`
    - `snapshot()`
    - `exportJson()`
    - `clear()`
  - Calculates p50/p95/max/count for:
    - all `click_to_document_paint_ms`
    - cold document first paint (`reason: "read"`)
    - warm cache document paint (`reason: "cache"`)
    - SWR document repaint (`reason: "swr"`)
    - marks hydration
  - Calculates prefetch hit/cancel/waste counts and waste rate.
  - Counts SWR `304`/changed responses through `swr_not_modified` and
    `swr_revalidated`.
- `apps/web/src/main.tsx`
  - Installs the collector before React renders so early reader events are not
    missed.

## How To Use The Measurement Gate

1. Open the app in a browser.
2. Scan a representative local vault.
3. Clear the current sample:

```js
window.docsWorkbenchReaderPerf.clear()
```

4. Open a representative set of documents through normal reader workflows:
   tree clicks, tab switches, pagination, and search result opens.
5. Inspect the summary:

```js
window.docsWorkbenchReaderPerf.summary()
```

6. Use this field for the bundle gate:

```js
window.docsWorkbenchReaderPerf.summary().measurements.coldDocumentFirstPaint.p95
```

If cold document first paint p95 is still greater than 250 ms on a
representative local vault after bounded prefetch and SWR, then `/api/read-bundle`
can move to ADR plus implementation. If p95 is under the target, keep the
bundle deferred and document the measured result.

## What Phase 6 Did NOT Do

- No `/api/read-bundle`.
- No backend metrics endpoint.
- No persisted server-side metrics store.
- No Playwright measurement run.
- No visible product UI for metrics.

## Open Questions / Risks

- **LocalStorage is browser-local.** It is good enough for local measurement and
  export, not team-wide telemetry.
- **Cold-open classification is event-based.** `reason: "read"` represents a
  non-cache document paint; it can include an in-flight prefetch reuse. Use
  `prefetch_hit` counts beside p95 when interpreting results.
- **Sample quality matters.** A single tiny vault or one repeated document does
  not justify a bundle decision.

## Verification

- `pnpm --dir apps/web run lint` - passed (`tsc --noEmit`).
- `pnpm run lint` - passed (`turbo run lint`; web TypeScript + API py_compile).
- `pnpm run smoke` - passed (API app import + web production build). Vite reported the existing large chunk warning.
