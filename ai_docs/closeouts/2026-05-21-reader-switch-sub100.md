# Reader Switch Sub-100ms Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Partial

## Scope

- Implemented the reader file-switch slice for `/home/ejanton/personal/projects/finance-suite/ai_docs`.
- Kept `/api/read-bundle` and the broader TanStack cache migration out of scope.
- Optimized the perceived switch path by acknowledging requested reader intent synchronously while keeping sidecars and AI sessions off the critical path.
- Added reader-side marks prewarm so annotations and bookmarks start in parallel with the document read without becoming a blocking `Promise.all`.
- Added rendered Markdown cache warming and deferred saved-highlight painting to remove repeated markdown parsing and sidecar decoration from the measured render cost.
- Tried first-viewport Markdown mounting plus CSS containment, then reverted it because it appeared to break reader scrolling. The active reader keeps rendered Markdown cache warming and deferred highlight painting.
- Adjusted cached intent prefetch so a cached document hover/focus can start the freshness check before click, avoiding a duplicate click-window `/api/read` revalidation when the user opens the same document from cache.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - requested-path state, optimistic reader chrome/URL preview, stale-response guards, parallel marks prewarm, cached intent prefetch handoff, and load-failure rollback.
- `apps/web/src/components/ReaderWorkspace.tsx` - requested header document support, disabled reader actions while a new file is opening, rendered Markdown cache use, and deferred highlight repainting. The progressive Markdown mount experiment was reverted.
- `apps/web/src/components/AIChatProvider.tsx` - skips `/api/ai/sessions` refreshes while the drawer is closed.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` - short SWR freshness cooldown for read and marks revalidation, plus cached intent prefetch revalidation to keep duplicate click-window `304` reads out of the switch path.
- `apps/web/src/features/reader-cache/renderedMarkdownCache.ts` - rendered Markdown HTML cache keyed by document content and render context.
- `apps/web/src/features/reader-cache/readerPerf*.ts` - reader runtime timing for markdown render/cache and highlight paint.
- `apps/web/src/features/url-state/useUrlSync.ts` - optional guard against stale URL-sync effects overwriting the requested reader URL.
- `apps/api/docs_workbench_api/*.py` - reader `Server-Timing` granularity and shared cached `doc_sha` for sidecar resources.
- `tools/reader-file-switch-measure.cjs` - CDP request timing, `Server-Timing`, critical path splits, URL/header mutation observation, reader paint/render timing, root-only mode, and no-prefetch mode.
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.*` - latest live measurement source of truth.
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.*` - root-file click latency measurement requested for the finance-suite `ai_docs` fixture.

## Verification

- `node --check tools/reader-file-switch-measure.cjs` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed.
- `uv run pytest apps/api/tests/test_annotations.py apps/api/tests/test_bookmarks.py apps/api/tests/test_assets_api.py` - passed, 14 tests.
- `git diff --check` - passed.
- `node tools/reader-file-switch-measure.cjs --url http://127.0.0.1:5173/reader --cdp http://127.0.0.1:9333 --fixture /home/ejanton/personal/projects/finance-suite/ai_docs --sample 14 --delay-ms 200 --output-json ai_docs/performance/2026-05-21-reader-file-switch-measurement.json --output-md ai_docs/performance/2026-05-21-reader-file-switch-measurement.md` - passed ack, URL, commit, backend, markdown render, and highlight gates; strict document paint remains above 100 ms with 202.7 ms p95.
- `node tools/reader-file-switch-measure.cjs --url http://127.0.0.1:5173/reader --cdp http://127.0.0.1:9333 --fixture /home/ejanton/personal/projects/finance-suite/ai_docs --sample 10 --delay-ms 200 --root-only --output-json ai_docs/performance/2026-05-21-reader-root-file-click-latency.json --output-md ai_docs/performance/2026-05-21-reader-root-file-click-latency.md` - passed commit/backend gates; 10 requested, 4 root files available/measured; document paint still has a 187 ms p95 headless-frame outlier while markdown render/cache is 2.8 ms p95 and highlight paint is 1.7 ms p95.

## Source Of Truth

- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`
- `ai_docs/performance/2026-05-21-reader-file-switch-measurement.json`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.json`

## Remaining Risk

- Root-file document commit passes the sub-100ms target, but document paint still has intermittent headless-frame outliers; latest root-only paint p95 is 187 ms and latest 14-switch paint p95 is 202.7 ms.
- The optimistic reader chrome uses targeted DOM/history mutation before React reconciliation; rollback now restores the last committed document on non-stale read failures.
- Markdown render/cache and highlight paint are no longer the measured bottleneck; latest p95 values are about 3 ms and under 2 ms respectively.
- The root-file-only latency run requested 10 files, but `/home/ejanton/personal/projects/finance-suite/ai_docs` currently has only 4 root-level files.
- The first-viewport Markdown/CSS containment experiment was reverted after a scrolling regression report, so the latest paint metrics are retained as experimental evidence rather than active-code proof.
