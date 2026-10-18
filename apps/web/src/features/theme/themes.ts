import type { ThemeFamily, ThemeVariant } from "@/features/persistence/workspaceStorage";

// Theme registry (ADR-007). This is the typed catalog of what themes exist and
// how they map to the data-theme/data-variant attributes on <html>; the token
// VALUES live in index.css keyed by those attributes. The catalog drives the
// ThemeProvider's normalization and the Settings → Appearance picker (Phase 4).

export type ThemeVariantOption = {
  id: ThemeVariant;
  label: string;
};

export type ThemeFamilyOption = {
  id: ThemeFamily;
  label: string;
  description: string;
  // A small swatch (canvas/accent) for picker cards; CSS still owns the real
  // tokens. Kept as hex so the picker can render without applying the theme.
  swatch: { light: string; dark: string };
  // Dark-mode sub-palettes. Light mode is always the single "default" table, so
  // only dark variants need listing. Every family includes "default".
  darkVariants: ThemeVariantOption[];
};

export const THEME_FAMILIES: ThemeFamilyOption[] = [
  {
    id: "github",
    label: "GitHub",
    description: "GitHub's Primer palette — crisp, high-contrast, developer-familiar.",
    swatch: { light: "#ffffff", dark: "#0d1117" },
    darkVariants: [
      { id: "default", label: "Dark" },
      { id: "dimmed", label: "Dark Dimmed" },
    ],
  },
  {
    id: "warm",
    label: "Warm",
    description: "The original Docs Workbench look — soft, paper-warm light and a calm dark.",
    swatch: { light: "#f7f4ee", dark: "#1a1d24" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
  {
    id: "nord",
    label: "Nord",
    description: "Arctic, north-bluish palette — cool Polar Night dark and Snow Storm light.",
    swatch: { light: "#eceff4", dark: "#2e3440" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
  {
    id: "catppuccin",
    label: "Catppuccin",
    description: "Soothing pastel theme — Latte in light, Mocha in dark.",
    swatch: { light: "#eff1f5", dark: "#1e1e2e" },
    darkVariants: [
      { id: "default", label: "Dark" },
      { id: "macchiato", label: "Macchiato" },
    ],
  },
  {
    id: "solarized",
    label: "Solarized",
    description: "Ethan Schoonover's precision palette — low-glare, balanced contrast.",
    swatch: { light: "#fdf6e3", dark: "#002b36" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    description: "Neon-lit night colors — deep blue dark and a crisp Day light.",
    swatch: { light: "#e1e2e7", dark: "#1a1b26" },
    darkVariants: [
      { id: "default", label: "Dark" },
      { id: "storm", label: "Storm" },
    ],
  },
  {
    id: "one",
    label: "One",
    description: "Atom's One palette — clean, balanced One Light and One Dark.",
    swatch: { light: "#fafafa", dark: "#282c34" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
  {
    id: "gruvbox",
    label: "Gruvbox",
    description: "Retro, warm earth tones — high-contrast and easy on the eyes.",
    swatch: { light: "#fbf1c7", dark: "#282828" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
  {
    id: "rose-pine",
    label: "Rosé Pine",
    description: "Muted florals — all natural pine, foam, and rose; Dawn light, Moon dark.",
    swatch: { light: "#faf4ed", dark: "#191724" },
    darkVariants: [
      { id: "default", label: "Dark" },
      { id: "moon", label: "Moon" },
    ],
  },
  {
    id: "everforest",
    label: "Everforest",
    description: "Green-based and easy on the eyes — forest calm.",
    swatch: { light: "#fdf6e3", dark: "#2d353b" },
    darkVariants: [{ id: "default", label: "Dark" }],
  },
];

export function themeFamily(family: ThemeFamily): ThemeFamilyOption {
  return THEME_FAMILIES.find((entry) => entry.id === family) ?? THEME_FAMILIES[0];
}

// A variant is only meaningful if the active family offers it; otherwise fall
// back to "default" so a stale stored variant can't strand a family on an
// undefined sub-table.
export function resolveVariant(family: ThemeFamily, variant: ThemeVariant): ThemeVariant {
  return themeFamily(family).darkVariants.some((entry) => entry.id === variant) ? variant : "default";
}
