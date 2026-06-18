// Editor workspace persistence. Like reading typography (Phase 1), this is a
// deliberate deviation from the per-vault workspace snapshot: editor state
// hydrates and saves on its own key so nothing is added to the workspace
// snapshot path while the Editor ships behind its feature flag.

// Stored value "source" is labelled "Editor" in the UI (no migration — the
// label/value drift is intentional; see EditableDocumentBody + ADR-010).
export type EditorLayout = "source" | "split" | "preview";

export function normalizeLayout(value: unknown): EditorLayout {
  return value === "split" || value === "preview" ? value : "source";
}

export type StoredEditorState = {
  openTabs: string[];
  activePath: string | null;
  layout: EditorLayout;
  cursorLineByPath: Record<string, number>;
  // Per-tab mode (ADR-010): a touched tab remembers its own Editor/Split/Preview
  // choice, which wins over the default-document-mode setting on rehydrate.
  modeByPath: Record<string, EditorLayout>;
};

export const DEFAULT_EDITOR_STATE: StoredEditorState = {
  openTabs: [],
  activePath: null,
  layout: "source",
  cursorLineByPath: {},
  modeByPath: {},
};

// Default document mode (ADR-010) is a device-level preference, not per-vault
// workspace state, so it persists under its own key (like reading typography).
// Default = "source" (the "Editor" mode) per the owner's decision.
const DEFAULT_DOCUMENT_MODE_KEY = "docs-workbench.default-doc-mode.v1";

export function loadDefaultDocumentMode(): EditorLayout {
  try {
    return normalizeLayout(window.localStorage.getItem(DEFAULT_DOCUMENT_MODE_KEY));
  } catch {
    return "source";
  }
}

export function saveDefaultDocumentMode(mode: EditorLayout) {
  try {
    window.localStorage.setItem(DEFAULT_DOCUMENT_MODE_KEY, mode);
  } catch {
    // Browser storage can be disabled; the default still applies for the session.
  }
}

// Preview tabs (VS Code style): a single-click "visit" reuses one provisional
// tab instead of accumulating a new permanent tab per file. Device-level
// preference, default on. Editing or double-clicking promotes the tab.
const PREVIEW_TABS_KEY = "docs-workbench.preview-tabs.v1";

export function loadPreviewTabsEnabled(): boolean {
  try {
    // Default on when unset; only an explicit "false" disables it.
    return window.localStorage.getItem(PREVIEW_TABS_KEY) !== "false";
  } catch {
    return true;
  }
}

export function savePreviewTabsEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(PREVIEW_TABS_KEY, String(enabled));
  } catch {
    // Browser storage can be disabled; the default still applies for the session.
  }
}

// Line-number gutter in the CM6 source pane (Editor/Split). Device-level
// preference, default on (matches CM6's basicSetup); only an explicit "false"
// hides the numbers.
const LINE_NUMBERS_KEY = "docs-workbench.line-numbers.v1";

export function loadLineNumbersEnabled(): boolean {
  try {
    return window.localStorage.getItem(LINE_NUMBERS_KEY) !== "false";
  } catch {
    return true;
  }
}

export function saveLineNumbersEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(LINE_NUMBERS_KEY, String(enabled));
  } catch {
    // Browser storage can be disabled; the default still applies for the session.
  }
}

// Read-only annotation/bookmark highlights in the Split preview pane. Device-level
// preference, default OFF (opt-in): the Split preview renders the live, unsaved
// buffer, so highlights anchor by text-match and may drift mid-edit. Only an
// explicit "true" enables it.
const SPLIT_PREVIEW_HIGHLIGHTS_KEY = "docs-workbench.split-preview-highlights.v1";

export function loadSplitPreviewHighlightsEnabled(): boolean {
  try {
    return window.localStorage.getItem(SPLIT_PREVIEW_HIGHLIGHTS_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSplitPreviewHighlightsEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(SPLIT_PREVIEW_HIGHLIGHTS_KEY, String(enabled));
  } catch {
    // Browser storage can be disabled; the default still applies for the session.
  }
}

function editorStorageKey(vaultId: string) {
  return `docs-workbench.editor.v1:${vaultId}`;
}

export function loadEditorState(vaultId: string): StoredEditorState {
  try {
    const raw = window.localStorage.getItem(editorStorageKey(vaultId));
    if (!raw) return { ...DEFAULT_EDITOR_STATE };
    const parsed = JSON.parse(raw) as Partial<StoredEditorState>;
    return {
      openTabs: Array.isArray(parsed.openTabs)
        ? parsed.openTabs.filter((path): path is string => typeof path === "string" && path.length > 0)
        : [],
      activePath: typeof parsed.activePath === "string" ? parsed.activePath : null,
      layout: normalizeLayout(parsed.layout),
      cursorLineByPath:
        parsed.cursorLineByPath && typeof parsed.cursorLineByPath === "object"
          ? Object.fromEntries(
              Object.entries(parsed.cursorLineByPath).filter(
                ([, line]) => typeof line === "number" && Number.isInteger(line) && line > 0,
              ),
            )
          : {},
      modeByPath:
        parsed.modeByPath && typeof parsed.modeByPath === "object"
          ? Object.fromEntries(
              Object.entries(parsed.modeByPath)
                .filter(([path]) => typeof path === "string" && path.length > 0)
                .map(([path, mode]) => [path, normalizeLayout(mode)]),
            )
          : {},
    };
  } catch {
    return { ...DEFAULT_EDITOR_STATE };
  }
}

export function saveEditorState(vaultId: string, state: StoredEditorState) {
  try {
    window.localStorage.setItem(editorStorageKey(vaultId), JSON.stringify(state));
  } catch {
    // Browser storage can be disabled or full; the editor remains usable.
  }
}
