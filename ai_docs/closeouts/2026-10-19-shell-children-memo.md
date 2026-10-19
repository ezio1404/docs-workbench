# Closeout — Shell children off the switch path (Track A3, first slice)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/zustand-unified-renderer/README.md`

## Why A3 was re-scoped

A dev CPU profile of 6 warm same-source tree clicks showed that the shell
controller's own render is cheap (`AppShell` ~24 ms). The cost was children that
don't depend on the open file: `WorkspaceSwitcher` 110 ms, `ThemePicker` 73 ms,
`SettingsDialog` 50 ms, `AppShellHeader` 28 ms, plus `ReaderTabs` 87–108 ms and
~100 ms of perf telemetry writing localStorage. Memoizing those children gets the
win without moving tabs and the active document into a store.

## What changed

- **New `features/workspace/useStableHandlers.ts`:** latest-ref wrapper for a
  fixed set of handlers (identity-stable, always calls the newest closure).
- **`AppShellHeader.tsx`:** `memo`. The controller passes its vault handlers
  (`handleScan`, `handleOpenFolder`, …, all plain closures) through
  `useStableHandlers`.
- **`ReaderTabs.tsx`:** `memo`. `orderedReaderTabs` is `useMemo`'d, and the close
  and prefetch handlers go through `useStableHandlers`.
- **`readerPerfCollector.ts`:** events are buffered in memory and flushed to
  localStorage 1 s later (and on `pagehide`). Before, every event parsed and
  re-stringified up to 1000 events synchronously, in prod as well. The inspector
  API (`window.docsWorkbenchReaderPerf`) is unchanged; the CDP tools only use
  that API or clear the key before load.

## Verification (dev `vite`, headless Chromium, repo `ai_docs` vault)

- Profile, 6 clicks: header subtree 260 ms → 0; `ReaderTabs` 108 → 60 ms (it
  still renders when the preview tab swaps, as it should); `readStore` /
  `writeStore` / `setItem` ~77 ms → 0; total `jsxDEV` 459 → 244 ms.
- Stress tool, Preview mode, same session, A2 commit vs this slice (cold / warm, ms):

| Interval | Settle | Max frame gap |
|---|---|---|
| 0 ms | 753/387 → 486/303 | 525/456 → 338/366 |
| 16 ms | 617/308 → 434/307 | 551/645 → 329/484 |
| 50 ms | 919/474 → 442/338 | 511/632 → 458/459 |
| 150 ms | 732/381 → 483/358 | 596/736 → 480/621 |

  No stale overwrites and nothing left pending.
- Behaviour: tab close and "Close others" work (a pinned tab survives bulk
  close, as designed); perf inspector shows events immediately and
  localStorage catches up after the flush.
- `pnpm run lint` (line gate + `tsc`) passes; `vite build` passes.

## Not done / next

- The remaining per-click cost renders the open file by design: `ReaderPage`,
  `ReaderSidePanel`/`Outline`/`AboutPanel`, `ReaderStatusBar`. A store move
  would not skip those. Next levers: skip intermediate renders during a burst,
  and the Read-First fast path (step 1: no editor in Preview; step 4: no unmount
  while switching).
- Dev-only `console.debug` in `emitReaderPerf` is ~9 ms/click in dev; left in place.
- Prod not re-measured.
