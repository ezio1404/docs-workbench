// Curated system-font-stack presets shared by the typography settings UI and
// the CSS-var applier. No webfonts are bundled — each preset is a stack of
// fonts already present on common OSes, so it degrades gracefully.

export type FontKey =
  | "sans"
  | "system"
  | "serif"
  | "mono"
  // Fast-Font (MIT): bionic-style reading baked into the font via OpenType
  // contextual alternates (calt), so the prefix-bolding is glyph-level — no
  // markup, clean copy/paste. @font-face declarations live in index.css.
  | "fast-sans"
  | "fast-serif"
  | "fast-mono"
  | "fast-dyslexic";

const FONT_STACKS: Record<FontKey, string> = {
  // Current app default (matches the original body stack in index.css).
  sans: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'ui-serif, "Iowan Old Style", Georgia, Charter, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, "JetBrains Mono", "Cascadia Code", "Fira Code", Menlo, Consolas, "Liberation Mono", monospace',
  "fast-sans": '"Fast Sans", Inter, ui-sans-serif, system-ui, sans-serif',
  "fast-serif": '"Fast Serif", ui-serif, Georgia, serif',
  "fast-mono": '"Fast Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  "fast-dyslexic": '"Fast OpenDyslexic", Inter, ui-sans-serif, system-ui, sans-serif',
};

export const FONT_LABELS: Record<FontKey, string> = {
  sans: "Sans",
  system: "System",
  serif: "Serif",
  mono: "Mono",
  "fast-sans": "Fast Sans",
  "fast-serif": "Fast Serif",
  "fast-mono": "Fast Mono",
  "fast-dyslexic": "Fast Dyslexic",
};

// Per-target option lists (order = display order in the segmented control).
// Fast fonts are reading-only: they're a built-in bionic alternative to the
// JS toggle and only make sense on the rendered document.
export const SYSTEM_FONT_OPTIONS: FontKey[] = ["sans", "system", "serif"];
export const READING_FONT_OPTIONS: FontKey[] = ["sans", "serif", "system", "mono"];
// Fast (bionic) fonts shown as a separate control so they don't crowd the
// regular reading fonts; selecting one bakes in the prefix-bolding.
export const READING_FAST_FONT_OPTIONS: FontKey[] = ["fast-sans", "fast-serif", "fast-mono", "fast-dyslexic"];
export const EDITOR_FONT_OPTIONS: FontKey[] = ["mono", "sans", "serif"];

// Fast fonts already bold word-prefixes via OpenType calt, so the JS bionic
// transform must not also run (it would double-bold) — callers disable it.
export function isFastFont(key: FontKey): boolean {
  return key.startsWith("fast-");
}

export function isFontKey(value: unknown): value is FontKey {
  return typeof value === "string" && value in FONT_STACKS;
}

export function resolveFontStack(key: FontKey): string {
  return FONT_STACKS[key];
}
