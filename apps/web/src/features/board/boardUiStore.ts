import { create } from "zustand";

import { normalizeHex } from "@/features/board/color";
import { INK_WIDTH_RANGE, type BoardInk } from "@/features/board/ink";
import { DEFAULT_FAVORITES, isPaletteName, type PaletteName } from "@/features/board/palette";

// Board view and pen preferences, per user (this browser profile), persisted in
// localStorage. Kept out of React state at the route: the canvas overlays and
// the picker subscribe to just the fields they draw, and tldraw-side effects
// (grid mode, ink stamping) read it imperatively. Grid mode is tldraw *session*
// state (not saved with the board), so the user's toggle lives here.

export type PaperStyle = "dots" | "ruled" | "graph" | "blank";
export type RulerUnit = "px" | "mm" | "in";
export type CustomInk = { light: string; dark: string; alpha: number };
/** A recent color: a palette name, or a custom light/dark pair. */
export type RecentColor = PaletteName | { light: string; dark: string };

export type BoardUiState = {
  paper: PaperStyle;
  paperTint: boolean;
  grid: boolean; // tldraw isGridMode: snap to the document gridSize
  rulers: boolean;
  units: RulerUnit;
  coordinates: boolean;
  crosshair: boolean;
  favorites: PaletteName[];
  recents: RecentColor[];
  /** Active custom ink for new shapes; null = the named color (tldraw style). */
  customInk: CustomInk | null;
  /** Pen width in px for new strokes; null = follow tldraw's S/M/L/XL size. */
  penWidth: number | null;
};

const STORAGE_KEY = "docs-workbench.board.ui.v1";
const MAX_RECENTS = 8;
const MAX_FAVORITES = 8;

export const BOARD_UI_DEFAULTS: BoardUiState = {
  paper: "dots",
  paperTint: true,
  grid: false,
  rulers: false,
  units: "px",
  coordinates: false,
  crosshair: false,
  favorites: DEFAULT_FAVORITES,
  recents: [],
  customInk: null,
  penWidth: null,
};

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

function readRecent(value: unknown): RecentColor | null {
  if (isPaletteName(value)) return value;
  if (value && typeof value === "object") {
    const { light, dark } = value as Record<string, unknown>;
    const l = typeof light === "string" ? normalizeHex(light) : null;
    const d = typeof dark === "string" ? normalizeHex(dark) : null;
    if (l && d) return { light: l, dark: d };
  }
  return null;
}

function clampWidth(value: number) {
  return Math.min(INK_WIDTH_RANGE.max, Math.max(INK_WIDTH_RANGE.min, value));
}

// Anything unreadable falls back field by field: a corrupt entry must never
// break the board.
function load(): BoardUiState {
  let raw: Record<string, unknown> = {};
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (text) raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    raw = {};
  }
  const d = BOARD_UI_DEFAULTS;
  const favorites = Array.isArray(raw.favorites) ? raw.favorites.filter(isPaletteName).slice(0, MAX_FAVORITES) : [];
  const recents = Array.isArray(raw.recents)
    ? raw.recents.map(readRecent).filter((item): item is RecentColor => item !== null).slice(0, MAX_RECENTS)
    : [];
  const ink = raw.customInk as Record<string, unknown> | null | undefined;
  const inkLight = typeof ink?.light === "string" ? normalizeHex(ink.light) : null;
  const inkDark = typeof ink?.dark === "string" ? normalizeHex(ink.dark) : null;
  const inkAlpha = typeof ink?.alpha === "number" ? Math.min(1, Math.max(0.05, ink.alpha)) : 1;
  return {
    paper: oneOf(raw.paper, ["dots", "ruled", "graph", "blank"] as const, d.paper),
    paperTint: bool(raw.paperTint, d.paperTint),
    grid: bool(raw.grid, d.grid),
    rulers: bool(raw.rulers, d.rulers),
    units: oneOf(raw.units, ["px", "mm", "in"] as const, d.units),
    coordinates: bool(raw.coordinates, d.coordinates),
    crosshair: bool(raw.crosshair, d.crosshair),
    favorites: favorites.length > 0 ? favorites : d.favorites,
    recents,
    customInk: inkLight && inkDark ? { light: inkLight, dark: inkDark, alpha: inkAlpha } : null,
    penWidth: typeof raw.penWidth === "number" && Number.isFinite(raw.penWidth) ? clampWidth(raw.penWidth) : null,
  };
}

export const useBoardUi = create<BoardUiState>(() => load());

// Persist after changes settle (the width slider fires per pixel of drag).
let writeTimer: number | undefined;
useBoardUi.subscribe((state) => {
  window.clearTimeout(writeTimer);
  writeTimer = window.setTimeout(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Private mode / quota: preferences just won't survive a reload.
    }
  }, 200);
});

export function setBoardUi(patch: Partial<BoardUiState>) {
  useBoardUi.setState(patch);
}

export function setPenWidth(width: number | null) {
  useBoardUi.setState({ penWidth: width === null ? null : clampWidth(width) });
}

const sameRecent = (a: RecentColor, b: RecentColor) =>
  typeof a === "string" || typeof b === "string" ? a === b : a.light === b.light && a.dark === b.dark;

export function pushRecentColor(color: RecentColor) {
  const recents = useBoardUi.getState().recents;
  if (recents[0] && sameRecent(recents[0], color)) return;
  useBoardUi.setState({ recents: [color, ...recents.filter((item) => !sameRecent(item, color))].slice(0, MAX_RECENTS) });
}

export function toggleFavorite(name: PaletteName) {
  const favorites = useBoardUi.getState().favorites;
  const next = favorites.includes(name)
    ? favorites.filter((item) => item !== name)
    : [...favorites, name].slice(0, MAX_FAVORITES);
  useBoardUi.setState({ favorites: next.length > 0 ? next : favorites });
}

/** The pen stamped onto new shapes (see registerInkStamp), or null. */
export function currentPen(): BoardInk | null {
  const { customInk, penWidth } = useBoardUi.getState();
  const pen: BoardInk = {};
  if (customInk) Object.assign(pen, customInk.alpha < 1 ? customInk : { light: customInk.light, dark: customInk.dark });
  if (penWidth !== null) pen.width = penWidth;
  return Object.keys(pen).length > 0 ? pen : null;
}
