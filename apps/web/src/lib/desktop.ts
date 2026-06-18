// Runtime bridge to the Electron desktop shell (Phase 5). In the browser this
// is always undefined and every consumer falls back to web behavior, so the
// web build is unaffected. The preload (apps/desktop/preload.cjs) exposes this
// object on `window.__DOCS_WORKBENCH__` before the app bundle runs.

export type DesktopShortcut = { id: string; keys: string; description: string };

export type DesktopBridge = {
  desktop: true;
  // Absolute API base URL (the shell spawns uvicorn on a random free port and
  // injects it here, so the renderer talks straight to that port).
  apiBaseUrl?: string;
  // Native folder picker via Electron's dialog; resolves to the chosen path or
  // null when the dialog is cancelled.
  pickFolder?: (startPath?: string) => Promise<string | null>;
  // Ship the keyboard registry to the main process so menu accelerators stay a
  // single source of truth.
  registerShortcuts?: (shortcuts: DesktopShortcut[]) => void;
  // Subscribe to menu-item clicks (dispatched by binding id). Returns an
  // unsubscribe function.
  onMenuCommand?: (handler: (id: string) => void) => () => void;
};

declare global {
  interface Window {
    __DOCS_WORKBENCH__?: DesktopBridge;
  }
}

export function getDesktopBridge(): DesktopBridge | undefined {
  return typeof window !== "undefined" ? window.__DOCS_WORKBENCH__ : undefined;
}
