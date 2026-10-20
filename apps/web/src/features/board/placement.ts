import { createShapeId, type Editor } from "tldraw";

import { DOC_CARD_SIZE, type DocCardShape } from "@/features/board/shapes/docCard";

const GAP = 24;
// Keeps new cards clear of tldraw's overlays: the page menu (top-left) and the
// style panel (top-right, ~150 px wide) sit on top of the canvas.
const EDGE = 64;
const RIGHT_EDGE = 200;

// First free grid slot inside the visible viewport, scanning row by row from the
// top-left; falls back to just below everything on the page. Replaces the old
// `cardCount % 5` cascade, which stacked card 6 on card 1 and ran off-screen.
// ponytail: O(slots × shapes) scan, fine for hundreds of shapes; add a spatial
// index if it ever shows up in a profile.
export function findFreeSlot(editor: Editor, w: number, h: number) {
  const view = editor.getViewportPageBounds();
  const taken = editor
    .getCurrentPageShapes()
    .map((shape) => editor.getShapePageBounds(shape))
    .filter((bounds) => bounds !== undefined);
  const isFree = (x: number, y: number) =>
    !taken.some(
      (b) => x < b.maxX + GAP && x + w + GAP > b.minX && y < b.maxY + GAP && y + h + GAP > b.minY,
    );

  for (let y = view.minY + EDGE; y + h <= view.maxY - GAP; y += h + GAP) {
    for (let x = view.minX + EDGE; x + w <= view.maxX - RIGHT_EDGE; x += w + GAP) {
      if (isFree(x, y)) return { x, y, visible: true };
    }
  }
  const bottom = taken.reduce((max, b) => Math.max(max, b.maxY), view.minY);
  return { x: view.minX + EDGE, y: bottom + GAP, visible: false };
}

export function addDocCard(editor: Editor, path: string) {
  const { w, h } = DOC_CARD_SIZE;
  const { x, y, visible } = findFreeSlot(editor, w, h);
  editor.createShape<DocCardShape>({ id: createShapeId(), type: "docCard", x, y, meta: { path } });
  if (!visible) editor.centerOnPoint({ x: x + w / 2, y: y + h / 2 }, { animation: { duration: 200 } });
}
