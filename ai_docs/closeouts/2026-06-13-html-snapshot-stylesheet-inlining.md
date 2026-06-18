# HTML Snapshot Stylesheet Inlining Closeout

Date: 2026-06-13 (Asia/Manila)
Status: Complete

## Scope

- Fixed view-only HTML page snapshots rendering unstyled in the Reader. The
  capture tool downloads each page's CSS into `assets/style-00N.css` and records
  the original-href -> local-path mapping in a sibling `stylesheets.index.json`,
  but leaves `page.html`'s `<link>` tags pointing at the original site URLs
  (site-absolute like `/media/css/...` or remote `https://...`). The reader
  resolved those to non-existent vault paths and dropped every stylesheet.
- Chosen fix (owner decision): reader-side — the reader now consults the sidecar
  mapping; the archived `page.html` files are left byte-for-byte untouched.
  Alternatives (rewrite the 10 archived `page.html` files; fix the upstream
  capture tool) were declined to keep the archive faithful and generalize to
  future snapshots.
- Also dropped CSP-blocked `@font-face` rules and `sourceMappingURL` comments
  during CSS inlining so the now-inlined stylesheets stop logging benign
  `font-src 'none'` / `connect-src 'none'` console violations. Rendering-neutral
  (those fonts were already CSP-blocked).
- Left the Reader read-only invariant and the strict HTML-preview CSP unchanged.

## Changed Files

- `apps/api/docs_workbench_api/models.py` - `HtmlStylesheetAsset` /
  `HtmlStylesheetMapResult`.
- `apps/api/docs_workbench_api/vault.py` - `html_stylesheet_map()` (vault-safe,
  BOM-tolerant read of the sibling `stylesheets.index.json`; downloaded `.css`
  entries only) + `json` import.
- `apps/api/docs_workbench_api/main.py` - `GET /api/html-stylesheets` + imports.
- `apps/api/tests/test_assets_api.py` - mapping, BOM, status/extension filter,
  and empty-when-no-sidecar test.
- `apps/web/src/lib/generated/api-types.ts` - regenerated against the API.
- `apps/web/src/lib/api.ts` - `getHtmlStylesheetMap()` + result types.
- `apps/web/src/components/view-only/htmlPreview.ts` - prefer the sidecar map
  when inlining stylesheets; strip blocked `@font-face` rules and sourcemap
  comments.
- `ai_docs/closeouts/2026-06-13-html-snapshot-stylesheet-inlining.md` - this note.

## Verification

- API: full suite `399 passed` (incl. the new test). Live curl confirmed the
  endpoint returns the 3 mappings for the postgresql snapshot, empty for a doc
  without a sidecar, and that the mapped `assets/style-002.css` serves
  `200 text/css`.
- Web: `pnpm --dir apps/web lint` (line caps + `tsc --noEmit`) green.
- Live (headless Chromium via CDP, the actual reported reader URL): all 3
  stylesheets inlined as `<style data-source>`, `remainingUnresolvedLinks: 0`,
  the site font (`Open Sans`) applied, and after the cleanup `0 @font-face` /
  `0 sourceMappingURL` left with a clean console (only an unrelated
  router-devtools deprecation warning). Screenshots under `/tmp/dw-cdp*`.

## Source of Truth

- Reader HTML preview pipeline: `apps/web/src/components/view-only/htmlPreview.ts`
  + `HtmlViewer.tsx`, fed by `GET /api/html-stylesheets`
  (`vault.html_stylesheet_map`).
- Snapshot sidecar contract: the capture tool's `stylesheets.index.json`
  (`{href, resolved_url, local_path, status}` entries).

## Remaining Risk

- The reader couples to the `stylesheets.index.json` filename/shape. If the
  capture tool changes that sidecar, update `vault.html_stylesheet_map`.
- Upstream root cause unfixed: the capture tool (not in this repo) still writes
  un-rewritten `<link href>`. The reader compensates; a future tool-side fix
  (rewrite hrefs to local assets at capture) would let the reader drop the
  sidecar dependency.
- Icon-font glyphs (e.g. FontAwesome) still do not render — the font files are
  remote and blocked by the preview CSP (`font-src 'none'`), which is the
  intended no-remote-resources posture; only the console noise was removed.
