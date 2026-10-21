import type { CompareMode, PathEntry } from "@/lib/api";
import type { CurrentSubject, TreeSortDir, TreeSortMode, WorkspacePage } from "@/lib/workbench";
import { type FontKey, isFontKey } from "@/features/theme/fontPresets";

export const WORKSPACE_PAGES: WorkspacePage[] = ["reader", "compare", "search", "ask", "board"];
export const LAST_WORKSPACE_KEY = "docs-workbench.last-workspace.v1";

export type StoredWorkspaceState = {
  activePage: WorkspacePage;
  activePath: string | null;
  currentSubject: CurrentSubject | null;
  openTabs: string[];
  compareLimit: number;
  compareMode: CompareMode;
  compareTargetName: string;
  baseCompareSource: string;
  selectedCompareSources: string[];
  selectedCompareFiles: Record<string, string>;
  syncScroll: boolean;
  readerScrollByPath: Record<string, number>;
  recentFiles: string[];
  pinnedDocs: string[];
};

// Reading layout: "standard" keeps the calm centered measure cap; "full" lets
// the text fill the whole middle section (bounded on 4k by --reading-full-max).
export type ReadingWidthMode = "standard" | "full";

// Reading typography is a user-level preference, not per-vault workspace
// state, so it persists under its own key instead of the vault snapshot.
export type ReadingSettings = {
  // Interface/chrome font size (sidebars, tabs, toolbars), independent of the
  // reading text below. Nominal px @ base; scales fluidly with the viewport.
  systemFontSize: number;
  fontSize: number;
  lineHeight: number;
  width: number;
  widthMode: ReadingWidthMode;
  // Font-family presets (keys into fontPresets) for the three independent
  // surfaces: UI chrome, CM6 editor, and the markdown reading body.
  systemFont: FontKey;
  editorFont: FontKey;
  readingFont: FontKey;
};

// Reading measure (line length) used when width is "Auto" (the 0 sentinel).
// Kept in sync with --reading-measure-auto in index.css; the popover uses it
// as the explicit starting value when a user turns Auto off.
export const READING_MEASURE_DEFAULT_CH = 76;

export const DEFAULT_READING_SETTINGS: ReadingSettings = {
  systemFontSize: 16,
  fontSize: 16,
  lineHeight: 1.5,
  // 0 = Auto: follow the responsive --reading-measure-auto default instead of
  // running text full-bleed on wide displays. >0 is an explicit ch override.
  width: 0,
  // "standard" keeps the calm centered measure; "full" fills the middle column.
  widthMode: "standard",
  // Defaults preserve the current look: Inter sans for chrome + prose, mono editor.
  systemFont: "sans",
  editorFont: "mono",
  readingFont: "sans",
};

function normalizeWidthMode(value: unknown): ReadingWidthMode {
  return value === "full" ? "full" : "standard";
}

export const READING_SETTINGS_BOUNDS = {
  systemFontSize: { min: 12, max: 22 },
  fontSize: { min: 13, max: 22 },
  lineHeight: { min: 1.2, max: 2.2 },
  width: { min: 0, max: 120 },
} as const;

const READING_SETTINGS_KEY = "docs-workbench.reading-settings.v1";

function clampReadingValue(value: unknown, fallback: number, bounds: { min: number; max: number }) {
  const parsed = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(bounds.max, Math.max(bounds.min, parsed));
}

export function loadReadingSettings(): ReadingSettings {
  try {
    const raw = window.localStorage.getItem(READING_SETTINGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ReadingSettings>) : {};
    return {
      systemFontSize: clampReadingValue(
        parsed.systemFontSize,
        DEFAULT_READING_SETTINGS.systemFontSize,
        READING_SETTINGS_BOUNDS.systemFontSize,
      ),
      fontSize: clampReadingValue(parsed.fontSize, DEFAULT_READING_SETTINGS.fontSize, READING_SETTINGS_BOUNDS.fontSize),
      lineHeight: clampReadingValue(parsed.lineHeight, DEFAULT_READING_SETTINGS.lineHeight, READING_SETTINGS_BOUNDS.lineHeight),
      width: clampReadingValue(parsed.width, DEFAULT_READING_SETTINGS.width, READING_SETTINGS_BOUNDS.width),
      widthMode: normalizeWidthMode(parsed.widthMode),
      systemFont: isFontKey(parsed.systemFont) ? parsed.systemFont : DEFAULT_READING_SETTINGS.systemFont,
      editorFont: isFontKey(parsed.editorFont) ? parsed.editorFont : DEFAULT_READING_SETTINGS.editorFont,
      readingFont: isFontKey(parsed.readingFont) ? parsed.readingFont : DEFAULT_READING_SETTINGS.readingFont,
    };
  } catch {
    return { ...DEFAULT_READING_SETTINGS };
  }
}

