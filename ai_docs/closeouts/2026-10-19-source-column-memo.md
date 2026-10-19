# Closeout — Memoized source column (Track A2)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/zustand-unified-renderer/README.md`

## What changed

- **`AppShellSourceColumn.tsx`:** wrapped in `memo`, with no props that change
  on a file switch:
  - `activeDocument` → `activeSource` (a string, changes only when the source
    changes);
  - `selectedPath` prop removed. Tags/Facets read it from
    `useReaderSelection`, through a selector that returns `undefined` in tree
    mode, so tree mode never subscribes. New File/Folder read the store with
    `getState()` on click.
- **`useAppShellController.ts`:** `collapseAllFolders` and `onReorderSource`
  are now `useCallback` (the inline lambda broke the memo on every render).
- `openingFilePath` stays: `setOpeningFilePath` has no callers, so it is
  always `""` (dead state, left as is).

## Verification (dev `vite`, headless Chromium, repo `ai_docs` vault, Preview mode)

- Render probe (temporary counter, removed): a tree click within the same
  source → **0** column renders (before: every click). A click that changes the
  active source → 2 (expected: the source ring moves).
- Behaviour: the tree highlight follows the click (exactly one active row, `?d=`
  matches); Tags view highlights the clicked doc.
- `pnpm run lint` (line gate + `tsc --noEmit`) passes.
- `tools/reader-stress-click-cdp.cjs --mode preview`, same session, HEAD vs A2
  (cold / warm, ms):

| Interval | Burst (HEAD → A2) | Settle | Max frame gap |
|---|---|---|---|
| 0 ms | 67/63 → 34/30 | 668/539 → 498/275 | 728/593 → 363/303 |
| 16 ms | 3404/4095 → 1272/1878 | 621/550 → 403/238 | 635/611 → 412/246 |
| 50 ms | 2659/3785 → 2758/3891 | 317/165 → 313/142 | 336/319 → 377/596 |
| 150 ms | 8143/8346 → 6315/7776 | 495/194 → 481/478 | 686/629 → 548/602 |

  Clear win for fast bursts (input processed ~2× faster at 16 ms). At 50 and
  150 ms each intermediate document renders in full, and the gap is dominated
  by that, so the difference is within noise. No stale overwrites and nothing
  left pending in any run. Dev numbers vary between sessions (today's HEAD is
  slower than the 2026-10-19 report), so compare within one session only.

## Not done / next

- Prod (`vite preview`) not re-measured for A2.
- Remaining long tasks (300–600 ms dev) are the full render of each
  intermediate file plus the shell-controller re-render → A3 (tabs/active doc
  into the store) and skipping intermediate renders during a burst.
