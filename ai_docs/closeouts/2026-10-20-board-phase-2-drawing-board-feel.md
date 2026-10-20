# Closeout — Board v2 Phase 2: drawing-board feel

Date: 2026-10-20
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/board-v2/README.md`
Spike: `ai_docs/_ONGOING/board-v2/ink-spike-2026-10-20.md`

## What changed (frontend only)

- `BoardCanvas.tsx`: `<Tldraw>` moved out of the route; every prop
  (`shapeUtils`, `assetUrls`, `themes`, `components`) is module-level so the
  editor, store and palette registration are never recreated.
- `BoardPaper.tsx` + `board.css`: paper (dots / ruled / graph / blank, optional
  tint) drawn as tldraw's `Background` with one CSS-gradient element; a quick
  reactor writes camera offset/zoom straight to the DOM, coarser steps at low
  zoom. Spacing is a multiple of `gridSize`, so snap points sit on the dots.
- `palette.ts` + `color.ts`: 24 named colors (tldraw's 13 kept as-is + 11),
  light/dark pairs, softer dark ink; small OKLCH toolkit for the dark-mode flip
  and nearest-named-color fallback. Rule in the file: never remove a name.
- `ink.ts`: `meta.ink = {light, dark, alpha, width}` applied via configured
  default utils' `getCustomDisplayValues` (canvas + SVG export, both modes).
- `InkPicker.tsx` + `BoardStylePanel.tsx`: iPhone-Notes-style picker replacing
  tldraw's color grid: 6 favorites, all colors, recents, custom hex + opacity,
  continuous pen-size slider with preview; keyboard + ARIA slider semantics.
- `BoardOverlays.tsx`: rulers (one `<canvas>`, rAF redraw), cursor coordinates
  (px / mm / in) and crosshair; all `pointer-events: none`, no React renders on
  camera or cursor moves.
- `BoardViewMenu.tsx` + `boardUiStore.ts` (Zustand, localStorage, field-wise
  fallback) + `boardEditorSync.ts` (grid mode both ways, paper tint attribute,
  ink stamped on new shapes via `registerBeforeCreateHandler`).
- `tools/board-drawing-cdp-check.cjs`: committed regression check for all of
  the above; throwaway boards only, resets prefs and theme.

## Verification

- `tsc` clean; `pnpm run lint:lines` passes; `vite build` passes.
- `node tools/board-drawing-cdp-check.cjs playwright/board-phase-2` (dev,
  headless Chromium), exit 0, 0 page errors:
  - paper toggle applied in 0.2–4 ms, next frame ≤ 14.3 ms (< 1 frame);
  - snap: dragged shape lands on the 10 px grid;
  - 24 swatches / 6 favorites; custom ink `rgba(232,89,12,0.9)` light,
    `rgba(240,108,52,0.9)` dark, width 5.8 — same in SVG export and after
    save → reload;
  - crosshair at the pointer, coordinates in mm;
  - render scope while dragging + wheel-panning: **0** renders of BoardRoute,
    rail, canvas, paper, overlays, rulers;
  - `research-desk` revision unchanged.
- Ad-hoc pan gate (scratch script, not committed): 4,000 shapes on dot paper,
  3 s wheel pan → **60 fps**, p95 frame 16.8 ms. Shapes were added as a remote
  change, so nothing autosaved.
- Screenshots: `playwright/board-phase-2/` (A–F, light and dark).

## Not done / notes

- Sticky notes, frames and labels inside geo/arrows keep named colors only (by
  design, see the spike).
- The top ruler starts right of tldraw's page menu (the menu covers its left
  end). Cosmetic.
- A stray throwaway `ai_docs/.airead/boards/untitled 2026-10-20 2122.json`
  (1 doc card) predates this check run, likely from an interrupted earlier
  run. Left for the owner to delete.
- Next: Phase 3 — page/device presets as frames, page navigator, export dialog,
  server-side PDF (`printToPDF`) with a print fallback.
