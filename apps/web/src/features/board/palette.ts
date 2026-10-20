import { DEFAULT_THEME, type TLDefaultColor, type TLDefaultColorStyle, type TLTheme, type TLThemes } from "tldraw";

import { hexToOklch, mixHex, oklchToHex, shiftLightness } from "@/features/board/color";

// The board's curated palette: tldraw's 13 named colors (values kept, so
// existing boards look the same) plus 11 more, each with a light and a dark
// value. RULE: never remove or rename a name here. A shape stores its color by
// name, and the schema validates it against this list — a board that uses a
// dropped name would fail to load.
declare module "@tldraw/tlschema" {
  interface TLThemeDefaultColors {
    slate: TLDefaultColor;
    navy: TLDefaultColor;
    indigo: TLDefaultColor;
    teal: TLDefaultColor;
    cyan: TLDefaultColor;
    lime: TLDefaultColor;
    olive: TLDefaultColor;
    amber: TLDefaultColor;
    brown: TLDefaultColor;
    pink: TLDefaultColor;
    magenta: TLDefaultColor;
  }
}

// Softer dark-mode ink (owner feedback: tldraw's #f2f2f2 was harsh next to VS
// Code's #cccccc editor text).
const SOFT_DARK_INK = "#cccccc";
const SOFT_DARK_LABEL = "#d6d6d6";

// [light solid, dark solid] for the added names; every other variant is derived
// the way tldraw's own palette relates them (lighter lined fill, pale frame
// fill, mid note fill, vivid highlighter).
const ADDED: Record<string, [string, string]> = {
  slate: ["#5b6b7f", "#8e9bb0"],
  navy: ["#25408f", "#6f8ae0"],
  indigo: ["#4c3fd1", "#8077f2"],
  teal: ["#0f9a8f", "#2fc0b2"],
  cyan: ["#0aa2c0", "#3cc8e0"],
  lime: ["#7cb518", "#a3d443"],
  olive: ["#7a7d1e", "#b2b552"],
  amber: ["#c98a00", "#e8ad2c"],
  brown: ["#8d5a3b", "#c08a63"],
  pink: ["#e64fa1", "#f17cbc"],
  magenta: ["#c2188f", "#e255b4"],
};

function lightVariants(solid: string): TLDefaultColor {
  const { c, h } = hexToOklch(solid);
  const soft = mixHex(solid, "#ffffff", 0.15);
  const highlight = oklchToHex({ l: 0.86, c: Math.max(c, 0.15), h });
  return {
    solid,
    fill: solid,
    linedFill: soft,
    semi: mixHex(solid, "#ffffff", 0.82),
    pattern: soft,
    frameHeadingStroke: soft,
    frameHeadingFill: mixHex(solid, "#ffffff", 0.97),
    frameStroke: soft,
    frameFill: mixHex(solid, "#ffffff", 0.97),
    frameText: "#000000",
    noteFill: oklchToHex({ l: 0.8, c: c * 0.8, h }),
    noteText: "#000000",
    highlightSrgb: highlight,
    highlightP3: highlight,
  };
}

function darkVariants(solid: string): TLDefaultColor {
  const { c, h } = hexToOklch(solid);
  const highlight = oklchToHex({ l: 0.6, c: Math.max(c, 0.14), h });
  return {
    solid,
    fill: solid,
    linedFill: shiftLightness(solid, -0.06),
    semi: mixHex(solid, "#1f1f1f", 0.82),
    pattern: mixHex(solid, "#000000", 0.35),
    frameHeadingStroke: mixHex(solid, "#000000", 0.45),
    frameHeadingFill: mixHex(solid, "#000000", 0.8),
    frameStroke: mixHex(solid, "#000000", 0.45),
    frameFill: mixHex(solid, "#000000", 0.9),
    frameText: SOFT_DARK_LABEL,
    noteFill: mixHex(solid, "#000000", 0.45),
    noteText: SOFT_DARK_LABEL,
    highlightSrgb: highlight,
    highlightP3: highlight,
  };
}

type Palette = Record<string, TLDefaultColor | string>;

function buildTheme(): TLTheme {
  const light: Palette = { ...DEFAULT_THEME.colors.light };
  const dark: Palette = { ...DEFAULT_THEME.colors.dark, text: SOFT_DARK_INK };
  // Soften the dark-mode text of tldraw's own colors too (labels, notes, frames).
  for (const [name, value] of Object.entries(dark)) {
    if (typeof value !== "object") continue;
    dark[name] = {
      ...value,
      frameText: value.frameText === "#f2f2f2" ? SOFT_DARK_LABEL : value.frameText,
      noteText: value.noteText === "#f2f2f2" ? SOFT_DARK_LABEL : value.noteText,
    };
  }
  const black = dark.black as TLDefaultColor;
  dark.black = { ...black, solid: SOFT_DARK_INK, fill: SOFT_DARK_INK, linedFill: "#e0e0e0" };
  for (const [name, [lightSolid, darkSolid]] of Object.entries(ADDED)) {
    light[name] = lightVariants(lightSolid);
    dark[name] = darkVariants(darkSolid);
  }
  return { ...DEFAULT_THEME, colors: { light, dark } as unknown as TLTheme["colors"] };
}

const BOARD_THEME = buildTheme();

// Module-level and never rebuilt: <Tldraw themes> re-registers the color names
// on every render (dropping names missing from the prop), and a new identity
// would also rebuild the local store. One constant avoids both.
export const boardThemes: Partial<TLThemes> = { default: BOARD_THEME };
