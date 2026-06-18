---
title: Reader Scroll Jank — React 19 Re-Sets innerHTML On Every Scroll-Spy Render Case Study
date: 2026-06-16
status: implemented
tags:
  - docs-workbench
  - case-study
  - reader
  - editor-preview
  - mermaid
  - diagram
  - react-19
  - dangerously-set-inner-html
  - scroll
  - layout-shift
related:
  - "[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]]"
  - "../../apps/web/src/components/reader/ReaderDocumentSurface.tsx"
  - "../../apps/web/src/features/editor/editorPreview.tsx"
  - "../../apps/web/src/features/reader/useDiagramRendering.ts"
---

# Reader Scroll Jank — React 19 Re-Sets innerHTML On Every Scroll-Spy Render Case Study

## Summary

Scrolling a Mermaid-containing note slowly (reading bottom-to-top) was janky and
"snapped onto something" when scrolling down. It reproduced in **Preview** and
**Split preview**. The real cause was not the diagram layer: **React 19 was
re-assigning the article's `innerHTML` on every scroll-spy re-render**, wiping and
rebuilding the entire markdown subtree (~6 full rebuilds per scroll gesture).
Diagrams just made it visible and worse.

Root cause: `dangerouslySetInnerHTML={{ __html: renderedMarkdown }}` used an inline
object literal. React 19 diffs that prop by **object identity** and its `setProp`
re-assigns `innerHTML` **without comparing the `__html` string**. The wrapper was a
new object every render, so even though `renderedMarkdown` was referentially
stable, each re-render destroyed and rebuilt the DOM.

Fix: memoize the `{ __html }` wrapper so its identity is stable while the HTML is
unchanged. React then skips the `innerHTML` re-set entirely. One-line change in
each of the two markdown surfaces.

## Background — The Earlier (Incomplete) Diagnosis

This started as a sequel to
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]], which had
already established that scrolling re-commits the markdown subtree and added a
`MutationObserver` in `useDiagramRendering` to re-restore diagram SVGs from cache
after each re-commit. The first pass at *this* bug assumed the residual jank was
the diagram collapsing to its short "pending" height for one frame before the
rAF-deferred restore, and changed that restore to run synchronously (in the
observer microtask, before paint). That change is correct and was kept, but it did
**not** fix the jank — because the churn it recovers from was the symptom, not the
cause. The cause was that the subtree was being rebuilt at all, on every scroll.

A debounce of the active-heading URL (`h`) write was also tried and reverted: it
did not help (re-commits track heading settle, including reading pauses) and the
re-commits turned out not to be driven by the URL navigate.

## Investigation (browser-instrumented)

Reproduced live via chrome-devtools against the running app
(`/reader?d=_blueprints/learning-session-blueprint.md`), Preview mode, all
diagrams rendered, scripting a slow scroll-up while observing the DOM.

1. **Subtree is fully replaced on scroll.** A `MutationObserver` on the
   `[data-reader-content]` article showed all direct children (`h1`, `p`, `h2`,
   `div.markdown-diagram-container`, code blocks, table, list…) removed and
   re-added together ~9–12 times per slow scroll. A tagged heading node never
   survived (`tagSurvived: 0`) → the nodes are genuinely recreated, not mutated in
   place.

2. **It is not the markdown memo.** A render probe in the `Reader` component
   counted 24 re-renders during one scroll with **zero** identity changes to
   `renderedMarkdown`, `document`, `markdownContext`, or the render options. The
   render cache (`renderMarkdownWithMetadata`) returns the same string reference
   for an `h`-only change, so `renderedMarkdown` is referentially stable. React
   *should* have skipped the DOM — but didn't.

3. **It is not driven by the URL.** Re-commit events outnumbered `h` URL changes
   (~12 vs 4); rebuilds happened on plain re-renders with no navigation.

4. **Stack trace of the writer.** Patching the `innerHTML` setter on the article
   captured the culprit:

   ```
   set innerHTML
     at setProp (react-dom_client)
     at updateProperties (react-dom_client)
     at commitUpdate (react-dom_client)
     at commitHostUpdate (react-dom_client)
     at commitMutationEffectsOnFiber (react-dom_client)
   ```

   React's own update commit was re-assigning `innerHTML` — during an *update*
   (not a mount), on a fiber whose `renderedMarkdown` string had not changed.

