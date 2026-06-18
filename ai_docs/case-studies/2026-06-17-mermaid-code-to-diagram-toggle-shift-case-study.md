---
title: Mermaid Code→Diagram Toggle Shift — Async Re-Render Of An Already-Cached SVG Case Study
date: 2026-06-17
status: implemented
tags:
  - docs-workbench
  - case-study
  - reader
  - editor-preview
  - mermaid
  - diagram
  - layout-shift
  - cache
related:
  - "[[2026-06-16-mermaid-diagram-scroll-jump-case-study]]"
  - "[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]"
  - "../../apps/web/src/features/reader/useDiagramRendering.ts"
  - "../../apps/web/src/features/editor/editorPreview.tsx"
  - "../../apps/web/src/components/reader/ReaderDocumentSurface.tsx"
---

# Mermaid Code→Diagram Toggle Shift — Async Re-Render Of An Already-Cached SVG Case Study

## Summary

Clicking the **Diagram** button on a Mermaid block's Code/Diagram toggle made the
block visibly grow then snap back to its rendered height. It reproduced in both
**Split preview** and **Preview**. The block already had its SVG cached (both
surfaces render Mermaid on load), yet every toggle ran a full async re-render
through a transient `loading` state, instead of mounting the cached SVG directly.

Root cause: `renderDiagramNode` in `useDiagramRendering.ts` ignored
`renderedDiagramCache` entirely. On the Diagram click it set
`data-diagram-status="loading"`, emptied the output box (`output.replaceChildren()`),
then `await renderMermaidSvg(...)`. The CSS compounded it: only `status="rendered"`
hid `.markdown-diagram-source`, so during `loading` the source `<pre>` stayed
visible **and** the output box appeared (`display:flex`, `min-height:8rem`,
"Rendering diagram…"). The two stacked → tall block → collapse to SVG height once
`rendered`.

Fix: a synchronous cache fast-path at the top of `renderDiagramNode` — if the SVG
is already cached, mount it in one paint (straight to `rendered`, no `loading`
detour). Plus a one-line CSS guard hiding the source `<pre>` during `loading` for
the only remaining async case (a genuine cache miss).

## Background

This is the same diagram subsystem as
[[2026-06-16-mermaid-diagram-scroll-jump-case-study]] and
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]. Those fixed
*scroll-driven* re-commits (React 19 re-setting `innerHTML`; a `MutationObserver`
that re-restores SVGs from cache before paint). This bug is the *explicit user
toggle* path — distinct from scrolling — which had never been routed through the
cache at all.

`useDiagramRendering` already contained the exact synchronous-mount sequence in
`restoreRenderedDiagram` (reserve height → `mountDiagramOutput` → zoom label →
`status="rendered"` → `setActiveMode` → capture height). But the Diagram button
never reached it: the click handler routes Diagram clicks straight to the async
`renderNode`, and `restoreRenderedDiagram`'s `wantsDiagram` gate is false after the
user has clicked Code (preferred mode = `source`).

## Root Cause

`renderDiagramNode` (`apps/web/src/features/reader/useDiagramRendering.ts`),
unconditional async path on every Diagram toggle:

```ts
node.dataset.diagramStatus = "loading";
setActiveMode(node, "diagram");
output.replaceChildren();           // empties the box
reserveDiagramHeight(node, key);    // helps only if a height was already captured
const svg = await renderMermaidSvg(source);  // re-render despite cache hit
```

CSS (`apps/web/src/index.css`) left the source visible during `loading`:

```css
.markdown-diagram-container[data-diagram-status="rendered"] .markdown-diagram-source {
  display: none;   /* only "rendered" — "loading" still shows the <pre> */
}
.markdown-diagram-container[data-diagram-status="loading"] .markdown-diagram-output {
  min-height: 8rem;            /* "Rendering diagram…" placeholder */
}
```

So the toggle sequence per click was: source `<pre>` (height H_src) → `loading`
(source `<pre>` **plus** 8rem placeholder, stacked, taller than either) →
`rendered` (SVG only, height H_svg). Two layout jumps where there should be one
instant swap. The async re-render was pure waste — the identical SVG was already in
`renderedDiagramCache` from the on-load render that both previews perform.

## Fix

**1. Synchronous cache fast-path** — `renderDiagramNode`, after the kind/source
validation and once `key` is computed, before the async branch:

```ts
const cached = renderedDiagramCache.get(key);
if (cached) {
  reserveDiagramHeight(node, key);
  mountDiagramOutput(output, cached, key);
  updateZoomLabel(node, viewStateForKey(key).scale);
  delete node.dataset.diagramRun;
  node.dataset.diagramStatus = "rendered";
  setActiveMode(node, "diagram");
  captureDiagramHeight(node, key);
  return;
}
// else: existing async "loading" path
```

Source `<pre>` → rendered SVG in one paint, with the reserved `min-height` already
pinned. No `loading` frame, no empty flash. Both Split and Preview use this hook,
so the single change covers both surfaces.

**2. CSS hardening** (`index.css`) — also hide the source during `loading`, so the
only path that still goes async (a never-rendered block, e.g. a freshly typed
fence toggled for the first time) shows just the placeholder instead of stacking:

```css
.markdown-diagram-container[data-diagram-status="rendered"] .markdown-diagram-source,
.markdown-diagram-container[data-diagram-status="loading"] .markdown-diagram-source {
  display: none;
}
```

## Verification

- `pnpm run lint` (apps/web: `check-web-file-lines` + `tsc --noEmit`) — clean.
- Static trace confirms both previews populate `renderedDiagramCache` on load
  (`mermaid: hasMermaid` render option → layout-effect `runDiagramPass` →
  async `renderDiagramNode` writes the cache), so the toggle path is a guaranteed
  cache hit and takes the new synchronous branch.
- **Not yet browser-confirmed.** Recommended before close: chrome-devtools on
  :9222, open a doc with a `mermaid` fence, in Split and Preview click
  Code↔Diagram repeatedly and confirm the block height is stable (no grow/snap);
  save a before/after screenshot under `playwright/`.

## Remaining Risk / Follow-ups

- **First-ever render still shifts (by design).** On the very first on-load render
  (cold cache, no captured height) the block grows from source height to SVG
  height once. That is the unavoidable async case; `reserveDiagramHeight` only
  helps from the second render on. Not in scope here — the reported bug was the
  interactive toggle, which is now cache-warm.
- **Stale cache impossible in practice.** The cache key includes source length +
  hash + theme, so editing the fence yields a new key (cache miss → async render),
  and a theme switch keys separately. A Diagram toggle can never mount a
  wrong/stale SVG.
- Did not extract the shared mount sequence (`restoreRenderedDiagram` and the new
  fast-path) into one helper — two call sites, inline copy is clearer than the
  indirection.

## Source Of Truth

`apps/web/src/features/reader/useDiagramRendering.ts` (the `renderDiagramNode`
cache fast-path) and `apps/web/src/index.css` (the `loading` source-hide rule),
plus this case study. Complements — does not supersede — the scroll-path fixes in
[[2026-06-16-mermaid-diagram-scroll-jump-case-study]] and
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]; those cover
scroll re-commits, this covers the explicit Code/Diagram toggle.
