// Small OKLCH toolkit for the board's palette and custom ink (no color library:
// the board only needs hex <-> OKLCH, a light/dark lightness flip, mixing and a
// nearest-color search). Formulas: Björn Ottosson's OKLab (2020), sRGB D65.

export type Oklch = { l: number; c: number; h: number };
type Rgb = [number, number, number]; // 0..1, gamma-encoded sRGB

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#abc" / "abc" / "#aabbcc" -> "#aabbcc"; null when it isn't a hex color. */
export function normalizeHex(input: string): string | null {
  const match = HEX_RE.exec(input.trim());
  if (!match) return null;
  const raw = match[1].length === 3 ? [...match[1]].map((ch) => ch + ch).join("") : match[1];
  return `#${raw.toLowerCase()}`;
}

function hexToRgb(hex: string): Rgb {
  const value = normalizeHex(hex) ?? "#000000";
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as Rgb;
}

function rgbToHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(clamp(c, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}`;
}

function rgbToOklab([r, g, b]: Rgb): [number, number, number] {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// Linear-light result, possibly out of [0, 1] (the caller gamut-maps).
function oklabToLinear(L: number, a: number, b: number): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklch(hex: string): Oklch {
  const [l, a, b] = rgbToOklab(hexToRgb(hex));
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { l, c: Math.hypot(a, b), h: h < 0 ? h + 360 : h };
}

/** OKLCH -> hex, keeping lightness and hue and lowering chroma until it fits sRGB. */
export function oklchToHex({ l, c, h }: Oklch): string {
  const rad = (h * Math.PI) / 180;
  const L = clamp(l, 0, 1);
  const inGamut = (rgb: Rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);
  let chroma = Math.max(0, c);
  let rgb = oklabToLinear(L, chroma * Math.cos(rad), chroma * Math.sin(rad));
  for (let i = 0; i < 24 && !inGamut(rgb); i++) {
    chroma *= 0.9;
    rgb = oklabToLinear(L, chroma * Math.cos(rad), chroma * Math.sin(rad));
  }
  return rgbToHex(rgb.map((v) => toGamma(clamp(v, 0, 1))) as Rgb);
}

// Near-neutral colors flip their lightness (dark ink on light paper -> light ink
// on dark paper; black lands on a soft ~#cccccc, never pure white). Saturated
// colors keep their hue and stay in a band that reads on both papers. The
// weight blends the two so there is no visible jump at some chroma threshold.
const chromaWeight = (c: number) => clamp(c / 0.12, 0, 1);

export function flipToDark(hex: string): string {
  const { l, c, h } = hexToOklch(hex);
  const w = chromaWeight(c);
  const neutral = 0.845 - 0.565 * l;
  const chromatic = clamp(l + 0.04, 0.64, 0.86);
  return oklchToHex({ l: (1 - w) * neutral + w * chromatic, c: c * 0.92, h });
}

export function flipToLight(hex: string): string {
  const { l, c, h } = hexToOklch(hex);
  const w = chromaWeight(c);
  const neutral = clamp((0.845 - l) / 0.565, 0, 1);
  const chromatic = clamp(l - 0.04, 0.32, 0.7);
  return oklchToHex({ l: (1 - w) * neutral + w * chromatic, c: Math.min(0.37, c / 0.92), h });
}

/** Both variants for a color picked while the canvas showed `pickedIn`. */
export function deriveInkPair(hex: string, pickedIn: "light" | "dark") {
  const picked = normalizeHex(hex) ?? "#000000";
  return pickedIn === "light"
    ? { light: picked, dark: flipToDark(picked) }
    : { light: flipToLight(picked), dark: picked };
}

/** Mix in OKLab: t = 0 -> a, t = 1 -> b. */
export function mixHex(a: string, b: string, t: number): string {
  const [la, aa, ba] = rgbToOklab(hexToRgb(a));
  const [lb, ab, bb] = rgbToOklab(hexToRgb(b));
  const lin = oklabToLinear(la + (lb - la) * t, aa + (ab - aa) * t, ba + (bb - ba) * t);
  return rgbToHex(lin.map((v) => toGamma(clamp(v, 0, 1))) as Rgb);
}

export function shiftLightness(hex: string, delta: number, chromaScale = 1): string {
  const { l, c, h } = hexToOklch(hex);
  return oklchToHex({ l: l + delta, c: c * chromaScale, h });
}

/** CSS color with alpha; plain hex when opaque (keeps exported SVG simple). */
export function withAlpha(hex: string, alpha: number): string {
  if (alpha >= 1) return hex;
  const [r, g, b] = hexToRgb(hex).map((c) => Math.round(c * 255));
  return `rgba(${r}, ${g}, ${b}, ${Math.round(clamp(alpha, 0, 1) * 1000) / 1000})`;
}

export function oklabDistance(a: string, b: string): number {
  const [la, aa, ba] = rgbToOklab(hexToRgb(a));
  const [lb, ab, bb] = rgbToOklab(hexToRgb(b));
  return Math.hypot(la - lb, aa - ab, ba - bb);
}
