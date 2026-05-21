# Implementation Quality Roadmap Start Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Partial

## Scope

- Started the Priority 1 dimension-roadmap execution for §7 Implementation
  quality.
- Split oversized reader, view-only reader, compare, AI chat, and reader cache
  files into focused modules.
- Added a component file line-count gate to the web lint command.
- Updated the roadmap status to `In progress` without checking off phase
  boxes, because the completion protocol still requires accepted closeout
  evidence before `[x]`.

## Changed Files

- `apps/web/src/components/ReaderWorkspace.tsx` - reduced to stable exports for
  reader surfaces and types.
- `apps/web/src/components/reader/*` - added reader document, selection menu,
  outline, pagination, metadata, and marks-panel modules.
- `apps/web/src/components/ViewOnlyReaders.tsx` - reduced to stable exports for
  view-only readers.
- `apps/web/src/components/view-only/*` - split PDF, DOCX, spreadsheet, HTML,
  shell, and preview helpers.
- `apps/web/src/components/CompareWorkspace.tsx` and
  `apps/web/src/components/compare/*` - split compare export, limit input, and
  result rendering.
- `apps/web/src/components/AIChatProvider.tsx` and `apps/web/src/features/ai/*`
  - moved chat state types and reducer/formatters out of the provider.
- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx` and
  `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` - separated
  React context from the cache store implementation.
- `tools/check-web-file-lines.cjs` and `apps/web/package.json` - added the
  component line-count lint gate.
- `TODO.md` and `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - marked
  Priority 1 / Quality-1 through Quality-3 as started, not complete.

## Verification

- `pnpm --dir apps/web run lint` - passed; includes the new component
  500-line gate and `tsc --noEmit`.
- `pnpm --dir apps/web run build` - passed; existing Vite large-chunk warning
  remains.
- `wc -l apps/web/src/components/*.tsx apps/web/src/components/**/*.tsx` -
  confirmed component files are under 500 lines after the split.
- `rg -n "useEffect\\(" apps/web/src/components apps/web/src/features` -
  recorded the remaining effect inventory for Quality-3 follow-up.

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` remains the dimension
  roadmap and phase-status source of truth.
- `docs/3-dev/ai-documentation-policy.md` remains the acceptance gate for
  checking any phase row complete.

## Remaining Risk

- Quality-4 is not started; typed-client replacement is still pending.
- `ReaderResourceCacheStore` is still large, though it is no longer mixed with
  React context.
- `AIChatProvider.tsx` still owns several lifecycle effects; the Quality-3
  effect audit is inventoried but not complete.
- Browser smoke was not run in this pass.
