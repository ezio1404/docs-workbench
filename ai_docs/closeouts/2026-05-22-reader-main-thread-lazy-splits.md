# Reader Main-Thread Lazy Splits Closeout - 2026-05-22

## Summary

Continued the reader performance pass after the markdown prerender work. The app now keeps more non-reader work out of the initial shell and out of hidden reader surfaces:

- Lazy-loads the AI chat drawer only when the drawer is opened or existing chat state needs to stay visible.
- Defers AI agents/sessions query hydration until the drawer is open or the Ask page is active.
- Lazy-loads the command palette only when it is opened.
- Lazy-loads hidden reader side-panel bodies for annotations, bookmarks, and library.
- Lazy-loads the compare right-side panel until the Compare page is active.
- Adds `lib/markdown/shared.ts` so shell-level heading, link, and copy helpers do not pull in `markdown-it`/`DOMPurify`.
- Changes intent markdown prerender to dynamically import the renderer only when prefetched document data is ready.

## Bundle Result

Production `vite build` output moved the markdown renderer into its own chunk and reduced the main app chunk:

- Before this slice, after the prior markdown cache pass: `index-BRSWCKOS.js` was `705.74 kB` / `227.50 kB gzip`.
- After hidden panel and markdown shared-helper splits: main app chunk `index-Ciu1HoM9.js` is `532.35 kB` / `160.62 kB gzip`.
- Markdown renderer chunk is now separate as `index-CJzfjkbR.js` at `140.54 kB` / `59.51 kB gzip`.

This does not remove Markdown work from active reader rendering; it prevents parser/sanitizer code from being pulled into shell paths and idle prefetch setup before the renderer is actually needed.

## Verification

- `pnpm --dir apps/web run lint`
- `pnpm --dir apps/web run smoke`
- `pnpm run smoke:prefetch`
- `node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --fixture /tmp/docs-workbench-runtime-vault-md-cache`
  - Prefetch hit rate: `1.0`
  - Markdown render: cache hit, `p95 0 ms`
  - Markdown DOM commit: `p95 3.4 ms`
  - Highlight repaint: `p95 0 ms`
- `node tools/reader-rapid-click-cdp-check.cjs --url http://127.0.0.1:5173 --fixture /tmp/docs-workbench-runtime-vault-md-cache --click-count 6 --click-delay-ms 150`
  - Six rapid reader/view-only switches, zero console errors, zero hook-order errors.

## Residual Risk

The broad `tools/runtime-metrics-cdp-measure.cjs` script still failed at Search activation after these route splits. Manual CDP inspection showed the app transitions to Search after the evaluation returns; the script performs navigation and waits inside one long `Runtime.evaluate`, which now blocks the lazy route update it is waiting for. Treat that as a harness limitation for this slice, not a confirmed app regression. A future tool fix should split page activation and page assertions into separate CDP evaluations.
