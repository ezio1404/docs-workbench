import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

import { useVault } from "@/features/vault/VaultProvider";
import { MAX_CLEAN_EDITOR_SESSIONS } from "@/features/editor/editorConstants";
import { useWarmEditorReads, type WarmEditorReadOptions } from "@/features/editor/useWarmEditorReads";
import { BaselineReplace } from "@/features/editor/editorExtensions";
import { readFileContent } from "@/lib/api";
import {
  loadDefaultDocumentMode,
  loadEditorState,
  loadLineNumbersEnabled,
  loadPreviewTabsEnabled,
  loadSplitPreviewHighlightsEnabled,
  saveDefaultDocumentMode,
  saveEditorState,
  saveLineNumbersEnabled,
  savePreviewTabsEnabled,
  saveSplitPreviewHighlightsEnabled,
  type EditorLayout,
} from "@/features/editor/editorPersistence";

// Editor workspace state per the Phase 3 separation invariant: everything
// editor-shaped lives here (and in per-tab CM6 views), nothing in
// ReaderProvider or the app shell. Document text is intentionally NOT React
// state — it lives in the CM6 EditorView; this provider tracks tab metadata
// (dirty flag, save token) and holds the views in a ref registry.

export type EditorTabStatus = "loading" | "ready" | "error";

export type EditorTab = {
  path: string;
  name: string;
  status: EditorTabStatus;
  error?: string;
  // Server mtime token (decimal string; epoch-ns exceeds JS safe-int range)
  // from the last load/save; sent as expected_mtime_ns for writes.
  mtimeNs: string | null;
  dirty: boolean;
};

export type EditorSession = {
  initialContent: string;
  initialCursorLine: number | null;
  // The pane's single EditorView while this document is the one shown; null
  // otherwise.
  view: EditorView | null;
  // The document's EditorState (text, undo history, selection, folds), parked
  // here by EditorPane while another document is shown.
  state: EditorState | null;
  // Document position of the first visible line when it was parked, so the
  // scroll offset comes back with the document.
  topPos: number | null;
};

function createSession(content: string, cursorLine: number | null): EditorSession {
  return { initialContent: content, initialCursorLine: cursorLine, view: null, state: null, topPos: null };
}

type EditorContextValue = {
  tabs: EditorTab[];
  activePath: string | null;
  layout: EditorLayout;
  setLayout: (value: EditorLayout) => void;
  // Default document mode (ADR-010) for freshly opened tabs; user-configurable
  // in Settings. Per-tab mode (modeByPath) wins once a tab is touched.
  defaultMode: EditorLayout;
  setDefaultMode: (value: EditorLayout) => void;
  // VS Code-style preview tabs: when on, a visited document reuses one
  // provisional reader tab until it is edited or double-clicked.
  previewTabsEnabled: boolean;
  setPreviewTabsEnabled: (value: boolean) => void;
  // Line-number gutter in the CM6 source pane (Editor/Split). Device-level
  // preference; toggling reconfigures the live view without losing edits.
  lineNumbersEnabled: boolean;
  setLineNumbersEnabled: (value: boolean) => void;
  // Read-only annotation/bookmark highlights in the Split preview pane.
  // Device-level preference, default off (opt-in; highlights anchor by text and
  // may drift while the buffer is unsaved).
  splitPreviewHighlightsEnabled: boolean;
  setSplitPreviewHighlightsEnabled: (value: boolean) => void;
  getMode: (path: string) => EditorLayout;
  setMode: (path: string, value: EditorLayout) => void;
  // Optional seed lets the unified surface hand the CM6 session the content the
  // reader already loaded (ReadResult), avoiding a second fetch.
  openEditorTab: (path: string, seed?: { content: string; mtimeNs: string | null }) => void;
  // Start reading a document's raw text before its editor tab opens (see
  // useWarmEditorReads). Causes no re-render.
  warmEditorContent: (path: string, options?: WarmEditorReadOptions) => void;
  closeEditorTab: (path: string) => void;
  closeAllEditorTabs: () => void;
  setActiveEditorTab: (path: string) => void;
  markTabDirty: (path: string) => void;
  recordCursorLine: (path: string, line: number) => void;
  // `content` is what was written: text typed while the save ran stays unsaved.
  markTabSaved: (path: string, mtimeNs: string, content: string) => void;
  replaceTabBaseline: (path: string, content: string, mtimeNs: string) => void;
  reloadTab: (path: string) => Promise<void>;
  getSession: (path: string) => EditorSession | undefined;
  // Move the CM6 caret/viewport to a 1-based line and focus the editor. Used by
  // the outline so heading navigation works in Editor/Split modes, not just the
  // rendered Preview. Returns false when no live view is mounted for the path.
  scrollToLine: (path: string, line: number) => boolean;
  registerView: (path: string, view: EditorView | null) => void;
  registerSaveHandler: (handler: (() => void) | null) => void;
  requestSave: () => void;
};

