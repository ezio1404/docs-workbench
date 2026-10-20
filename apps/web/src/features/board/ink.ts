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

// Custom ink (legacy, from the board's old color/pen picker; kept so boards
// that use it still render): arbitrary colors and a continuous pen width
// without a custom shape. A shape may carry meta.ink = { light, dark, alpha, width } (every field
// optional); the configured default shape utils below read it through
// getCustomDisplayValues, which tldraw consults for the canvas *and* SVG export,
// in the export's own color mode. props.color keeps the nearest named color, so
// a board opened without this code (or a field missing) still renders sensibly.
// Pen width deliberately does not use the draw shape's `scale`: that is the
// resize factor (it also scales hit-testing, and toSvg divides it back out).

export type BoardInk = { light?: string; dark?: string; alpha?: number; width?: number };

const INK_WIDTH_RANGE = { min: 0.5, max: 32 } as const;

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

/**
 * tldraw's style panel is the only way to style shapes now. A shape with legacy
 * custom ink would ignore a color or size change made there (the ink wins in
 * getCustomDisplayValues), so a user change to color drops the ink's colors
 * and a change to size drops its width. Returns the disposer.
 */
export function registerInkRelease(editor: Editor) {
  return editor.sideEffects.registerBeforeChangeHandler("shape", (prev, next, source) => {
    if (source !== "user") return next;
    const ink = readInk(next);
    if (!ink) return next;
    const before = prev.props as { color?: unknown; size?: unknown };
    const after = next.props as { color?: unknown; size?: unknown };
    const kept: BoardInk = { ...ink };
    if (before.color !== after.color) {
      delete kept.light;
      delete kept.dark;
      delete kept.alpha;
    }
    if (before.size !== after.size) delete kept.width;
    if (Object.keys(kept).length === Object.keys(ink).length) return next;
    // meta must be plain JSON; null = no ink (readInk treats it so).
    return { ...next, meta: { ...next.meta, ink: Object.keys(kept).length > 0 ? kept : null } };
  });
}
