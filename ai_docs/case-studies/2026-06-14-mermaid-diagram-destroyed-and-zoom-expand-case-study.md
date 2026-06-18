---
title: Mermaid Diagram Destroyed On Scroll + Black Fill Case Study
date: 2026-06-14
status: implemented
tags:
  - docs-workbench
  - case-study
  - reader
  - mermaid
  - diagram
  - dangerously-set-inner-html
  - mutation-observer
  - svg-sanitizer
related:
  - "[[2026-05-21-workspace-provider-render-loop-case-study]]"
  - "../../apps/web/src/features/reader/useDiagramRendering.ts"
  - "../../apps/web/src/lib/markdown/index.ts"
---

# Mermaid Diagram Destroyed On Scroll + Black Fill Case Study

## Summary

The reader's Mermaid support had two user-visible failures and was missing the
interaction the diagrams needed to be usable:

1. **Black diagram.** Switching a Mermaid block to "Diagram" rendered every node
   as a solid black box with barely-readable labels, instead of the calm gray
   theme.
2. **Reverts to code on scroll.** A rendered diagram dropped back to its source
   ("Code") view as soon as the user scrolled the document.
3. **No way to inspect a diagram.** Larger flowcharts were clipped by the inline
   max-height with no zoom, pan, or full-screen view.

All three are now fixed. Diagrams render with the correct theme colors, survive
scrolling, and have inline zoom plus an Expand modal with zoom, wheel-zoom, and
drag-to-pan.

## Product Context

Mermaid diagrams live inside Markdown notes (` ```mermaid ` fences). The reader
renders Markdown to an HTML string and mounts it with
`dangerouslySetInnerHTML` on the `.markdown-body` article. The Mermaid SVG is
**not** part of that string: it is produced asynchronously by the `mermaid`
library and injected imperatively into a `[data-diagram-output]` placeholder by
`useDiagramRendering`. This split — React owns the surrounding DOM, imperative
code owns the SVG inside it — is the backdrop for both bugs.

## Problem 1: Black Diagram

### Reproduction

Open a note with a flowchart, click "Diagram". Every node renders with
`fill: rgb(0, 0, 0)`.

### Root cause

Mermaid colors its nodes through a `<style>` block it injects **inside** the
SVG, e.g. `#<id> .node rect { fill:#eee; ... }`. Modern Mermaid (the `neo`
look) also references an internal gradient from that block:

```css
[id^="..."][look="neo"] .node polygon { stroke: url(#<id>-gradient); ... }
```

The SVG sanitizer in `useDiagramRendering.ts` removed any `<style>` element whose
text matched `/@import|url\s*\(/i`:

```ts
svgElement.querySelectorAll("style").forEach((styleElement) => {
  if (/@import|url\s*\(/i.test(styleElement.textContent || "")) styleElement.remove();
});
```

The internal `url(#...-gradient)` reference tripped that test, so the **entire**
style block was deleted. With the fill rules gone, every `rect` fell back to the
SVG default fill, which is black. The same over-broad rule also wiped any inline
`style="...url(#...)"` attribute on nodes.

The check was confirmed live: a probe render returned a 4651-character style
block containing `url(#probe-svg-1-gradient)` and the rule
`#probe-svg-1 .node rect { fill:#eee }`. After sanitizing, the SVG had no
`<style>` at all and the rect computed to `rgb(0,0,0)`.

### Fix

Keep the style block; neutralize only the genuinely dangerous parts. Internal
fragment references (`url(#...)`) are safe and necessary; only `@import` and
external `url(...)` (http, data, protocol-relative) can fetch remote assets.

```ts
function sanitizeCssText(css: string) {
  return css
    .replace(/@import[^;]*;?/gi, "")
    .replace(/url\(\s*(['"]?)([^)'"]*)\1\s*\)/gi, (match, _q, ref) =>
      ref.trim().startsWith("#") ? match : "none",
    );
}
```

This is applied to both `<style>` text and `style` attributes. The block is only
removed if it is empty after sanitizing.

## Problem 2: Reverts To Code On Scroll

### Reproduction

Render a diagram, then scroll. The container flips from
`data-diagram-status="rendered"` back to `"source"` and the SVG disappears.

### Root cause

Scrolling drives the reader's active-heading tracker, which updates the `h`
search param in the URL. That re-renders the reader route and produces a
re-committed `renderedMarkdown` value. Because the SVG is injected imperatively
into DOM that React owns through `dangerouslySetInnerHTML`, **every re-commit
replaces the entire markdown subtree and destroys the SVG.**

A MutationObserver probe captured the scale of the churn: a single scroll
gesture triggered the article's children to be fully removed and re-added
**three times** (63 nodes replaced each time). A second probe confirmed the
diagram container after a scroll was a brand-new DOM node (the old node's JS
property and dataset marker were gone), proving React re-set `innerHTML` rather
than the highlight engine mutating in place.

The pre-existing recovery path was a `useLayoutEffect` keyed on
`renderKey` that restored diagrams from a cache. It was unreliable against this
churn: it only ran when the memoized markdown string reference changed, and it
raced the multiple re-commits, so the final state frequently landed back on
source.

### Fix