export function saveReadingSettings(settings: ReadingSettings) {
  try {
    window.localStorage.setItem(READING_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Browser storage can be disabled or full; typography still applies live.
  }
}

// Theme mode is a device-level preference: "auto" follows the OS color scheme,
// "light"/"dark" pin it. Stored separately from the per-vault workspace snapshot.
export type ThemeMode = "light" | "dark" | "auto";

const THEME_MODE_KEY = "docs-workbench.theme-mode.v1";

export function loadThemeMode(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_MODE_KEY);
    return raw === "dark" || raw === "auto" ? raw : "light";
  } catch {
    return "light";
  }
}

export function saveThemeMode(mode: ThemeMode) {
  try {
    window.localStorage.setItem(THEME_MODE_KEY, mode);
  } catch {
    // Browser storage can be disabled; the theme still applies for the session.
  }
}

// Theme family + variant (ADR-007). Family picks the palette (GitHub, Warm);
// variant selects a sub-table that only applies in dark mode (e.g. GitHub's
// "dimmed"). Like the mode, this is a device-level preference stored under its
// own key rather than the per-vault snapshot.
export type ThemeFamily =
  | "warm"
  | "github"
  | "nord"
  | "catppuccin"
  | "solarized"
  | "tokyo-night"
  | "one"
  | "gruvbox"
  | "rose-pine"
  | "everforest";
export type ThemeVariant = "default" | "dimmed" | "macchiato" | "moon" | "storm";

const THEME_FAMILY_IDS: readonly ThemeFamily[] = [
  "warm",
  "github",
  "nord",
  "catppuccin",
  "solarized",
  "tokyo-night",
  "one",
  "gruvbox",
  "rose-pine",
  "everforest",
];

const THEME_VARIANT_IDS: readonly ThemeVariant[] = ["default", "dimmed", "macchiato", "moon", "storm"];

export type ThemeAppearance = {
  family: ThemeFamily;
  variant: ThemeVariant;
};

export const DEFAULT_THEME_APPEARANCE: ThemeAppearance = { family: "warm", variant: "default" };

const THEME_APPEARANCE_KEY = "docs-workbench.theme-appearance.v1";

function normalizeFamily(value: unknown): ThemeFamily {
  return THEME_FAMILY_IDS.includes(value as ThemeFamily) ? (value as ThemeFamily) : "warm";
}

function normalizeVariant(value: unknown): ThemeVariant {
  // Whitelist known ids; resolveVariant() later narrows to what the family offers.
  return THEME_VARIANT_IDS.includes(value as ThemeVariant) ? (value as ThemeVariant) : "default";
}

export function loadThemeAppearance(): ThemeAppearance {
  try {
    const raw = window.localStorage.getItem(THEME_APPEARANCE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ThemeAppearance>) : {};
    return { family: normalizeFamily(parsed.family), variant: normalizeVariant(parsed.variant) };
  } catch {
    return { ...DEFAULT_THEME_APPEARANCE };
  }
}

export function saveThemeAppearance(appearance: ThemeAppearance) {
  try {
    window.localStorage.setItem(THEME_APPEARANCE_KEY, JSON.stringify(appearance));
  } catch {
    // Browser storage can be disabled; the theme still applies for the session.
  }
}

// Chrome toggles tune the app shell independently of the palette: a darker
// sidebar tint and whether tree folders show their disclosure chevrons (the
// separate +/- button still collapses folders). Device-level, like the theme.
export type ThemeChrome = {
  sidebarTint: boolean;
  treeArrows: boolean;
  // Cast a soft shadow below the reader header and above the pagination footer so
  // the scrolling document reads as passing underneath them. Purely decorative.
  readerEdgeShadows: boolean;
  // Bionic reading: bold word-prefixes in the rendered document for faster
  // skimming. Lives here (vs reading-settings) because it must re-render the
  // reader on toggle, and chrome is the reactive (non-ref) preferences bucket.
  bionicReading: boolean;
};

export const DEFAULT_THEME_CHROME: ThemeChrome = {
  sidebarTint: false,
  treeArrows: true,
  readerEdgeShadows: true,
  bionicReading: false,
};

const THEME_CHROME_KEY = "docs-workbench.theme-chrome.v1";

function normalizeBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function loadThemeChrome(): ThemeChrome {
  try {
    const raw = window.localStorage.getItem(THEME_CHROME_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ThemeChrome>) : {};
    return {
      sidebarTint: normalizeBool(parsed.sidebarTint, DEFAULT_THEME_CHROME.sidebarTint),
      treeArrows: normalizeBool(parsed.treeArrows, DEFAULT_THEME_CHROME.treeArrows),
      readerEdgeShadows: normalizeBool(parsed.readerEdgeShadows, DEFAULT_THEME_CHROME.readerEdgeShadows),
      bionicReading: normalizeBool(parsed.bionicReading, DEFAULT_THEME_CHROME.bionicReading),
    };
  } catch {
    return { ...DEFAULT_THEME_CHROME };
  }
}

export function saveThemeChrome(chrome: ThemeChrome) {
  try {
    window.localStorage.setItem(THEME_CHROME_KEY, JSON.stringify(chrome));
  } catch {
    // Browser storage can be disabled; the chrome still applies for the session.
  }
}

// Reader right rail (outline/connections/annotations) is shown by default; this
// user-level flag remembers a per-device choice to collapse it for a calmer,
// single-column reading surface.
const READER_RIGHT_PANEL_KEY = "docs-workbench.reader-right-panel.v1";

export function loadReaderRightPanelOpen(): boolean {
  try {
    // Visible by default; only an explicit "0" hides it (the calm toggle state).
    return window.localStorage.getItem(READER_RIGHT_PANEL_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveReaderRightPanelOpen(open: boolean) {
  try {
    window.localStorage.setItem(READER_RIGHT_PANEL_KEY, open ? "1" : "0");
  } catch {
    // Browser storage can be disabled; the panel still toggles for the session.
  }
}

// Source-tree sort order is a per-device reading preference (like the right
// rail), not part of a vault snapshot, so it persists at the user level.
const TREE_SORT_KEY = "docs-workbench.tree-sort.v1";

export function loadTreeSortMode(): TreeSortMode {
  try {
    return window.localStorage.getItem(TREE_SORT_KEY) === "modified" ? "modified" : "name";
  } catch {
    return "name";
  }
}

export function saveTreeSortMode(mode: TreeSortMode) {
  try {
    window.localStorage.setItem(TREE_SORT_KEY, mode);
  } catch {
    // Browser storage can be disabled; the sort still applies for the session.
  }
}

// Sort direction is a sibling reading preference to the sort mode. Default is
// "asc" (A→Z for name); the source column seeds "desc" when the mode is
// "modified" so "Recent" reads newest-first out of the box.
const TREE_SORT_DIR_KEY = "docs-workbench.tree-sort-dir.v1";

export function loadTreeSortDir(): TreeSortDir {
  try {
    return window.localStorage.getItem(TREE_SORT_DIR_KEY) === "desc" ? "desc" : "asc";
  } catch {
    return "asc";
  }
}

export function saveTreeSortDir(dir: TreeSortDir) {
  try {
    window.localStorage.setItem(TREE_SORT_DIR_KEY, dir);
  } catch {
    // Browser storage can be disabled; the direction still applies for the session.
  }
}

// The Sources column can collapse to a thin rail; like the sort preference this
// is a per-device chrome choice, not part of a vault snapshot.
const SOURCE_COLLAPSED_KEY = "docs-workbench.source-collapsed.v1";

export function loadSourceColumnCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SOURCE_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveSourceColumnCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SOURCE_COLLAPSED_KEY, collapsed ? "1" : "0");
  } catch {
    // Browser storage can be disabled; the column still toggles for the session.
  }
}

// User-defined top-level source order is vault-specific (source names only make
// sense within a vault), so it is keyed by vaultId like the workspace snapshot.
function sourceOrderKey(vaultId: string) {
  return `docs-workbench.source-order.v1:${vaultId}`;
}

