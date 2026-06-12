# Phase 6 Status And Regression Guards

Date: 2026-05-21 (Asia/Manila)
Status: Phase 6 closed; regression guard note added after reader interaction reports.

Source of truth:

- Long-form handoff: `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`.
- Codex handoff checkpoint: `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-21.md`.
- Latest Phase 6 closeout:
  `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`.
- Current bug note:
  `ai_docs/bugs/2026-05-21-reader-highlight-maximum-update-depth.md`.
- Provider fix closeout:
  `ai_docs/closeouts/2026-05-21-workspace-provider-render-loop-fix.md`.
- Provider case study:
  `ai_docs/case-studies/2026-05-21-workspace-provider-render-loop-case-study.md`.

## What Is Done

- Phase 6.1 route preload policy is complete. Route chunk preload and
  text-only body prefetch are guarded, and view-only hover/focus should not call
  `/api/read`.
- Phase 6.2 sidecar-deferred guards are complete. Reader document text remains
  the critical path; annotations/bookmarks stay in `MarksProvider`, selected
  file memory remains drawer-open only, and route/useReaderLifecycle code must
  not directly fetch sidecars.
- Phase 6.3 hover-prefetch hit-rate proof is complete. The synthetic-vault CDP
  gate recorded a 1.0 hover-prefetch hit rate against the Phase 6 acceptance
  threshold.
- The router-context seam is complete. The app has a singleton QueryClient,
  router context receives that client plus `getActiveVaultId()`, and the
  reader-cache singleton is available to non-React route code.
- The first ReaderRoute loader slice is complete. `ReaderRoute` declares a
  loader, depends only on the resolved reader document path, and seeds Query
  only from cached sidecar peeks. Search, Compare, and Ask remain guarded
  against loaders.
- The sidecar Query consumer migration is complete. `MarksProvider` and
  `AIChatProvider` read loader-seeded sidecar Query keys when present while
  preserving provider-owned sidecar fetch/revalidation, and reader-cache
  invalidation clears mirrored sidecar Query keys.
- The same-day ReaderRoute loader URL churn regression is documented as fixed in
  `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.
- Reader selection actions were restored separately:
  `apps/web/src/components/reader/ReaderDocumentSurface.tsx` keeps normal
  selection passive and opens selected-text or saved-mark actions from
  right-click.
- Compare was restored after a temporary disable attempt, and the current
  working tree makes Compare default empty unless an explicit compare URL or
  user selection provides sources.
- The workspace-provider render-loop fix has been recorded separately. It
  stabilizes workspace context actions and reducer no-ops, but the full reader
  annotation/bookmark creation path still needs post-fix smoke before the reader
  bug is closed.

## Current Open Issue

The reader highlight/bookmark/annotation failure reported after the selection
fix is now tracked as:

`ai_docs/bugs/2026-05-21-reader-highlight-maximum-update-depth.md`.

The reported stack points at `WorkspaceProvider.tsx` and
`useAiWorkspaceBinding.ts`, not only at the reader surface. Treat it as a
workspace provider/effect feedback-loop issue. The provider-level fix is
documented, but this phase note does not claim the full reader mark-create
workflow is fixed until that path is smoke-tested with no console error.

## What To Guard Next

- Do not reopen Phase 6 for broad work. Add follow-up slices only when they
  have a narrow scope, a clear owner, and a closeout.
- Keep ReaderRoute loader deps path-scoped. Annotation, bookmark, heading,
  search-hit, reader-panel, and query params are mounted-reader UI state and
  should not rerun the route loader. The current guard is
  `readerRouteLoaderDeps()` returning only `{ path }`, plus
  `tools/router-context-seam-policy-check.cjs` forbidding full-search deps and
  loaders on the other workspace routes.
- Keep sidecar fetch ownership in providers. Loader cache peeks and mounted
  provider Query reads are allowed; direct sidecar fetches in routes are not.
- Keep Compare empty by default. Scan restore and active-reader focus should not
  auto-seed Compare; explicit Compare URLs and explicit source/file selection
  are the allowed entry points.
- Treat effects that call provider setters as regression-sensitive. Use stable
  scalar dependency keys, stable provider callbacks, and reducer no-op returns.
- Add console-error observation to reader smoke when closing interaction bugs.
  The relevant failure signature is `Maximum update depth exceeded`.

## Recommended Acceptance For The Highlight Loop Closure

- Open a text-capable reader document.
- Drag-select text and confirm no menu opens on left-button selection alone.
- Right-click selected text and confirm comment, bookmark, search, and ask
  actions are available.
- Save an annotation and a bookmark.
- Right-click a saved annotation/bookmark mark and confirm saved-mark actions
  open.
- Confirm the browser console has no `Maximum update depth exceeded` entry.
- Confirm the Compare tab stays empty after normal scan/file selection unless an
  explicit Compare URL or user Compare selection is used.
- Do not mark BE/DB work started; `BE-PLAN.md` and `DB-PLAN.md` remain
  untouched planning tracks.

## Verification State

- Earlier reader selection closeout passed lint, repo smoke, and a fresh-fixture
  CDP reader interaction smoke.
- The maximum-update-depth issue is not closed by this documentation pass.
- `pnpm --filter @docs-workbench/web lint` passed after the current docs and
  Compare default-empty working-tree changes.
- New committed tests were not created.
