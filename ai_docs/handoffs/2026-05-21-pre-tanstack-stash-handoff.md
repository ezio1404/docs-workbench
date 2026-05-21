# Handoff: Pre-TanStack Stash Snapshot

Date: 2026-05-21 (Asia/Manila)
Status: Ready for stash

## Purpose

This handoff documents the current dirty worktree before the TanStack Query
work begins. The current changes are mostly a reader file-switch performance
slice plus follow-up documentation. They should be stashed together if the next
session needs a clean tree for TanStack work.

Suggested stash command:

```bash
git stash push --include-untracked -m "reader-switch-sub100-and-cache-docs-pre-tanstack"
```

## Worktree Snapshot

Captured from `git status --short` before this handoff was added.

Tracked modified files:

- `apps/api/docs_workbench_api/ai_memory.py`
- `apps/api/docs_workbench_api/annotations.py`
- `apps/api/docs_workbench_api/bookmarks.py`
- `apps/api/docs_workbench_api/main.py`
- `apps/web/src/app/AppShell.tsx`
- `apps/web/src/components/AIChatProvider.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/features/marks/MarksProvider.tsx`
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
- `apps/web/src/features/reader-cache/readerPerf.ts`
- `apps/web/src/features/reader-cache/readerPerfCollector.ts`
- `apps/web/src/features/url-state/useUrlSync.ts`
- `docs/context/current.md`

Untracked source/docs/tool files:

- `apps/api/docs_workbench_api/reader_doc_sha.py`
- `apps/web/src/features/reader-cache/renderedMarkdownCache.ts`
- `tools/reader-file-switch-measure.cjs`
- `ai_docs/closeouts/2026-05-21-reader-switch-sub100.md`
- `ai_docs/closeouts/2026-05-21-postgres-cache-discussion.md`
- `ai_docs/discussions/postgres-durable-cache-queue-graphql.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.json`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.json`

Untracked image artifacts:

- `additional context.png`
- `perofmance devtools.png`
- `prefetch.png`

## Change Groups

### 1. Reader Intent And Commit Path

`apps/web/src/app/AppShell.tsx` now treats a clicked reader path as a pending
intent before the document read fully resolves.

Key behavior:

- `selectedPath` can be the pending path or committed active document.
- reader tabs, source tree active state, library active state, URL state, and
  persisted workspace snapshot use the pending path while a document is
  opening.
- `previewRequestedReaderPath(...)` updates reader chrome, active tree row, and
  URL immediately.
- `rollbackRequestedReaderPath(...)` restores the committed reader path on
  non-stale open failure.
- stale read responses still emit `stale_response_ignored` and do not replace
  newer reader intent.
- actions in `ReaderPage` are disabled while a different file is opening.

Product intent: clicking a file should acknowledge the file choice immediately
instead of waiting on document read, sidecar hydration, or React reconciliation.

### 2. Reader Marks And Sidecars

`apps/web/src/features/marks/MarksProvider.tsx` changes mark loading so
annotations/bookmarks no longer compete with the first visible reader commit.

Key behavior:

- marks state clears on load start.
- hydration starts after the next paint.
- cached marks can render immediately and then revalidate.
- settled marks dispatch after paint.
- marks request cleanup releases in-flight refs.
- `AppShell` starts an early marks load for the requested document through
  `ACTIVE_READER_MARKS_REFERRER`.

Backend sidecar changes:

- `apps/api/docs_workbench_api/annotations.py` and
  `apps/api/docs_workbench_api/bookmarks.py` accept optional timing collectors.
- sidecar read, JSON parse, and source `doc_sha` timing are included in
  `Server-Timing`.
- `apps/api/docs_workbench_api/reader_doc_sha.py` centralizes a bounded
  mtime/size keyed SHA-256 cache used by annotations, bookmarks, and AI memory.

### 3. Rendered Markdown And Highlight Timing

`apps/web/src/features/reader-cache/renderedMarkdownCache.ts` adds a bounded
rendered Markdown HTML cache.

`apps/web/src/components/ReaderWorkspace.tsx` now:

- resolves rendered Markdown through the cache,
- commits rendered Markdown cache entries after render,
- emits `markdown_render_ms` and `markdown_render_cache_hit`,
- defers saved-highlight painting to after the next frame,
- emits `highlight_paint_ms`,
- keeps the first-viewport Markdown/CSS containment experiment out of the
  active code after a scrolling regression report.

`apps/web/src/app/AppShell.tsx` warms rendered Markdown during prefetch and
cached document intent.

### 4. Reader Cache, Prefetch, And Revalidation

`apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` adds:

- `REVALIDATION_FRESHNESS_COOLDOWN_MS = 1500`,
- `peekDocument(...)`,
- `onLoaded` support for document prefetch jobs,
- freshness tracking for document, annotations, and bookmarks,
- cached intent-prefetch behavior that marks a cached document as a prefetch
  hit and starts background revalidation,
- cache/freshness cleanup on marks clear, full clear, and path invalidation.

The intended effect is to avoid duplicate click-window `304` reads when hover
or focus already revalidated the cached document shortly before click.

### 5. Backend Timing And ETag Detail

`apps/api/docs_workbench_api/main.py` adds granular server timing helpers:

- `elapsed_ms(...)`
- `timing_header(...)`
- `set_reader_server_timing(...)`

Reader resource endpoints now emit sub-timings:

- `read_etag`
- `read_parse`
- `annotations_etag`
- `annotations_sidecar`
- `annotations_parse`
- `annotations_doc_sha`
- `bookmarks_*`
- `ai_memory_*`

`/api/fingerprint` and `/api/ai/sessions` also emit `Server-Timing`.

### 6. AI Sessions Request Deferral

`apps/web/src/components/AIChatProvider.tsx` now skips AI session refresh while
the AI drawer is closed.

Product intent: file switching should not trigger `/api/ai/sessions` requests
when Ask is not visible.

### 7. URL Sync Guard

`apps/web/src/features/url-state/useUrlSync.ts` accepts an optional
`shouldSkipUpdate(nextUrl)` guard. `AppShell` uses it to prevent stale URL sync
effects from overwriting the user-requested reader path during an in-flight
open.

### 8. Measurement Harness

`tools/reader-file-switch-measure.cjs` is a CDP harness for reader switching.

It measures:

- active-row ack,
- URL update,
- reader header/document commit,
- first paint after commit,
- reader runtime document-paint when available,
- Markdown render/cache events,
- highlight paint events,
- `Server-Timing` for read, annotations, bookmarks, sessions, memory, and
  fingerprint,
- console hook-order errors.

Useful flags:

- `--sample <n>`
- `--delay-ms <ms>`
- `--root-only`
- `--no-prefetch`
- `--output-json <path>`
- `--output-md <path>`

## Documentation Artifacts

Reader performance artifacts:

- `ai_docs/closeouts/2026-05-21-reader-switch-sub100.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.json`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.json`

