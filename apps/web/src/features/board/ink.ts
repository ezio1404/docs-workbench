import {
  ArrowShapeUtil,
  DrawShapeUtil,
  GeoShapeUtil,
  HighlightShapeUtil,
  LineShapeUtil,
  TextShapeUtil,
  type Editor,
  type TLDefaultFillStyle,
  type TLShape,
} from "tldraw";

import { flipToDark, flipToLight, mixHex, normalizeHex, withAlpha } from "@/features/board/color";

// Custom ink: arbitrary colors and a continuous pen width without a custom
// shape. A shape may carry meta.ink = { light, dark, alpha, width } (every field
// optional); the configured default shape utils below read it through
// getCustomDisplayValues, which tldraw consults for the canvas *and* SVG export,
// in the export's own color mode. props.color keeps the nearest named color, so
// a board opened without this code (or a field missing) still renders sensibly.
// Pen width deliberately does not use the draw shape's `scale`: that is the
// resize factor (it also scales hit-testing, and toSvg divides it back out).

export type BoardInk = { light?: string; dark?: string; alpha?: number; width?: number };

export const INK_WIDTH_RANGE = { min: 0.5, max: 32 } as const;
export const INK_SHAPE_TYPES = new Set(["draw", "geo", "arrow", "line", "highlight", "text"]);
// Shapes whose stroke width the pen-size slider controls (text has none).
export const INK_WIDTH_TYPES = new Set(["draw", "geo", "arrow", "line", "highlight"]);

/** meta.ink, validated (it is free-form JSON on disk). */
export function readInk(shape: TLShape): BoardInk | null {
  const raw = shape.meta?.ink as Record<string, unknown> | null | undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const ink: BoardInk = {};
  const light = typeof raw.light === "string" ? normalizeHex(raw.light) : null;
  const dark = typeof raw.dark === "string" ? normalizeHex(raw.dark) : null;
  if (light) ink.light = light;
  if (dark) ink.dark = dark;
  if (typeof raw.alpha === "number" && Number.isFinite(raw.alpha)) ink.alpha = Math.min(1, Math.max(0.05, raw.alpha));
  if (typeof raw.width === "number" && Number.isFinite(raw.width)) {
    ink.width = Math.min(INK_WIDTH_RANGE.max, Math.max(INK_WIDTH_RANGE.min, raw.width));
  }
  return Object.keys(ink).length > 0 ? ink : null;
}

/** The ink's base hex for a color mode (deriving the missing variant). */
export function inkHex(ink: BoardInk, mode: "light" | "dark"): string | undefined {
  if (mode === "dark") return ink.dark ?? (ink.light ? flipToDark(ink.light) : undefined);
  return ink.light ?? (ink.dark ? flipToLight(ink.dark) : undefined);
}

// Fill variants mirror tldraw's: "solid" is the pale tint, "fill" the full
// color, pattern / lined-fill a slightly softer stroke color.
function inkFill(hex: string, fill: TLDefaultFillStyle, mode: "light" | "dark", alpha: number) {
  const paper = mode === "dark" ? "#1f1f1f" : "#ffffff";
  switch (fill) {
    case "none":
    case "semi":
      return undefined; // keep tldraw's (transparent / background-colored)
    case "solid":
      return withAlpha(mixHex(hex, paper, 0.82), alpha);
    case "fill":
      return withAlpha(hex, alpha);
    default:
      return withAlpha(mixHex(hex, paper, 0.15), alpha);
  }
}

type Mode = "light" | "dark";

function strokeValues(shape: TLShape, mode: Mode, opts: { fill?: TLDefaultFillStyle } = {}) {
  const ink = readInk(shape);
  if (!ink) return {};
  const out: { strokeColor?: string; strokeWidth?: number; fillColor?: string; patternFillFallbackColor?: string } = {};
  const hex = inkHex(ink, mode);
  const alpha = ink.alpha ?? 1;
  if (hex) {
    out.strokeColor = withAlpha(hex, alpha);
    if (opts.fill) {
      const fillColor = inkFill(hex, opts.fill, mode, alpha);
      if (fillColor) out.fillColor = fillColor;
      out.patternFillFallbackColor = withAlpha(mixHex(hex, mode === "dark" ? "#1f1f1f" : "#ffffff", 0.82), alpha);
    }
  }
  if (ink.width !== undefined) out.strokeWidth = ink.width;
  return out;
}

const DrawInk = DrawShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => strokeValues(shape, mode, { fill: shape.props.fill }),
});

