import { memo, useCallback } from "react";
import { Tldraw, type Editor, type TLComponents, type TLUiOverrides } from "tldraw";
import "tldraw/tldraw.css";
import { getAssetUrlsByImport } from "@tldraw/assets/imports.vite";

import "@/features/board/board.css";
import { attachBoardUi } from "@/features/board/boardEditorSync";
import { BoardOverlays } from "@/features/board/BoardOverlays";
import { BoardPaper } from "@/features/board/BoardPaper";
import { BoardStylePanel } from "@/features/board/BoardStylePanel";
import { inkShapeUtils } from "@/features/board/ink";
import { boardThemes } from "@/features/board/palette";
import { boardShapeUtils } from "@/features/board/shapes/docCard";

// Everything handed to <Tldraw> is module-level: a new array/object identity
// per render would recreate the editor (shapeUtils, assetUrls), the store
// (themes) or the UI component tree (components), and re-register the palette.

// Fonts, icons and translations are bundled and served by the app instead of
// cdn.tldraw.com, so the canvas and its exports (which embed the fonts) work
// offline.
const assetUrls = getAssetUrlsByImport();
const shapeUtils = [...boardShapeUtils, ...inkShapeUtils];
// Paper is drawn by `Background` (always mounted); tldraw's `Grid` (mounted
// only in grid mode) is off so snap mode doesn't stack a second dot grid.
const components: TLComponents = {
  Background: BoardPaper,
  Grid: null,
  InFrontOfTheCanvas: BoardOverlays,
  StylePanel: BoardStylePanel,
};

// tldraw's grid toggle (Preferences, Ctrl+') is labelled "Show grid", but the
// board draws its own paper instead of tldraw's Grid, so here it only snaps.
const overrides: TLUiOverrides = {
  translations: { en: { "action.toggle-grid.menu": "Snap to grid", "action.toggle-grid": "Toggle snap to grid" } },
};

// Memoized with stable props: tldraw owns its own rendering, so route-level
// state (header inputs, status text) must never re-render the canvas.
export const BoardCanvas = memo(function BoardCanvas({ onMount }: { onMount: (editor: Editor) => void }) {
  const handleMount = useCallback(
    (editor: Editor) => {
      const detach = attachBoardUi(editor);
      onMount(editor);
      return detach;
    },
    [onMount],
  );
  return (
    <Tldraw
      className="board-canvas"
      assetUrls={assetUrls}
      shapeUtils={shapeUtils}
      themes={boardThemes}
      components={components}
      overrides={overrides}
      onMount={handleMount}
    />
  );
});