Postgres/cache/GraphQL discussion artifacts:

- `ai_docs/discussions/postgres-durable-cache-queue-graphql.md`
- `ai_docs/closeouts/2026-05-21-postgres-cache-discussion.md`

Living context update:

- `docs/context/current.md` now points to the reader file-switch measurement
  docs and records that cached intent prefetch starts freshness checks before
  click.

## Verification Already Recorded

From `ai_docs/closeouts/2026-05-21-reader-switch-sub100.md`:

- `node --check tools/reader-file-switch-measure.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `uv run pytest apps/api/tests/test_annotations.py apps/api/tests/test_bookmarks.py apps/api/tests/test_assets_api.py` - passed, 14 tests.
- `git diff --check` - passed.
- 14-switch CDP measurement passed ack, URL, commit, backend, markdown render,
  and highlight gates; strict document paint remained above 100 ms at 202.7 ms
  p95.
- Root-only CDP measurement passed commit/backend gates; 10 requested, 4 root
  files available/measured; document paint remained above 100 ms at 187 ms p95.

Additional check while creating this handoff:

- `git diff --check` - passed.

## Known Risks

- The work is partial: the critical click/commit path is under target, but
  strict document paint still has intermittent headless-frame outliers.
- `previewRequestedReaderPath(...)` uses targeted DOM and history mutation
  before React reconciliation. Rollback exists for non-stale read failures, but
  this is the riskiest part of the current patch.
- The first-viewport Markdown/CSS containment experiment is intentionally not in
  active code because it appeared to break scrolling.
- The root-file measurement requested 10 files, but only 4 root files existed
  in the finance-suite fixture.
- Several files touched here are the same files a TanStack Query migration is
  likely to modify: `AppShell.tsx`,
  `ReaderResourceCacheProvider.tsx`, `MarksProvider.tsx`,
  `AIChatProvider.tsx`, and `useUrlSync.ts`.

## TanStack Integration Notes

When applying TanStack work after this stash, preserve these semantics if this
stash is later reapplied:

- Do not block reader click acknowledgement on `useQuery` completion.
- Keep latest-wins guards for reader opens.
- Keep document content as the critical path and marks/memory as optional
  hydration.
- Keep cached reader opens painting immediately, with freshness checked in the
  background.
- Keep `/api/ai/sessions` out of the file-switch path while the drawer is
  closed.
- Keep `Server-Timing` visible for read, sidecars, fingerprint, and sessions so
  future performance work can distinguish backend cost from render cost.