## Root Cause

The article is rendered as:

```tsx
<article dangerouslySetInnerHTML={{ __html: renderedMarkdown }} onClick={…} … />
```

React 19's `updateProperties` decides whether to call `setProp(propKey)` by
comparing `nextProps[propKey] !== lastProps[propKey]` by **identity**. The
`dangerouslySetInnerHTML` value is `{ __html: renderedMarkdown }` — a fresh object
on every render — so the identity check is always true. React 19's `setProp` for
`dangerouslySetInnerHTML` then assigns `domElement.innerHTML = value.__html`
**unconditionally**; unlike older diff paths, it does not compare the previous
`__html` string. Result: every re-render that commits an update to the host fiber
re-sets `innerHTML` and rebuilds the whole subtree.

Why the host fiber commits an update at all on scroll: the surface re-renders
constantly while scrolling (active-heading scroll-spy in `useReaderScroll` →
`setActiveHeadingKey` context updates) and the article's event handlers
(`onClick`/`onContextMenu`/`onMouseDown`/`onMouseUp`) are not all referentially
stable, so React already has an update to commit — and drags the inline
`dangerouslySetInnerHTML` along with it.

Diagrams amplified the symptom three ways: (a) a rebuilt diagram block reverts to
its short source height until the recovery observer restores the SVG, so the page
visibly collapsed/expanded mid-scroll; (b) taller rendered content means more
headings cross the spy threshold, so more re-renders; (c) rebuilding many diagram
subtrees per scroll is expensive. None of these is the cause — the cause is the
unconditional `innerHTML` re-set.

## Fix

Memoize the `dangerouslySetInnerHTML` wrapper so its identity is stable while the
HTML string is unchanged:

```tsx
const renderedMarkdownHtml = useMemo(() => ({ __html: renderedMarkdown }), [renderedMarkdown]);
// …
<article dangerouslySetInnerHTML={renderedMarkdownHtml} … />
```

Now `nextProps.dangerouslySetInnerHTML === lastProps.dangerouslySetInnerHTML` on an
HTML-stable re-render, so React's identity check is false and `setProp` is never
called for it — `innerHTML` is left untouched. The subtree (and its imperatively
injected diagram SVGs and highlights) survives every scroll re-render.

Applied identically to both markdown surfaces:

- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` (Preview)
- `apps/web/src/features/editor/editorPreview.tsx` (Split preview)

## Verification

Browser-instrumented before/after on the same doc and scroll script:

| Metric (one slow scroll-up) | Before | After |
|---|---|---|
| React `innerHTML` re-sets on the article | 6+ | **0** |
| Tagged heading node survives the scroll | no | **yes** |
| Active-heading URL/outline updates | 4 | 4 (unchanged) |
| Diagrams remain `rendered` | flickered | yes |

`npx tsc --noEmit` (apps/web) clean. Temporary debug instrumentation was removed.

## Remaining Risk / Follow-ups

- **Same pattern elsewhere — now also fixed.** The other inline
  `dangerouslySetInnerHTML={{ __html }}` surfaces were hardened the same way:
  `CompareResultContent.tsx` (the side-by-side pane wrapper is memoized; the unified
  pane was extracted into a memoized `CompareUnifiedPane` that also memoizes its
  `renderMarkdown` call) and `ChatMessageList.tsx` (assistant body extracted into a
  memoized `AssistantMarkdown` with a stable click handler). Verified by lint +
  `tsc`; Compare renders without error in-browser (full side-by-side render not
  driven — the test vault had no same-name siblings), Chat not runtime-exercised.
- The diagram-recovery `MutationObserver` and the highlight observer are now rarely
  triggered on scroll (the subtree is stable), but remain correct for genuine
  re-commits (editing in Split, content changes).
- General guidance: never pass an inline `{{ __html }}` object to
  `dangerouslySetInnerHTML` in a component that re-renders frequently — memoize it.

## Source Of Truth

`ReaderDocumentSurface.tsx` and `editorPreview.tsx` (the memoized wrappers) plus
this case study. Supersedes the rAF/diagram-collapse explanation that an earlier
draft of this file proposed; the synchronous-restore detail in
[[2026-06-14-mermaid-diagram-destroyed-and-zoom-expand-case-study]] remains valid
but is no longer the primary scroll-jank fix.
