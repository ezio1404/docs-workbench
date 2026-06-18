import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  loadReadingSettings,
  loadThemeAppearance,
  loadThemeChrome,
  loadThemeMode,
  saveReadingSettings,
  saveThemeAppearance,
  saveThemeChrome,
  saveThemeMode,
  type ReadingSettings,
  type ThemeAppearance,
  type ThemeChrome,
  type ThemeFamily,
  type ThemeMode,
  type ThemeVariant,
} from "@/features/persistence/workspaceStorage";
import { resolveFontStack } from "@/features/theme/fontPresets";
import { resolveVariant } from "@/features/theme/themes";

export type { ReadingSettings, ThemeChrome, ThemeFamily, ThemeMode, ThemeVariant };

type ThemeContextValue = {
  dark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  setDark: (value: boolean) => void;
  toggleTheme: () => void;
  family: ThemeFamily;
  variant: ThemeVariant;
  setFamily: (family: ThemeFamily) => void;
  setVariant: (variant: ThemeVariant) => void;
  chrome: ThemeChrome;
  setChrome: (value: Partial<ThemeChrome>) => void;
  getReadingSettings: () => ReadingSettings;
  updateReadingSettings: (value: Partial<ReadingSettings>) => ReadingSettings;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function prefersDark() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

// Reading settings are applied as CSS variables and held in a ref, never in
// React state: dragging a typography control must not re-render the reader.
function applyReadingSettings(settings: ReadingSettings) {
  const root = document.documentElement.style;
  // System (chrome) font: scales the fluid root font-size. Reading text below
  // is kept independent of this so the two controls don't drag each other.
  root.setProperty("--ui-scale", String(settings.systemFontSize / 16));
  // Reading font is expressed relative to the (ui-scaled) root but divides the
  // ui-scale back out, so it tracks the viewport without inheriting the system
  // font size. 16 maps back to the unscaled fluid base.
  root.setProperty("--reading-font-size", `${settings.fontSize / settings.systemFontSize}rem`);
  root.setProperty("--reading-line-height", String(settings.lineHeight));
  // width 0 = Auto: clear the inline override so .markdown-body falls back to
  // the responsive --reading-measure-auto default. >0 is an explicit ch cap.
  if (settings.width > 0) {
    root.setProperty("--reading-width", `${settings.width}ch`);
  } else {
    root.removeProperty("--reading-width");
  }
  // Layout mode is read by CSS: "full" drops the centered measure cap so text
  // fills the middle column (still bounded on 4k by --reading-full-max).
  document.documentElement.dataset.readingWidthMode = settings.widthMode;
  // Font families for the three surfaces. CSS (.cm-content, .markdown-body, body)
  // reads these vars at paint time, so switching updates live with no re-render.
  root.setProperty("--app-font", resolveFontStack(settings.systemFont));
  root.setProperty("--reading-font-family", resolveFontStack(settings.readingFont));
  root.setProperty("--editor-font-family", resolveFontStack(settings.editorFont));
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(loadThemeMode);
  const [systemDark, setSystemDark] = useState(prefersDark);
  const [appearance, setAppearanceState] = useState<ThemeAppearance>(loadThemeAppearance);
  const [chrome, setChromeState] = useState<ThemeChrome>(loadThemeChrome);
  const dark = themeMode === "auto" ? systemDark : themeMode === "dark";
  const { family, variant } = appearance;

  const readingSettingsRef = useRef<ReadingSettings | null>(null);
  if (readingSettingsRef.current === null) {
    readingSettingsRef.current = loadReadingSettings();
  }

  // Track the OS color scheme only matters while "auto" is selected, but the
  // listener is cheap to keep mounted and avoids a stale read on switch.
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!media) return;
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  // Family/variant select the palette table in index.css. The variant only
  // matters in dark mode (e.g. GitHub "dimmed"), but we always write it; the
  // CSS dimmed rule simply doesn't match in light mode.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = family;
    root.dataset.variant = resolveVariant(family, variant);
  }, [family, variant]);

  // Chrome toggles are written as data-attributes on <html>; index.css owns the
  // visual effect (sidebar tint, hidden tree chevrons) so no component re-renders.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.chromeSidebarTint = chrome.sidebarTint ? "on" : "off";
    root.dataset.chromeTreeArrows = chrome.treeArrows ? "on" : "off";
    root.dataset.chromeReaderShadows = chrome.readerEdgeShadows ? "on" : "off";
  }, [chrome]);

  useEffect(() => {
    applyReadingSettings(readingSettingsRef.current as ReadingSettings);
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    saveThemeMode(mode);
  }, []);

  const setDark = useCallback((value: boolean) => setThemeMode(value ? "dark" : "light"), [setThemeMode]);

  const toggleTheme = useCallback(() => setThemeMode(dark ? "light" : "dark"), [dark, setThemeMode]);

  const setFamily = useCallback((next: ThemeFamily) => {
    setAppearanceState((current) => {
      const updated: ThemeAppearance = { family: next, variant: resolveVariant(next, current.variant) };
      saveThemeAppearance(updated);
      return updated;
    });
  }, []);

  const setVariant = useCallback((next: ThemeVariant) => {
    setAppearanceState((current) => {
      const updated: ThemeAppearance = { family: current.family, variant: resolveVariant(current.family, next) };
      saveThemeAppearance(updated);
      return updated;
    });
  }, []);

  const setChrome = useCallback((value: Partial<ThemeChrome>) => {
    setChromeState((current) => {
      const updated: ThemeChrome = { ...current, ...value };
      saveThemeChrome(updated);
      return updated;
    });
  }, []);

  const getReadingSettings = useCallback(() => readingSettingsRef.current as ReadingSettings, []);

  const updateReadingSettings = useCallback((value: Partial<ReadingSettings>) => {
    const next = { ...(readingSettingsRef.current as ReadingSettings), ...value };
    readingSettingsRef.current = next;
    applyReadingSettings(next);
    saveReadingSettings(next);
    return next;
  }, []);

  const value = useMemo(
    () => ({
      dark,
      themeMode,
      setThemeMode,
      setDark,
      toggleTheme,
      family,
      variant,
      setFamily,
      setVariant,
      chrome,
      setChrome,
      getReadingSettings,
      updateReadingSettings,
    }),
    [
      dark,
      themeMode,
      setThemeMode,
      setDark,
      toggleTheme,
      family,
      variant,
      setFamily,
      setVariant,
      chrome,
      setChrome,
      getReadingSettings,
      updateReadingSettings,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}
