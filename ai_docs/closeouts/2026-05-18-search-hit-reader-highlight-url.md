# Search Hit Reader Highlight URL Closeout

Date: 2026-05-18 (Asia/Manila)
Status: Complete

## Scope

- Kept a clicked search result highlighted after opening it in the reader.
- Added a compact reader URL state for active search hits: `q` carries the
  search query and `sh` carries the hit line, match kind, and highlight index.
- Used a high-contrast orange/yellow search-hit color that is separate from
  saved annotation and bookmark styling.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - tracks the active search hit, restores it
  from URL state, reruns search only when needed for deep-link restoration, and
  passes the active hit into the reader.
- `apps/web/src/lib/urlState.ts` - parses and writes compact `sh` search-hit
  URL params while preserving the existing URL text budget.
- `apps/web/src/components/reader/readerMarks.ts` - adds a reader search
  highlight kind that resolves by rendered text/context instead of trusting
  Markdown source offsets.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` and
  `apps/web/src/components/reader/ReaderPage.tsx` - pass active search
  highlights through the reader mark layer.
- `apps/web/src/components/SearchWorkspace.tsx` and `apps/web/src/index.css` -
  use the high-contrast orange/yellow search-highlight treatment.

## Verification

- `curl -fsS http://127.0.0.1:8787/docs` - passed; API server is live.
- `curl -fsS http://127.0.0.1:5173` - passed; web dev server is live.
- `pnpm --dir apps/web run lint` - passed; includes component line-limit check
  and `tsc --noEmit`.
- `pnpm --dir apps/web run smoke` - passed; existing Vite large-chunk warning
  remains.
- Playwright MCP browser smoke - blocked because `chrome-for-testing` is not
  installed; app availability was verified separately by HTTP.

## Source Of Truth

- `apps/web/src/lib/urlState.ts` is the compact URL contract.
- `apps/web/src/components/reader/readerMarks.ts` is the reader highlight paint
  contract.
- `docs/3-dev/ai-documentation-policy.md` remains the closeout policy.

## Remaining Risk

- Interactive browser verification still needs a working Playwright MCP browser
  runtime or CDP fallback.
