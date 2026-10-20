import { create } from "zustand";

// Board measuring preferences (rulers, cursor coordinates, crosshair), per user
// (this browser profile), persisted in localStorage. Kept out of React state at
// the route: each overlay subscribes to just the field it draws. Everything
// else (grid, snapping, styles) is tldraw's own UI and state.

export type RulerUnit = "px" | "mm" | "in";

export type BoardUiState = {
  rulers: boolean;
  units: RulerUnit;
  coordinates: boolean;
  crosshair: boolean;
};

const STORAGE_KEY = "docs-workbench.board.ui.v1";

export const BOARD_UI_DEFAULTS: BoardUiState = { rulers: false, units: "px", coordinates: false, crosshair: false };

const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

// Anything unreadable falls back field by field: a corrupt entry must never
// break the board. Fields from older versions (paper, pen, colors) are ignored.
function load(): BoardUiState {
  let raw: Record<string, unknown> = {};
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    if (text) raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    raw = {};
  }
  const d = BOARD_UI_DEFAULTS;
  return {
    rulers: bool(raw.rulers, d.rulers),
    units: (["px", "mm", "in"] as const).includes(raw.units as RulerUnit) ? (raw.units as RulerUnit) : d.units,
    coordinates: bool(raw.coordinates, d.coordinates),
    crosshair: bool(raw.crosshair, d.crosshair),
  };
}

export const useBoardUi = create<BoardUiState>(() => load());

useBoardUi.subscribe((state) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode / quota: preferences just won't survive a reload.
  }
});

export function setBoardUi(patch: Partial<BoardUiState>) {
  useBoardUi.setState(patch);
}
