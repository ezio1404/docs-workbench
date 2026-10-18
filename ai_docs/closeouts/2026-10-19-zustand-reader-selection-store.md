# Closeout — Zustand reader-selection store (Track A1)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/zustand-unified-renderer/README.md`

## What changed

- **New:** `apps/web/src/features/reader/readerSelectionStore.ts`, a Zustand
  store holding:
  - `intentPath`, set on pointer-down or open intent, auto-cleared after 5 s;
  - `activePath`, synced from the reader's pending-or-active document in a
    layout effect.
- **`DocumentTree.tsx`:**
  - File rows are now `TreeDocumentButton` (memo), each subscribing to its own
    selection.
  - Folder borders come from `FolderChildren`, which subscribes using a
    precomputed set of descendant paths.
  - Removed: the `currentPath` prop, `markTreeDocumentActive`, the per-level
    `useLayoutEffect` + `querySelectorAll` scan, and `collectActiveAncestorKeys`.
  - New `trackSelection` prop (Compare's basket picker passes `false`).
- **`useAppShellController.ts`:**
  - Removed: the `readerIntentPath` state, `flushSync`, the 5 s timer and the
    rAF clear effect. `openDocument` already sets `pendingReaderPath`
    synchronously, so the intent state was redundant.
  - `openReaderTabWithIntent` is now identity-stable (latest-ref pattern).
    Before, it changed on every switch because `openReaderTab` depends on
    `activeDocument`, and that silently broke `memo(TreeItems)` for every row.
- **`AppShellSourceColumn.tsx`:** no longer passes `currentPath`.
- **Dependency:** `zustand@^5.0.15`. Why: store-owned state with selector
  subscriptions, the pattern ZenNotes and Orca use. No other dependency added.

## Verification (headless Chromium, repo `ai_docs` vault on ext4, 273 docs)

Tree click → content visible, same 8 docs as the 2026-10-17 report.
Medians in ms; "before" is this branch's checkpoint commit.

| Build | Before (cold / cached) | After (cold / cached) |
|---|---|---|
| Production (`vite preview`) | ~109 / ~46 | **~58 / ~36**, zero long tasks |
| Dev (`vite`, what the launchers serve) | ~917 / ~869 | **~620 / ~382** |

- React commits per cached click (prod): 11 → 9.
- Dev CPU profile over 3 clicks: `TreeDocumentButton` 301 → 6 ms,
  `TreeItems` 124 → ~0 ms, `DocumentIcon` 113 → 1 ms. Only the old and new
  rows render now.
- Behaviour checks:
  - a deep link highlights the row and its parent folder;
  - keyboard activation (no pointer event) opens and highlights;
  - right-click no longer moves the highlight;
  - exactly one active row.
- `tsc --noEmit` passes, `lint:lines` passes, and `vite build` passes.

## Not done / next

- `AppShellSourceColumn` itself still re-renders on every switch (~236 ms over
  3 dev clicks) → Track A2.
- Remaining dev cost is React dev overhead (`createTask`, StrictMode
  double-render) plus the shell controller re-render → A3, and using the prod
  build day to day.
- Tags/Facets views still receive `selectedPath` via props (not in the hot path).
