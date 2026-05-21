# Bug: Reader Route Loader URL Churn

Date: 2026-05-21
Status: Fixed
Severity: High

## Observed

After the first `ReaderRoute` loader migration, highlight selection, annotation
focus, bookmark focus, file switching, and internal markdown links could feel
delayed or fail to complete reliably.

## Expected

Reader interactions that only change local reader URL state should not retrigger
route loader work. Annotation/bookmark/highlight/heading/search-hit URL updates
should stay in the mounted reader UI lane, while a real document path change
should still run the reader route loader once for the new path.

## Impact

The affected surface is the Reader page: text highlighting, annotation creation,
bookmark creation, saved-mark focus, internal markdown links, and perceived file
switch latency.

## Evidence

- `apps/web/src/features/url-state/useReaderUrlOwnership.ts` writes compact
  reader params for annotation, bookmark, heading, panel, query, and search-hit
  state.
- The initial loader slice used full compact search as loader deps, so all of
  those reader URL changes were eligible to retrigger loader work.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` keeps selection
  menus, native selection handling, saved-mark focus, and markdown link clicks
  inside the mounted reader surface, so route loader churn can interrupt fragile
  interaction state even when sidecar fetch ownership is unchanged.

## Fix

- `apps/web/src/routes/readerRouteLoader.ts` now exports
  `readerRouteLoaderDeps()` and returns only the resolved reader document path.
- `apps/web/src/routes/router.tsx` now uses `loaderDeps:
  readerRouteLoaderDeps`, so `an`, `bm`, `h`, `r`, `q`, and `sh` changes do not
  rerun the route loader.
- `tools/router-context-seam-policy-check.cjs` now guards the narrowed deps
  helper body so future route-loader work does not drift back to full-search
  deps.
- `apps/web/src/features/reader/markdownClick.ts` now activates Reader through
  the route-aware workspace page activator. Internal markdown links clicked from
  Compare/Search/Ask-rendered markdown can no longer update reader state while
  leaving the browser route on the old workspace page.
- The CDP fixture scanners now use a dev-only `scanPath()` test hook instead of
  relying on synthesized controlled-input events during auto-restore.

## Verification

- `pnpm --filter @docs-workbench/web lint` — passed.
- `pnpm --filter @docs-workbench/web build` — passed.
- `pnpm run smoke` — passed.
- `pnpm run smoke:prefetch` — passed.
- `node tools/router-context-seam-policy-check.cjs` — passed.
- `node tools/reader-sidecar-deferred-policy-check.cjs` — passed.
- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed.
- `node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed.
- `node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed.
- `node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault` — passed.
- `node /tmp/docs-workbench-reader-interactions-check.mjs` — passed; created an annotation, created a bookmark, and opened an internal markdown link on a temporary fixture.
- `FIXTURE_PATH=/tmp/docs-workbench-link-fixture-clean node /tmp/docs-workbench-reader-interactions-check.mjs` — passed; clean fixture created an annotation, created a bookmark, and opened an internal markdown link at `/reader?d=notes%2Ftarget.md&h=clean-target-heading`.

## Next Action

No immediate follow-up is required for this regression. Future route-loader
slices should keep loader deps scoped to the minimum state each loader actually
uses.
