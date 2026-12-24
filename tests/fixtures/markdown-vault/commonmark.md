# CommonMark Basics

This fixture keeps to broadly portable Markdown syntax: headings, paragraphs,
lists, blockquotes, inline code, fenced code, and relative links.

## Relative Navigation

Return to the [vanilla README](./README.md) or open the
[Obsidian fixture](./test1.md).

## Ordered List

1. Scan the folder.
2. Open this document.
3. Confirm the outline lists the headings.
4. Follow a relative Markdown link.

## Blockquote

> This is a normal blockquote. It is not an Obsidian callout because it does not
> use the `[!type]` marker.

## Code Fence

```text
# This heading-like line is inside a code fence.
[[This wikilink-like text is also inside a code fence.]]
```

The parser should ignore fenced content for heading and Obsidian detection.