const EditorContext = createContext<EditorContextValue | null>(null);

function tabName(path: string) {
  return path.split("/").pop() || path;
}

export function EditorProvider({ children }: { children: ReactNode }) {
  const { vaultId } = useVault();
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [layout, setLayoutState] = useState<EditorLayout>("source");
  const [defaultMode, setDefaultModeState] = useState<EditorLayout>(() => loadDefaultDocumentMode());
  const [previewTabsEnabled, setPreviewTabsEnabledState] = useState<boolean>(() => loadPreviewTabsEnabled());
  const [lineNumbersEnabled, setLineNumbersEnabledState] = useState<boolean>(() => loadLineNumbersEnabled());
  const [splitPreviewHighlightsEnabled, setSplitPreviewHighlightsEnabledState] = useState<boolean>(() =>
    loadSplitPreviewHighlightsEnabled(),
  );
  const [modeByPath, setModeByPath] = useState<Record<string, EditorLayout>>({});
  const sessionsRef = useRef(new Map<string, EditorSession>());
  const cursorLineByPathRef = useRef<Record<string, number>>({});
  const saveHandlerRef = useRef<(() => void) | null>(null);
  const hydratedVaultRef = useRef<string | null>(null);

  const updateTab = useCallback((path: string, patch: Partial<EditorTab>) => {
    setTabs((current) =>
      // Same array when no tab matches, so a patch for a closed tab re-renders nothing.
      current.some((tab) => tab.path === path)
        ? current.map((tab) => (tab.path === path ? { ...tab, ...patch } : tab))
        : current,
    );
  }, []);

  const hasSession = useCallback((path: string) => sessionsRef.current.has(path), []);
  const { warmEditorContent, readEditorContent } = useWarmEditorReads(vaultId, hasSession);

  const loadTabContent = useCallback(
    async (path: string, selectedVaultId: string) => {
      try {
        const result = await readEditorContent(path, selectedVaultId);
        sessionsRef.current.set(path, createSession(result.content, cursorLineByPathRef.current[path] || null));
        updateTab(path, { status: "ready", mtimeNs: result.mtime_ns, error: undefined });
      } catch (loadError) {
        updateTab(path, {
          status: "error",
          error: loadError instanceof Error ? loadError.message : "Could not load file",
        });
      }
    },
    [readEditorContent, updateTab],
  );

  // Hydrate persisted tabs when the vault becomes known (or changes).
  useEffect(() => {
    if (!vaultId || hydratedVaultRef.current === vaultId) return;
    hydratedVaultRef.current = vaultId;
    const stored = loadEditorState(vaultId);
    cursorLineByPathRef.current = stored.cursorLineByPath;
    sessionsRef.current = new Map();
    setLayoutState(stored.layout);
    setModeByPath(stored.modeByPath);
    // Editor tabs are not restored: unsaved text is never persisted, so a
    // restored tab holds nothing the reader will not load again on open.
    // Restoring them fetched every previously visited file at startup.
    setTabs([]);
    setActivePath(null);
  }, [vaultId]);

  // Persist tab list / layout / cursor lines (content is never persisted).
  useEffect(() => {
    if (!vaultId || hydratedVaultRef.current !== vaultId) return;
    saveEditorState(vaultId, {
      openTabs: tabs.map((tab) => tab.path),
      activePath,
      layout,
      cursorLineByPath: cursorLineByPathRef.current,
      modeByPath,
    });
  }, [activePath, layout, modeByPath, tabs, vaultId]);

  // Unsaved CM6 buffers die with the page; warn before unload while dirty.
  useEffect(() => {
    if (!tabs.some((tab) => tab.dirty)) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [tabs]);

  const setDefaultMode = useCallback((value: EditorLayout) => {
    saveDefaultDocumentMode(value);
    setDefaultModeState(value);
  }, []);

  const setPreviewTabsEnabled = useCallback((value: boolean) => {
    savePreviewTabsEnabled(value);
    setPreviewTabsEnabledState(value);
  }, []);

  const setLineNumbersEnabled = useCallback((value: boolean) => {
    saveLineNumbersEnabled(value);
    setLineNumbersEnabledState(value);
  }, []);

  const setSplitPreviewHighlightsEnabled = useCallback((value: boolean) => {
    saveSplitPreviewHighlightsEnabled(value);
    setSplitPreviewHighlightsEnabledState(value);
  }, []);

  // A touched tab's own mode wins; otherwise fall back to the default setting.
  const getMode = useCallback(
    (path: string): EditorLayout => modeByPath[path] ?? defaultMode,
    [defaultMode, modeByPath],
  );

  const setMode = useCallback((path: string, value: EditorLayout) => {
    setModeByPath((current) => (current[path] === value ? current : { ...current, [path]: value }));
  }, []);

  const openEditorTab = useCallback(
    (path: string, seed?: { content: string; mtimeNs: string | null }) => {
      setActivePath(path);
      setTabs((current) => {
        if (current.some((tab) => tab.path === path)) return current;
        const next: EditorTab[] = [...current, { path, name: tabName(path), status: "loading", mtimeNs: null, dirty: false }];
        // Bound the sessions kept for documents without unsaved edits, oldest
        // first, so browsing many files does not grow memory without limit.
        const clean = next.filter((tab) => !tab.dirty && tab.path !== path);
        const dropped = new Set(clean.slice(0, Math.max(0, clean.length - MAX_CLEAN_EDITOR_SESSIONS)).map((tab) => tab.path));
        if (dropped.size === 0) return next;
        dropped.forEach((droppedPath) => sessionsRef.current.delete(droppedPath));
        return next.filter((tab) => !dropped.has(tab.path));
      });
      if (sessionsRef.current.has(path)) return;
      if (seed) {
        // Seed the CM6 session from the content the reader already loaded so the
        // unified surface does not refetch a file it just read.
        sessionsRef.current.set(path, createSession(seed.content, cursorLineByPathRef.current[path] || null));
        updateTab(path, { status: "ready", mtimeNs: seed.mtimeNs, error: undefined });
      } else if (vaultId) {
        void loadTabContent(path, vaultId);
      }
    },
    [loadTabContent, updateTab, vaultId],
  );

  const closeEditorTab = useCallback(
    (path: string) => {
      sessionsRef.current.delete(path);
      setModeByPath((current) => {
        if (!(path in current)) return current;
        const next = { ...current };
        delete next[path];
        return next;
      });
      const index = tabs.findIndex((tab) => tab.path === path);
      const remaining = tabs.filter((tab) => tab.path !== path);
      setTabs(remaining);
      setActivePath((active) =>
        active === path
          ? remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.path || null
          : active,
      );
    },
    [tabs],
  );

  // Close every editor session at once (used when the reader closes all tabs).
  const closeAllEditorTabs = useCallback(() => {
    sessionsRef.current = new Map();
    setModeByPath({});
    setTabs([]);
    setActivePath(null);
  }, []);

  const setActiveEditorTab = useCallback((path: string) => setActivePath(path), []);

  const markTabDirty = useCallback(
    (path: string) => {
      setTabs((current) => {
        const tab = current.find((item) => item.path === path);
        if (!tab || tab.dirty) return current;
        return current.map((item) => (item.path === path ? { ...item, dirty: true } : item));
      });
    },
    [],
  );

  const recordCursorLine = useCallback((path: string, line: number) => {
    cursorLineByPathRef.current = { ...cursorLineByPathRef.current, [path]: line };
  }, []);

  const markTabSaved = useCallback(
    (path: string, mtimeNs: string, content: string) => {
      const session = sessionsRef.current.get(path);
      const live = session?.view?.state ?? session?.state;
      updateTab(path, { dirty: live ? live.doc.toString() !== content : false, mtimeNs });
    },
    [updateTab],
  );

  // Conflict "reload theirs": swap the CM6 document in place via dispatch and
  // reset the save token. Never re-renders the pane with new props.
  const replaceTabBaseline = useCallback(
    (path: string, content: string, mtimeNs: string) => {
      const session = sessionsRef.current.get(path);
      if (session) {
        session.initialContent = content;
        if (session.view) {
          session.view.dispatch({
            changes: { from: 0, to: session.view.state.doc.length, insert: content },
            annotations: BaselineReplace.of(true),
          });
        } else {
          // Not on screen: drop the parked state so the next show rebuilds it
          // from the new baseline.
          session.state = null;
          session.topPos = null;
        }
      }
      updateTab(path, { dirty: false, mtimeNs, status: "ready", error: undefined });
    },
    [updateTab],
  );

  const reloadTab = useCallback(
    async (path: string) => {
      if (!vaultId) return;
      const result = await readFileContent(vaultId, path);
      replaceTabBaseline(path, result.content, result.mtime_ns);
    },
    [replaceTabBaseline, vaultId],
  );

  const getSession = useCallback((path: string) => sessionsRef.current.get(path), []);

  const registerView = useCallback((path: string, view: EditorView | null) => {
    const session = sessionsRef.current.get(path);
    if (session) session.view = view;
  }, []);

  const scrollToLine = useCallback((path: string, line: number) => {
    const view = sessionsRef.current.get(path)?.view;
    if (!view) return false;
    const target = Math.min(Math.max(1, line), view.state.doc.lines);
    const pos = view.state.doc.line(target).from;
    view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: "start" }),
    });
    view.focus();
    return true;
  }, []);

  const registerSaveHandler = useCallback((handler: (() => void) | null) => {
    saveHandlerRef.current = handler;
  }, []);

  const requestSave = useCallback(() => {
    saveHandlerRef.current?.();
  }, []);

  const value = useMemo<EditorContextValue>(
    () => ({
      tabs,
      activePath,
      layout,
      setLayout: setLayoutState,
      defaultMode,
      setDefaultMode,
      previewTabsEnabled,
      setPreviewTabsEnabled,
      lineNumbersEnabled,
      setLineNumbersEnabled,
      splitPreviewHighlightsEnabled,
      setSplitPreviewHighlightsEnabled,
      getMode,
      setMode,
      openEditorTab,
      warmEditorContent,
      closeEditorTab,
      closeAllEditorTabs,
      setActiveEditorTab,
      markTabDirty,
      recordCursorLine,
      markTabSaved,
      replaceTabBaseline,
      reloadTab,
      getSession,
      scrollToLine,
      registerView,
      registerSaveHandler,
      requestSave,
    }),
    [
      activePath,
      closeAllEditorTabs,
      closeEditorTab,
      defaultMode,
      getMode,
      getSession,
      layout,
      lineNumbersEnabled,
      markTabDirty,
      markTabSaved,
      openEditorTab,
      previewTabsEnabled,
      recordCursorLine,
      registerSaveHandler,
      registerView,
      reloadTab,
      replaceTabBaseline,
      requestSave,
      scrollToLine,
      setActiveEditorTab,
      setDefaultMode,
      setLineNumbersEnabled,
      setMode,
      setPreviewTabsEnabled,
      setSplitPreviewHighlightsEnabled,
      splitPreviewHighlightsEnabled,
      tabs,
      warmEditorContent,
    ],
  );

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor() {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("useEditor must be used inside EditorProvider");
  }
  return context;
}