Make recovery react to the DOM, not to a React dependency key. A
`MutationObserver` on the article watches for diagram blocks being (re)added and
re-restores them from cache on the next animation frame:

```ts
const observer = new MutationObserver((records) => {
  const touchesDiagram = records.some((record) =>
    Array.from(record.addedNodes).some(
      (node) =>
        node instanceof HTMLElement &&
        (node.matches?.("[data-diagram-block]") || node.querySelector?.("[data-diagram-block]")),
    ),
  );
  if (!touchesDiagram || frame !== null) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    runDiagramPass(root, preferredModeByKey, renderNode);
  });
});
observer.observe(root, { childList: true, subtree: true });
```

`runDiagramPass` skips blocks that already hold a live SVG, restores from cache
when the user's preferred mode for that source is "diagram", and renders pending
blocks. Because the observer fires on the actual rebuild, it catches all three
re-commits regardless of why they happened. There is no feedback loop: the
restore writes into a deeper `[data-diagram-output]` subtree, and the observer
only acts when a `[data-diagram-block]` node itself is added.

### Why not "fix the churn"

Stopping the reader from re-committing on scroll-spy would be a deeper routing
and memoization change touching `useReaderMarkdownRender`, `activeMarkdownContext`,
and the active-heading URL sync. The MutationObserver fix is local to the
diagram feature, has no blast radius beyond diagrams, and is robust even if the
churn is later reduced. Reducing the re-commit churn remains a worthwhile
separate performance follow-up.

## New Feature: Zoom, Pan, And Expand

Built into the same imperative layer so it survives re-commits:

- **Inline zoom.** A `− 100% +` pill in the toolbar (shown only when rendered).
  Zoom scales an inner `.markdown-diagram-pan` layer via CSS `transform`.
- **Inline drag-to-pan.** Pointer drag on the output translates the pan layer.
- **Expand modal.** A body-level overlay (`.diagram-modal-overlay`) with its own
  zoom buttons, reset, wheel-zoom, drag-to-pan, Escape/backdrop close, and a
  dotted canvas. Being attached to `<body>` it is fully immune to the markdown
  re-commits.
- **State persistence.** Zoom/pan state is stored in a module-level
  `Map` keyed by the diagram source hash, not in the DOM, so it is re-applied
  after every re-commit. Scrolling no longer resets a user's zoom.

The Expand button and zoom buttons reuse the existing delegated click handler in
`useDiagramRendering`, so no change was needed in the near-line-limit
`ReaderDocumentSurface.tsx`.

## What Changed

- `apps/web/src/features/reader/useDiagramRendering.ts`
  - `sanitizeCssText` preserves internal `url(#...)`, strips `@import` and
    external `url(...)`; `<style>` and `style` attributes sanitized in place.
  - MutationObserver-driven `runDiagramPass` restore.
  - Inline zoom (`applyZoom`), pan (`attachPanInteraction`, `mountDiagramOutput`),
    persistent `diagramViewStateByKey`.
  - Expand modal (`openDiagramModal`) with zoom/wheel/pan/reset/close.
- `apps/web/src/lib/markdown/index.ts`
  - Toolbar markup adds a zoom group and Expand button; new `data-diagram-zoom*`
    and `data-diagram-expand` attributes added to the DOMPurify allowlist.
- `apps/web/src/index.css`
  - Toolbar layout, zoom/expand control styling, rendered-mode pan viewport
    (`overflow:hidden`, grab cursor), and the full `.diagram-modal-*` overlay.

## Regression Checklist

- Render a diagram and confirm nodes use theme colors, not black, in both light
  and dark mode (colors are baked per-theme at render time).
- Scroll up and down past several headings; the diagram stays rendered.
- Zoom in inline, then scroll; the zoom level and pan offset persist.
- Click Expand; confirm zoom buttons, wheel-zoom, drag-pan, Reset, Escape, and
  backdrop click all work.
- Confirm a malformed/unsafe diagram still cannot inject `@import` or external
  `url(...)` (sanitizer neutralizes them while keeping internal gradients).

## Verification

```bash
pnpm --filter @docs-workbench/web exec tsc --noEmit   # passed
node tools/check-web-file-lines.cjs                   # passed (features < 900)
```

Runtime verification used the repo's Chrome/CDP path against the running dev
server (`127.0.0.1:5173`) on a vault with three Mermaid diagrams:

- black fill fixed (`hasInternalStyle: true`, nodes gray; dark mode node fill
  `rgb(31,32,32)`),
- diagram survived repeated scroll churn (`status: "rendered"` throughout),
- inline zoom `180%` and pan offset persisted across scroll,
- modal zoom/drag/wheel/reset/Escape all confirmed.

Screenshots: `playwright/phase-6-mermaid/01-inline-rendered-fixed.png`,
`playwright/phase-6-mermaid/02-expand-modal.png`.

## Rule For Future Work

When content is injected imperatively into DOM that React owns through
`dangerouslySetInnerHTML`, assume React will rebuild that subtree at any time.
Recover from the DOM (MutationObserver) rather than from a React dependency key,
and keep interaction state outside the DOM so it can be re-applied after a
rebuild. When sanitizing third-party SVG/CSS, distinguish safe internal
`url(#fragment)` references from dangerous external ones instead of dropping
whole style blocks.
