---
title: Reader Scroll Jank — Document Tree Re-render Case Study
date: 2026-07-10
status: implemented
tags:
  - docs-workbench
  - case-study
  - react
  - performance
  - reader
  - scroll
  - memo
  - document-tree
related:
  - "[[2026-05-21-workspace-provider-render-loop-case-study]]"
  - "../closeouts/2026-07-10-reader-scroll-jank-fix.md"
---

# Reader Scroll Jank — Document Tree Re-render Case Study

## Summary

Scrolling a document in the Reader "stopped a little" at intervals. The pause
happened every time the scroll crossed a section heading: the scroll spy's
`setActiveHeadingKey` update re-rendered the whole app shell about 8 times,
and each of those renders rebuilt the entire recursive document tree
(~1,200 rows in the paddleocr-lab vault). One section crossing produced
**6,456 `TreeItems` renders** and main-thread long tasks of **440–536 ms**.

The fix: `memo(TreeItems)` plus making every prop that reaches it
referentially stable. After the fix a section crossing renders `TreeItems`
**0 times** and the worst long task dropped to ~95 ms (dev build).

## Reproduction and measurement

Headless Chromium (CDP :9222) on
`/reader?d=docs%2Freviews%2F2026-06-18-backend-pipeline-review.md`, driving
the CodeMirror scroller with 120 px wheel steps every 16 ms for 3 s, while a
`PerformanceObserver` recorded long tasks and a rAF loop recorded frame gaps.

| Metric (3 s continuous scroll) | Before | After |
|---|---|---|
| rAF frames delivered | 36 | 174 |
| Frame gap p50 | 17 ms | 17 ms |
| Frame gap p90 | 443 ms | 32 ms |
| Frame gap max | 536 ms | 175 ms |
| Frames > 100 ms | 8 | 6 → all ≤ 175 ms |
| Long tasks | 440, 446, 469, 526 ms… | 54–98 ms (one 164 ms) |
| `TreeItems` renders | 6,456 per section cross | 0 |

Two isolation experiments pinned the cause:

1. Scrolling *within* one section produced **zero** long tasks; a single
   section-crossing jump produced 440 ms + 191 ms tasks. The per-frame scroll
   spy itself is cheap — only the `activeHeadingKey` *change* was expensive.
2. Temporarily disabling the `useReaderUrlOwnership` `navigate()` (the URL
   `h=` rewrite) changed nothing (~190 ms ×2 either way). The router was a
   symptom, not the cause — the context-driven re-render was the cost.

A performance trace attributed the long tasks to pure `FunctionCall` time (no
layout/reflow). React DevTools user-timing measures in the trace window showed
`TreeItems` at 6,456 renders, dwarfing everything else (next: `Button` ×80).
About a third of the sampled time was React dev-build instrumentation
(`performance.measure`, `jsxDEV`), so production jank was smaller but the
wasted render was real in both.

## Why the tree re-rendered

Chain: scroll crosses a heading → `setActiveHeadingKey` dispatches into
`ReaderProvider`'s reducer → new context value → `useAppShellController`
consumes `useReader()` → the whole shell subtree re-renders, including
`AppShellSourceColumn` → `TreeItems` recursion rebuilds every row. The AI
binding (`useAiWorkspaceBinding`) also tracks the current section into
`currentSubject`, so heading changes fan out through the Workspace context
too — hence ~8 shell renders per crossing.

`TreeItems` had no `memo`, and even with one it would not have bailed out,
because four separate sources handed it a fresh identity every render:

1. **`ReaderProvider` actions** — the context value was one
   `useMemo(..., [state])`, so every reducer change minted new
   `toggleFolder`/`pinReaderTab`/etc. identities. `pinReaderTab` feeds
   `openReaderTab` → `openReaderTabWithIntent` → the tree's `onOpen`.
2. **`useExplorerActions`** — returned a fresh `{rename, remove, ...}` object
   each render, and its `useCallback`s depended on a fresh `openTabPaths`
   array from the controller, so they churned anyway.
3. **`useExplorer`** — `onTreeContextMenu` and `onCancelDraft` were inline
   arrows in the returned object.
4. **`useAppShellController`** — `onPrefetchDocument` was an inline arrow in
   the `sourceColumn` props.

## Fix

Five files, all identity-stabilization plus one `memo`:

- `apps/web/src/features/reader/ReaderProvider.tsx` — split the context value
  into a `useMemo(..., [])` actions object (dispatch/refs only) spread with
  state: `value = useMemo(() => ({ ...state, ...actions }), [state, actions])`.
  Action identities now survive all reducer churn.
- `apps/web/src/features/explorer/useExplorerActions.ts` — latest-ref pattern:
  deps live in a ref, the returned `ExplorerActions` object is built once in
  `useMemo(..., [])`. Callbacks read `depsRef.current`, so caller sloppiness
  (fresh arrays/closures) can no longer churn identities.
- `apps/web/src/features/explorer/useExplorer.ts` — `onTreeContextMenu` and
  `onCancelDraft` wrapped in `useCallback([])`.
- `apps/web/src/features/reader/useReaderPrefetch.ts` — new stable
  `prefetchTreeDocument` (`useCallback([prefetchDocument])`); placed here
  rather than the controller, which sits at 898/900 of the file-line limit.
- `apps/web/src/components/DocumentTree.tsx` — `export const TreeItems =
  memo(function TreeItems(...))`. The recursion self-references the memoized
  component, so inner levels bail out too.

The remaining props were already stable across heading changes:
`treesBySource` (`useMemo` in `useScannedVaultDerivations`), `closedTreeKeys`
(reducer state, unchanged by the heading action), `selectedPath` (string),
`selectedKey`/`editDraft` (state, `null` when idle). WorkspaceProvider and
CompareProvider already `useCallback` their actions.

## Verification

- `pnpm run lint` in `apps/web` (line limits + `tsc --noEmit`) passes.
- Browser re-measurement: table above; `TreeItems` render count observed via
  React dev user-timing entries during the scroll window = 0.
- Functional pass in the live app: folder collapse/expand restores row counts,
  clicking a tree file opens it and moves the active highlight + URL,
  double-click pin path type-checks, right-click context menu opens with all
  actions and Escape closes it, New File draft row appears and Escape cancels
  it (exercises the refactored `useExplorerActions`/`useExplorer` callbacks
  through the memo boundary).

## What was deliberately not done

- The residual 54–98 ms long tasks are the ~8 shell re-renders per section
  crossing minus the tree; in a production build they should sit well under
  the 50 ms perception threshold. Removing them entirely means decoupling
  `activeHeadingKey` (and the AI `currentSubject` tracking) from the
  controller-wide contexts — that belongs to the ongoing route/page-separation
  work, not this fix.
- Other inline-arrow props in the controller (library panel, bookmarks, etc.)
  were left alone: they feed non-memoized components, so stabilizing them buys
  nothing today.

## Lessons

- A "scroll stutter" that only happens at section boundaries is a state-change
  cost, not a scroll cost. Isolate by scrolling within vs. across the
  boundary before profiling.
- `memo` on the expensive component is the easy half; the real work is
  auditing every prop's identity chain. One `useMemo(..., [bigStateObject])`
  provider or one fresh-array `useCallback` dep upstream silently defeats it.
- React dev-build user-timing measures (`logComponentRender`) inside a Chrome
  trace are a fast way to get per-component render counts without React
  DevTools: filter `blink.user_timing` events in the jank window.
