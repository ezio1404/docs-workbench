// Preload for the Docs Workbench desktop shell (Phase 5, Stage A).
//
// Runs in an isolated, sandboxed context before the renderer bundle. It exposes
// a tiny, explicit bridge on `window.__DOCS_WORKBENCH__`:
//   - apiBaseUrl: absolute URL of the shell-owned uvicorn (random free port),
//     passed in via the window's additionalArguments so the renderer talks
//     straight to that port instead of the Vite proxy.
//   - pickFolder: native directory dialog (replaces the server-side picker).
//   - registerShortcuts / onMenuCommand: keep the native menu in sync with the
//     renderer's keyboard registry (one source of truth for shortcuts).

const { contextBridge, ipcRenderer } = require("electron");

function readArg(prefix) {
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

const apiBaseUrl = readArg("--dw-api-base=");

contextBridge.exposeInMainWorld("__DOCS_WORKBENCH__", {
  desktop: true,
  apiBaseUrl,
  pickFolder: (startPath) => ipcRenderer.invoke("dialog:pickFolder", startPath ?? null),
  registerShortcuts: (shortcuts) => ipcRenderer.send("shortcuts:register", shortcuts),
  onMenuCommand: (handler) => {
    const listener = (_event, id) => handler(id);
    ipcRenderer.on("menu:command", listener);
    return () => ipcRenderer.removeListener("menu:command", listener);
  },
});
