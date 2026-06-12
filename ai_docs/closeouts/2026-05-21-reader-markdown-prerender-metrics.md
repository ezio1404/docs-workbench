# Reader Markdown Prerender Metrics Closeout

Date: 2026-05-21 (Asia/Manila)
Status: Complete

## Scope

- Added an idle Markdown prerender path for intent reader prefetches so cached document data can also warm sanitized Markdown HTML before reader paint.
- Split reader timing into Markdown render, Markdown DOM commit, and highlight repaint measurements while preserving the existing broad click-to-paint metric.
- Tightened reader highlight repaint work to document/highlight signature changes instead of running the layout repaint effect after every render.
- Progressive or section-based rendering stayed out of scope pending real-vault metrics.

## Changed Files

- `apps/web/src/lib/markdown/index.ts` - added render metadata, LRU cache keys, and prerender entrypoint.
- `apps/web/src/features/reader/useReaderMarkdownRender.ts` - records Markdown render and DOM commit timings.
- `apps/web/src/features/reader/useReaderPrefetch.ts` - schedules idle Markdown prerender for intent-prefetched documents.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` - dependency-driven repaint and highlight repaint timing.
- `apps/web/src/features/reader-cache/readerPerf.ts` and `readerPerfCollector.ts` - new timing event kinds and summaries.
- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` - non-consuming document cache peek for prerender.
- `tools/reader-prefetch-hit-rate-policy-check.cjs` and `reader-prefetch-hit-rate-cdp-check.cjs` - guard/report the new timing surface.

## Verification

- `pnpm --dir apps/web run lint` - passed.
- `pnpm run smoke:prefetch` - passed.
- `pnpm --dir apps/web run smoke` - passed.
- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --fixture /tmp/docs-workbench-runtime-vault-md-cache` - passed; hover prefetch hit rate 1.0 and split Markdown timings present.
- `node tools/reader-rapid-click-cdp-check.cjs --url http://127.0.0.1:5173 --fixture /tmp/docs-workbench-runtime-vault-md-cache --click-count 6 --click-delay-ms 150` - passed.

## Source Of Truth

- Runtime behavior: `apps/web/src/features/reader/useReaderPrefetch.ts`, `apps/web/src/features/reader/useReaderMarkdownRender.ts`, and `apps/web/src/components/reader/ReaderDocumentSurface.tsx`.
- Metrics summary: `apps/web/src/features/reader-cache/readerPerfCollector.ts`.

## Remaining Risk

- Annotation/bookmark selection needs a real manual smoke pass. A synthetic seeded-sidecar CDP attempt did not produce reliable mark-paint evidence, so it was not kept as a verification artifact.
