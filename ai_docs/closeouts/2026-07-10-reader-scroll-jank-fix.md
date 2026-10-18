# Closeout — Reader scroll jank: memo(TreeItems) + identity stabilization

- **Date / status:** 2026-07-10 · shipped
- **Scope:** Fix the Reader "stops a little when scrolling" report. Every
  section-heading crossing re-rendered the whole shell ~8× via the
  `activeHeadingKey` context update, rebuilding the ~1,200-row document tree
  each time (6,456 `TreeItems` renders, 440–536 ms long tasks per crossing).
  Fixed with `memo(TreeItems)` plus stabilizing every prop identity that
  reaches it.
- **Key finding:** the URL `h=` rewrite (`useReaderUrlOwnership` →
  `navigate`) was NOT the cost — disabling it changed nothing. The expensive
  part was the context-driven shell re-render; the tree was ~80% of it.
  `ReaderProvider` minted new action identities on every reducer change
  (`useMemo(..., [state])` over a value that mixed state and callbacks), and
  `useExplorerActions` returned a fresh object with churning `useCallback`
  deps — either alone would have defeated the memo.
- **Changed files:**
  `apps/web/src/features/reader/ReaderProvider.tsx` (actions in
  `useMemo([])`, value = `{...state, ...actions}`),
  `apps/web/src/features/explorer/useExplorerActions.ts` (latest-ref pattern,
  stable returned object),
  `apps/web/src/features/explorer/useExplorer.ts` (`useCallback` for
  `onTreeContextMenu`, `onCancelDraft`),
  `apps/web/src/features/reader/useReaderPrefetch.ts` (stable
  `prefetchTreeDocument`),
  `apps/web/src/features/workspace/useAppShellController.ts` (use it),
  `apps/web/src/components/DocumentTree.tsx` (`memo(TreeItems)`).
- **Verification:** `pnpm run lint` (line limits + `tsc --noEmit`) green.
  Headless-Chrome re-measurement on the reported URL: 3 s scroll went from 36
  → 174 rAF frames, frame-gap p90 443 ms → 32 ms, worst task 536 ms → 164 ms,
  `TreeItems` renders during scroll 0. Functional pass: folder toggle, file
  open (highlight + URL follow), context menu, New File draft + Escape cancel.
- **Source of truth:**
  `ai_docs/case-studies/2026-07-10-reader-scroll-jank-tree-rerender-case-study.md`
  (full measurements, isolation experiments, prop-identity audit).
- **Remaining risk:** residual 54–98 ms dev-build long tasks remain — the ~8
  shell re-renders per crossing minus the tree (AI `currentSubject` tracks the
  current section by design). Fully removing them means decoupling
  `activeHeadingKey` from the controller-wide contexts; deferred to the
  route/page-separation track. `useExplorerActions` now reads deps through a
  ref — if a future caller relies on render-time capture of those deps, that
  assumption no longer holds (it reads latest instead, which is what the
  current callers want).
