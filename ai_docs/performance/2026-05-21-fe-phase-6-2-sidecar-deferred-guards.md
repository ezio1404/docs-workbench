# FE Phase 6.2 - Reader Sidecar Deferred Guards

Date: 2026-05-21 (Asia/Manila)
Status: Complete on lint / build / smoke / static sidecar guard / live CDP stalled-sidecar check.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
Precedent: [`./2026-05-21-fe-phase-6-1-route-preload-policy.md`](./2026-05-21-fe-phase-6-1-route-preload-policy.md).

## Scope

- In: formalize the current reader sidecar lane as deferred and nonblocking.
- In: add metrics for sidecar hydration start events.
- In: add a static guard preventing annotations/bookmarks/memory reads from moving into `ReaderRoute` or the document-open path.
- In: add a live CDP check that stalls annotations/bookmarks and proves reader content still paints.
- Out: moving provider-owned reader state into TanStack Router loaders.
- Out: migrating annotations/bookmarks/memory sidecars into Query or adding `<Await>` UI boundaries.
- Out: real-vault performance claims.

This is a Phase 6 deferred-data guard slice. Full route-loader migration remains intentionally open because the current router loader does not yet have vault/provider context.

## Implementation

The critical reader content path remains:

```text
useReaderLifecycle.openDocument()
  -> readerCache.loadDocument()
  -> activeDocument render
```

Annotations/bookmarks stay in `MarksProvider` effects, and selected-file memory stays in `AIChatProvider` only when the AI drawer is open. This preserves the existing user-facing behavior while making the nonblocking contract explicit and testable.

New telemetry:

- `sidecar_hydration_started` emits when marks start loading or revalidating.
- `sidecar_hydration_started` emits when selected-file memory starts loading from the AI drawer.
- `docsWorkbenchReaderPerf.summary()` now includes `sidecarHydrationStarted`.

New guards:

- `tools/reader-sidecar-deferred-policy-check.cjs` fails if sidecar reads move into `ReaderRoute` or `useReaderLifecycle`.
- `tools/reader-sidecar-deferred-cdp-check.cjs` pauses `/api/annotations` and `/api/bookmarks` responses through Chrome CDP and asserts the Markdown document path/content is visible before sidecars are released.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1988 modules transformed; build passed).

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `assets/index-atvHZncL.js` | initial | 718,391 B | **229,421 B** | **193,729 B** |

Initial JS delta versus Phase 6.1: +362 B raw / +55 B gzip / +126 B brotli. The slice stays below the +5 KB initial-gzip stop signal and remains 289,599 B gzip below the Phase 0 baseline of 519,020 B.

## Stalled-Sidecar Audit

Live CDP check against `/tmp/docs-workbench-runtime-vault`:

| Condition | Result |
|---|---|
| Pause `/api/annotations` and `/api/bookmarks` for `guides/markdown-with-image.md` | Passed |
| Reader path visible while target sidecars are paused | Passed |
| `Runtime Metrics Markdown` content visible while target sidecars are paused | Passed |
| Target annotations + bookmarks requests observed before release | Passed |

Paused sidecars observed:

```json
[
  { "endpoint": "annotations", "path": "README.md" },
  { "endpoint": "bookmarks", "path": "README.md" },
  { "endpoint": "annotations", "path": "guides/markdown-with-image.md" },
  { "endpoint": "bookmarks", "path": "guides/markdown-with-image.md" }
]
```

## Verification Commands Run

- `node tools/reader-sidecar-deferred-policy-check.cjs` - passed.
- `node --check tools/reader-sidecar-deferred-cdp-check.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including line caps and `tsc --noEmit`.
- `pnpm run smoke:prefetch` - passed; now runs both prefetch and sidecar-deferred static guards.
- `node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` - passed.
- `pnpm --filter @docs-workbench/web build` - passed; existing Vite large chunk warning remains.
- `pnpm run smoke` - passed.
- `git diff --check` - passed.

## Changed Files

- `apps/web/src/features/marks/MarksProvider.tsx` - emits sidecar hydration start events for marks load/revalidate.
- `apps/web/src/features/ai/AIChatProvider.tsx` - emits sidecar hydration start events for selected-file memory load.
- `apps/web/src/features/reader-cache/readerPerf.ts` - adds `sidecar_hydration_started`.
- `apps/web/src/features/reader-cache/readerPerfCollector.ts` - exposes `sidecarHydrationStarted` in the summary.
- `tools/reader-sidecar-deferred-policy-check.cjs` - static guard for the deferred sidecar boundary.
- `tools/reader-sidecar-deferred-cdp-check.cjs` - live stalled-sidecar CDP guard.
- `package.json` - `smoke:prefetch` now runs both Phase 6 static guards.
- `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md` - this closeout.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 6.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Previous closeout: [`./2026-05-21-fe-phase-6-1-route-preload-policy.md`](./2026-05-21-fe-phase-6-1-route-preload-policy.md).

## Remaining Risk

- TanStack Router loader-based deferred data is still not implemented. That should wait until the route layer has access to vault/provider context without duplicating reader cache ownership.
- Hover-prefetch hit-rate telemetry still relies on existing reader perf summary fields; no new product-level target has been claimed.
- The live CDP guard uses the synthetic mixed-format fixture. Real-vault runtime metrics remain recommended before product-level performance claims.
