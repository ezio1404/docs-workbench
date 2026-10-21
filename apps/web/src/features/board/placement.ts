import { createShapeId, toRichText, type Editor, type TLShapeId, type VecLike } from "tldraw";

import type { BoardDrop } from "@/features/board/citation";
import { DOC_CARD_SIZE, PASSAGE_CARD_SIZE, type DocCardShape } from "@/features/board/shapes/docCard";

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

// `at` (a page point, e.g. a drop) centres the card there; otherwise it takes
// the first free slot.
export function addDocCard(editor: Editor, path: string, at?: VecLike) {
  const { w, h } = DOC_CARD_SIZE;
  const { x, y, visible } = at ? { x: at.x - w / 2, y: at.y - h / 2, visible: true } : findFreeSlot(editor, w, h);
  editor.createShape<DocCardShape>({ id: createShapeId(), type: "docCard", x, y, meta: { path } });
  if (!visible) editor.centerOnPoint({ x: x + w / 2, y: y + h / 2 }, { animation: { duration: 200 } });
}

const COLS = 4;
const NOTE = 200; // tldraw's sticky note is 200 x 200
const ARROW_ROOM = 96;
const FRAME_PAD = 32;

// A drop from another page as one block in the first free slot: cards in a
// grid of up to four columns; a question note to the left of a column of cards,
// wired to each with bound arrows (Ask); or everything inside a named frame (Compare), where
// the note is a plain notes card (no arrows). Returns the new shape ids,
// selected and zoomed to.
export function placeDrop(editor: Editor, drop: BoardDrop): TLShapeId[] {
  const sizes = drop.citations.map((citation) => (citation.kind === "passage" ? PASSAGE_CARD_SIZE : DOC_CARD_SIZE));
  const cellW = Math.max(...sizes.map((size) => size.w));
  const cellH = Math.max(...sizes.map((size) => size.h));
  // With a wired note the cards stack in one column, so the arrows fan out
  // instead of crossing the nearer cards.
  const cols = drop.note && !drop.frame ? 1 : Math.min(COLS, sizes.length);
  const rows = Math.ceil(sizes.length / cols);
  const pad = drop.frame ? FRAME_PAD : 0;
  const noteW = drop.note ? NOTE + ARROW_ROOM : 0;
  const gridH = rows * cellH + (rows - 1) * GAP;
  const blockW = pad * 2 + noteW + cols * cellW + (cols - 1) * GAP;
  const blockH = pad * 2 + Math.max(gridH, drop.note ? NOTE : 0);
  const { x: ox, y: oy } = findFreeSlot(editor, blockW, blockH);

  const frameId = drop.frame ? createShapeId() : null;
  // Children of a frame are positioned relative to it.
  const at = (x: number, y: number) => (frameId ? { x: x - ox, y: y - oy, parentId: frameId } : { x, y });
  const cardIds = drop.citations.map(() => createShapeId());
  const noteId = drop.note ? createShapeId() : null;
  const created: TLShapeId[] = [];

  editor.markHistoryStoppingPoint("board drop");
  editor.run(() => {
    if (frameId) {
      editor.createShape({ id: frameId, type: "frame", x: ox, y: oy, props: { w: blockW, h: blockH, name: drop.frame } });
      created.push(frameId);
    }
    const gridX = ox + pad + noteW;
    const gridY = oy + pad;
    drop.citations.forEach((citation, i) => {
      const x = gridX + (i % cols) * (cellW + GAP);
      const y = gridY + Math.floor(i / cols) * (cellH + GAP);
      editor.createShape<DocCardShape>({ id: cardIds[i], type: "docCard", ...at(x, y), props: { ...sizes[i] }, meta: { path: citation.path, citation } });
      created.push(cardIds[i]);
    });
    if (noteId && drop.note) {
      const noteY = gridY + Math.max(0, (gridH - NOTE) / 2);
      editor.createShape({ id: noteId, type: "note", ...at(ox + pad, noteY), props: { richText: toRichText(drop.note) } });
      created.push(noteId);
      const from = { x: ox + pad + NOTE, y: noteY + NOTE / 2 };
      if (!frameId) cardIds.forEach((cardId, i) => {
        const arrowId = createShapeId();
        const to = { x: gridX + (i % cols) * (cellW + GAP), y: gridY + Math.floor(i / cols) * (cellH + GAP) + sizes[i].h / 2 };
        editor.createShape({ id: arrowId, type: "arrow", ...at(from.x, from.y), props: { start: { x: 0, y: 0 }, end: { x: to.x - from.x, y: to.y - from.y } } });
        const binding = { normalizedAnchor: { x: 0.5, y: 0.5 }, isExact: false, isPrecise: false, snap: "none" as const };
        editor.createBindings([
          { type: "arrow", fromId: arrowId, toId: noteId, props: { ...binding, terminal: "start" } },
          { type: "arrow", fromId: arrowId, toId: cardId, props: { ...binding, terminal: "end" } },
        ]);
        created.push(arrowId);
      });
    }
  });
  editor.select(...created);
  editor.zoomToSelection({ animation: { duration: 200 } });
  return created;
}
