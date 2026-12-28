# `<doc-view>` element and sample closeout

Date: 2026-12-27 (Asia/Manila)
Status: Working, not committed. No file under `apps/` changed.

## Scope

The owner asked for a sample rendering that is not throwaway, to follow the
[framework-free stack discussion](../discussions/2026-12-27-framework-free-stack-and-reuse.md).
The result is a package that can be kept: one element, a sample page that hosts
it four ways, and a browser check. Usage is in
[`packages/doc-view/README.md`](../../packages/doc-view/README.md).

## Changed files

| File | What |
|---|---|
| `packages/doc-view/src/` | The element and a small style reset. The renderer and highlight code are imported from `apps/web/src` |
| `packages/doc-view/document-css.js` | Builds the element's styles from the app's `index.css`, limited to `doc-view`. The build fails if the app's colour tables are missing |
| `packages/doc-view/sample/` | The sample page and its plain, Svelte, Vue and React hosts |
| `packages/doc-view/check.mjs`, `check/` | The browser check |
| `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `Dockerfile` | The new workspace package. The image build copies its `package.json` so the locked install still matches |
| `DECISIONS.md`, `.agents/rules/overall-architecture/RULE.md` | The new top-level folder |

## Verification

- `packages/doc-view`: type check and `check` pass.
- The web app still passes lint and its production build.
- The Dockerfile's locked install passes in a copy of the manifests. The full
  image was not rebuilt.
- Walkthrough with real mouse and keyboard input: select, comment, highlight,
  switch between all four frameworks, click the highlight, follow a link,
  reload. No console errors. No sideways scroll at 390 px. Screenshots are in
  the ignored `playwright/doc-view/`.

The check found two faults that were fixed: Svelte and the plain page redrew the
document on every update, which would drop the reader's selection, and a host
page's CSS could change text colour, weight, table backgrounds and code size.

## Found in the app, not fixed

- Numbered lists show no numbers in the Reader's Markdown. Tailwind's reset
  removes them and `index.css` restores them only for `.markdown-body ul` and
  the chat view. Measured on the built CSS: `list-style-type: none`, padding 0.
  `<doc-view>` sets them itself.

## Remaining

- Mermaid diagrams show as code, and `dist` has no type files.
- Not tried inside another project yet.
- The renderer still lives in `apps/web/src`. Moving it needs output tests first
  (step 0 in the discussion).