const GeoInk = GeoShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => {
    const values = strokeValues(shape, mode, { fill: shape.props.fill });
    // Corner rounding follows stroke width in tldraw (width x 2).
    return values.strokeWidth === undefined ? values : { ...values, strokeRoundness: values.strokeWidth * 2 };
  },
});

const ArrowInk = ArrowShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => strokeValues(shape, mode, { fill: shape.props.fill }),
});

const LineInk = LineShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => strokeValues(shape, mode),
});

// The highlighter is drawn translucent by tldraw (under/overlay opacities), so
// custom ink only swaps its color and width.
const HighlightInk = HighlightShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => strokeValues(shape, mode),
});

const TextInk = TextShapeUtil.configure({
  getCustomDisplayValues: (_editor, shape, _theme, mode) => {
    const ink = readInk(shape);
    const hex = ink && inkHex(ink, mode);
    return hex ? { color: withAlpha(hex, ink.alpha ?? 1) } : {};
  },
});

/** Replace tldraw's defaults by type (Tldraw merges custom utils over defaults). */
export const inkShapeUtils = [DrawInk, GeoInk, ArrowInk, LineInk, HighlightInk, TextInk];

// Tools that create a fresh shape from the current styles. Pastes, duplicates
// and alt-drag copies happen in the select tool and keep their own ink.
const CREATION_TOOLS = new Set(["draw", "geo", "arrow", "line", "highlight", "text"]);

function isFreshText(shape: TLShape) {
  if (shape.type !== "text") return false;
  const content = (shape.props as { richText?: { content?: { content?: unknown[] }[] } }).richText?.content;
  return !content || content.every((block) => !block.content || block.content.length === 0);
}

/**
 * Stamp the current pen (custom color and/or width) onto shapes the user
 * creates with a drawing tool, or a new empty text (double-click in select).
 * Returns the disposer. `getPen` reads the UI store at creation time.
 */
export function registerInkStamp(editor: Editor, getPen: () => BoardInk | null) {
  return editor.sideEffects.registerBeforeCreateHandler("shape", (shape, source) => {
    if (source !== "user" || !INK_SHAPE_TYPES.has(shape.type) || shape.meta?.ink) return shape;
    if (!CREATION_TOOLS.has(editor.getCurrentToolId()) && !isFreshText(shape)) return shape;
    const pen = getPen();
    if (!pen) return shape;
    const ink: BoardInk = { ...pen };
    if (!INK_WIDTH_TYPES.has(shape.type)) delete ink.width;
    if (Object.keys(ink).length === 0) return shape;
    return { ...shape, meta: { ...shape.meta, ink } };
  });
}

/** Shapes in the selection that take ink (descending into groups). */
export function selectedInkShapes(editor: Editor): TLShape[] {
  const out: TLShape[] = [];
  const visit = (shape: TLShape) => {
    if (shape.type === "group") {
      for (const id of editor.getSortedChildIdsForParent(shape.id)) {
        const child = editor.getShape(id);
        if (child) visit(child);
      }
    } else if (INK_SHAPE_TYPES.has(shape.type)) {
      out.push(shape);
    }
  };
  editor.getSelectedShapes().forEach(visit);
  return out;
}

/** Drop unset fields (meta must be plain JSON: no `undefined` values). */
export function cleanInk(ink: BoardInk | null): BoardInk | null {
  if (!ink) return null;
  const out: BoardInk = {};
  if (ink.light) out.light = ink.light;
  if (ink.dark) out.dark = ink.dark;
  if (ink.alpha !== undefined && ink.alpha < 1) out.alpha = ink.alpha;
  if (ink.width !== undefined) out.width = ink.width;
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Rewrite meta.ink on the given shapes (no-op updates skipped). `next` returns
 * the new ink, null to remove it. meta merges shallowly in updateShapes, so a
 * removed ink is stored as ink: null, which readInk treats as no ink.
 */
export function updateInk(editor: Editor, shapes: TLShape[], next: (ink: BoardInk | null, shape: TLShape) => BoardInk | null) {
  const updates = [];
  for (const shape of shapes) {
    const current = readInk(shape);
    const ink = cleanInk(next(current, shape));
    if (JSON.stringify(ink) === JSON.stringify(current)) continue;
    updates.push({ id: shape.id, type: shape.type, meta: { ink } });
  }
  if (updates.length > 0) editor.updateShapes(updates);
}

/** Stroke width tldraw draws for a size style (theme.strokeWidth 2 x STROKE_SIZES). */
export const SIZE_WIDTH: Record<string, number> = { s: 2, m: 3.5, l: 5, xl: 10 };
