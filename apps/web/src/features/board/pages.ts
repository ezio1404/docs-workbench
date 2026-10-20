import { createShapeId, useValue, type Editor, type TLFrameShape, type TLShapeId } from "tldraw";

// Pages are plain tldraw frames: the artboard and the export unit. Any frame
// on the canvas counts, including hand-drawn ones; "Add page" just creates one
// at a preset size. Sizes are CSS px at 96 px/in, so 1 frame px = 1 printed px.

export type Orientation = "portrait" | "landscape";
export type PagePreset = { id: string; label: string; group: "Paper" | "Device"; w: number; h: number };

export const PAGE_PRESETS: PagePreset[] = [
  { id: "a4", label: "A4", group: "Paper", w: 794, h: 1123 },
  { id: "a3", label: "A3", group: "Paper", w: 1123, h: 1587 },
  { id: "letter", label: "Letter", group: "Paper", w: 816, h: 1056 },
  { id: "legal", label: "Legal", group: "Paper", w: 816, h: 1344 },
  { id: "phone", label: "Phone", group: "Device", w: 393, h: 852 },
  { id: "tablet", label: "Tablet", group: "Device", w: 820, h: 1180 },
  { id: "desktop", label: "Desktop", group: "Device", w: 1440, h: 900 },
  { id: "fhd", label: "1080p", group: "Device", w: 1920, h: 1080 },
];
export const PAPER_PRESETS = PAGE_PRESETS.filter((preset) => preset.group === "Paper");

export function presetSize(preset: PagePreset, orientation: Orientation) {
  const [short, long] = [Math.min(preset.w, preset.h), Math.max(preset.w, preset.h)];
  return orientation === "portrait" ? { w: short, h: long } : { w: long, h: short };
}

export type BoardPage = { id: TLShapeId; name: string; w: number; h: number };

// Top-level frames in z-order (= creation order unless reordered).
export function getPages(editor: Editor): BoardPage[] {
  return editor
    .getSortedChildIdsForParent(editor.getCurrentPageId())
    .map((id) => editor.getShape(id))
    .filter((shape): shape is TLFrameShape => shape?.type === "frame")
    .map((frame) => ({ id: frame.id, name: frame.props.name || "Untitled page", w: frame.props.w, h: frame.props.h }));
}

export function usePages(editor: Editor | null) {
  return useValue("board pages", () => (editor ? getPages(editor) : []), [editor]);
}

const GAP = 80;

// Right of the last page (top-aligned), else right of everything, else in view.
export function addPage(editor: Editor, preset: PagePreset, orientation: Orientation) {
  const { w, h } = presetSize(preset, orientation);
  const pages = getPages(editor);
  const last = pages.length ? editor.getShapePageBounds(pages[pages.length - 1].id) : undefined;
  const content = editor.getCurrentPageBounds();
  const view = editor.getViewportPageBounds();
  const x = last ? last.maxX + GAP : content ? content.maxX + GAP : view.minX + 64;
  const y = last ? last.minY : content ? content.minY : view.minY + 64;
  const id = createShapeId();
  editor.createShape<TLFrameShape>({ id, type: "frame", x, y, props: { w, h, name: `${preset.label} ${orientation}` } });
  goToPage(editor, id);
  return id;
}

export function goToPage(editor: Editor, id: TLShapeId) {
  const bounds = editor.getShapePageBounds(id);
  if (bounds) editor.zoomToBounds(bounds, { inset: 64, animation: { duration: 200 } });
  editor.select(id);
}
