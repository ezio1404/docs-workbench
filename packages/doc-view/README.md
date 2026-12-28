# doc-view

`<doc-view>` shows a Markdown document with highlights, on any page: plain HTML, Svelte, Vue or React.
It uses the same renderer, highlight code and styles as the Docs Workbench Reader, imported from `apps/web/src`, so there is no second copy.

It needs no server and no framework. It does not load, save or search anything; the page around it does that.

## Run it

From the repo root:

| Command | Does |
|---|---|
| `pnpm --dir packages/doc-view sample` | Opens the sample at http://127.0.0.1:5190 |
| `pnpm --dir packages/doc-view build` | Writes `dist/doc-view.js` and `dist/doc-view.css` |
| `pnpm --dir packages/doc-view check` | Builds, then tests in a real browser: all four frameworks, and the built file on a page with clashing styles |
| `pnpm --dir packages/doc-view lint` | Type check |

`check` uses the newest headless Chromium that Playwright has downloaded, or the one in `CHROME_PATH`.

## Use it

Copy the two built files, then:

```html
<link rel="stylesheet" href="doc-view.css" />
<script src="doc-view.js"></script>
<doc-view id="view"></doc-view>
<script>
  const view = document.getElementById("view");
  view.doc = { path: "notes/today.md", content: "# Today" };
  view.addEventListener("doclink", (event) => console.log(event.detail.path));
</script>
```

In a framework, import both files once and use the tag. Working examples:
[plain](sample/hosts/Plain.ts), [Svelte](sample/hosts/SvelteHost.svelte), [Vue](sample/hosts/VueHost.vue), [React](sample/hosts/ReactHost.tsx).
Vue needs `isCustomElement` for `doc-view` ([vite.config.js](vite.config.js)). React needs version 19 and, for TypeScript, the type declaration at the end of its example.

### Properties

| Property | Value |
|---|---|
| `doc` | `{ path, content, documents?, assets? }`. `documents` is the list of paths that exist, used to resolve links. `assets` maps an image path to its address |
| `annotations` | Highlights to draw: `{ id, selected_text, start_offset, end_offset, ... }`. A `docselect` result plus an `id` works |
| `activeMark` | The id of the highlight to emphasise, or `null` |
| `theme` | `"light"` or `"dark"`. Also an attribute |

Set a new object to change something; editing the old one is not noticed.

### Events

| Event | `detail` |
|---|---|
| `docrender` | `{ outline, missing }`. `missing` lists highlights whose text is no longer in the document |
| `doclink` | `{ path, heading }`. The page decides what opening means |
| `docimage` | `{ src, path, alt }`. Opens a new tab unless you call `preventDefault()` |
| `docselect` | The selected text and its position, or `null` |
| `docmark` | `{ id }` of the clicked highlight |

Methods: `scrollToHeading(slug)` and `scrollToMark(id)`.

## Limits

- Mermaid diagrams show as code. The drawing code is still inside a React hook file in the app.
- `dist` has no type files yet, so TypeScript projects outside this repo get no types.
- It is private to this repo: not on npm.
- The renderer still lives in `apps/web/src`. A change there changes this element too; run `check` after one.