export function loadSourceOrder(vaultId: string): string[] {
  try {
    const raw = window.localStorage.getItem(sourceOrderKey(vaultId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

export function saveSourceOrder(vaultId: string, order: string[]) {
  try {
    window.localStorage.setItem(sourceOrderKey(vaultId), JSON.stringify(order));
  } catch {
    // Browser storage can be disabled; the order still applies for the session.
  }
}

export type LastWorkspaceVault = {
  path: string;
  preferAiDocs: boolean;
  vaultId: string;
  savedAt: string;
};

export function workspaceStorageKey(vaultId: string) {
  return `docs-workbench.workspace.v1:${vaultId}`;
}

export function isWorkspacePage(value: unknown): value is WorkspacePage {
  return typeof value === "string" && WORKSPACE_PAGES.includes(value as WorkspacePage);
}

export function isStoredCurrentSubject(value: unknown): value is CurrentSubject {
  if (!value || typeof value !== "object") return false;
  const subject = value as Partial<CurrentSubject>;
  const hasRequiredStrings =
    typeof subject.path === "string" &&
    typeof subject.name === "string" &&
    typeof subject.source === "string" &&
    typeof subject.folder === "string";
  return hasRequiredStrings && isWorkspacePage(subject.originPage);
}

export function loadWorkspaceState(vaultId: string): Partial<StoredWorkspaceState> | null {
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey(vaultId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWorkspaceState>;
    return {
      ...parsed,
      activePage: isWorkspacePage(parsed.activePage) ? parsed.activePage : undefined,
      currentSubject: isStoredCurrentSubject(parsed.currentSubject) ? parsed.currentSubject : null,
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceState(vaultId: string, state: StoredWorkspaceState) {
  try {
    window.localStorage.setItem(workspaceStorageKey(vaultId), JSON.stringify(state));
  } catch {
    // Browser storage can be disabled or full; the workspace remains usable.
  }
}

// One-shot cross-route open request (standalone routes like /board can't reach
// the workspace controller's onOpenTab, and a plain /reader?d= navigate is
// clobbered by reader URL ownership). Session-scoped so it never goes stale.
const PENDING_OPEN_KEY = "docs-workbench.pending-open.v1";

export type PendingOpen = { path: string; headingSlug: string | null };

export function requestPendingOpen(path: string, headingSlug: string | null = null) {
  try {
    window.sessionStorage.setItem(PENDING_OPEN_KEY, JSON.stringify({ path, headingSlug }));
  } catch {
    // Storage can be disabled; the navigation still lands on the reader.
  }
}

export function takePendingOpen(): PendingOpen | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_OPEN_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_OPEN_KEY);
    // A bare path is the pre-heading format, still in a tab's session storage after an upgrade.
    const value = raw.startsWith("{") ? (JSON.parse(raw) as PendingOpen) : { path: raw, headingSlug: null };
    return typeof value.path === "string" ? value : null;
  } catch {
    return null;
  }
}

export function getActiveVaultId(): string | null {
  const saved = loadLastWorkspaceVault();
  return saved?.vaultId || null;
}

export function loadLastWorkspaceVault(): LastWorkspaceVault | null {
  try {
    const raw = window.localStorage.getItem(LAST_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastWorkspaceVault>;
    if (!parsed.path || typeof parsed.path !== "string") return null;
    return {
      path: parsed.path,
      preferAiDocs: typeof parsed.preferAiDocs === "boolean" ? parsed.preferAiDocs : true,
      vaultId: typeof parsed.vaultId === "string" ? parsed.vaultId : "",
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "",
    };
  } catch {
    return null;
  }
}

export function saveLastWorkspaceVault(path: string, preferAiDocs: boolean, vaultId: string) {
  try {
    window.localStorage.setItem(
      LAST_WORKSPACE_KEY,
      JSON.stringify({
        path,
        preferAiDocs,
        vaultId,
        savedAt: new Date().toISOString(),
      } satisfies LastWorkspaceVault),
    );
  } catch {
    // Browser storage can be disabled or full; manual scanning still works.
  }
}

export function clearLastWorkspaceVault(path?: string) {
  try {
    if (!path) {
      window.localStorage.removeItem(LAST_WORKSPACE_KEY);
      return;
    }
    const saved = loadLastWorkspaceVault();
    if (saved?.path === path) {
      window.localStorage.removeItem(LAST_WORKSPACE_KEY);
    }
  } catch {
    // Browser storage can be disabled; path removal should still succeed.
  }
}

function latestPathEntry(entries: PathEntry[]) {
  const timestamp = (entry: PathEntry) => {
    const parsed = Date.parse(entry.last_scanned_at || "");
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [...entries].sort((a, b) => timestamp(b) - timestamp(a))[0];
}

export function restoreCandidateFromPaths(entries: PathEntry[]) {
  const saved = loadLastWorkspaceVault();
  if (saved?.path) {
    const savedStillRegistered =
      entries.length === 0 ||
      entries.some(
        (entry) =>
          entry.path === saved.path ||
          entry.normalized_path === saved.path ||
          entry.vault_root === saved.path,
      );
    if (savedStillRegistered) {
      return { path: saved.path, preferAiDocs: saved.preferAiDocs };
    }
  }
  const latest = latestPathEntry(entries);
  return latest ? { path: latest.path, preferAiDocs: latest.prefer_ai_docs ?? true } : null;
}
