import { memo, useCallback } from "react";
import {
  DefaultMainMenu,
  DefaultMainMenuContent,
  Tldraw,
  TldrawUiMenuActionItem,
  TldrawUiMenuGroup,
  TldrawUiMenuItem,
  TldrawUiMenuSubmenu,
  useActions,
  type Editor,
  type TLComponents,
  type TLUiOverrides,
} from "tldraw";
import "tldraw/tldraw.css";
import { getAssetUrlsByImport } from "@tldraw/assets/imports.vite";

import "@/features/board/board.css";
import { BoardOverlays } from "@/features/board/BoardOverlays";
import { inkShapeUtils, registerInkRelease } from "@/features/board/ink";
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
// tldraw's own UI throughout (grid, style panel, menus); the board only adds
// the measuring overlays. tldraw's menus already hold every preference; the
// few actions that are keyboard-only (previous/next page, select none) get a
// "More" submenu so they're discoverable too.
function BoardMoreItems() {
  const actions = useActions();
  // tldraw's shortcut display can't spell arrow keys ("Alt+L+E+F+T"), so the
  // page items carry theirs in the label; the shortcuts themselves are tldraw's.
  return (
    <>
      {(["prev", "next"] as const).map((dir) => {
        const action = actions[`change-page-${dir}`];
        return <TldrawUiMenuItem key={dir} id={action.id} label={`board.action.page-${dir}`} onSelect={action.onSelect} readonlyOk />;
      })}
      <TldrawUiMenuActionItem actionId="select-none" />
    </>
  );
}

function BoardMainMenu() {
  return (
    <DefaultMainMenu>
      <DefaultMainMenuContent />
      <TldrawUiMenuGroup id="board-more">
        <TldrawUiMenuSubmenu id="board-more" label="board.menu.more">
          <TldrawUiMenuGroup id="board-more-actions">
            <BoardMoreItems />
          </TldrawUiMenuGroup>
        </TldrawUiMenuSubmenu>
      </TldrawUiMenuGroup>
    </DefaultMainMenu>
  );
}

const components: TLComponents = {
  InFrontOfTheCanvas: BoardOverlays,
  MainMenu: BoardMainMenu,
};

const overrides: TLUiOverrides = {
  translations: {
    en: { "board.menu.more": "More", "board.action.page-prev": "Previous page (Alt+←)", "board.action.page-next": "Next page (Alt+→)" },
  },
};

// Memoized with stable props: tldraw owns its own rendering, so route-level
// state (header inputs, status text) must never re-render the canvas.
export const BoardCanvas = memo(function BoardCanvas({ onMount }: { onMount: (editor: Editor) => void }) {
  const handleMount = useCallback(
    (editor: Editor) => {
      const detach = registerInkRelease(editor);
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
