# The second document

Back to [the start](start.md).

## Code

Hover the block for a copy button.

```js
const view = document.querySelector("doc-view");
view.doc = { path: "notes/today.md", content: markdown };
view.addEventListener("doclink", (event) => open(event.detail.path));
```

## Numbered steps

1. First
2. Second
   - with a detail
3. Third

Titles can also be underlined
-----------------------------

The outline lists this heading too, because it is read from the page itself.

> ## Even one inside a quote

#### A small heading

The end.
