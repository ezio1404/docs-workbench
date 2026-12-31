// Docs Workbench desktop shell — main process (Phase 5, Stage A).
//
// "Docs Workbench as an app icon": one launch gives a native window + the
// backend, with the vault restore the web app already does. The shell OWNS the
// backend lifecycle (spawn uvicorn on a free port, gate the window on
// /api/health, kill the child on every exit path, offer relaunch on crash). The
// renderer keeps talking plain HTTP to that port; the preload injects the base
// URL, exposes a native folder picker, and bridges the keyboard registry to the
// native menu. The browser flow (vite dev + uvicorn) stays first-class.
//
// By default the shell shows the built page (apps/web/dist), which its own API
// serves on the same port. Set DW_DEV_SERVER_URL to load the page from a Vite
// dev server instead (the launchers do that with --dev). Packaging with
// electron-builder is Stage B.

const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const http = require("node:http");
const { spawn, execFileSync } = require("node:child_process");

const API_HOST = "127.0.0.1";
const DEEP_LINK_SCHEME = "docsworkbench";
const DEV_SERVER_URL = process.env.DW_DEV_SERVER_URL || ""; // empty = the built page
// Fixed, because the page's settings (theme, last folder) are stored per origin:
// a new port on every launch would forget them.
const BUILT_APP_PORT = Number(process.env.DW_DESKTOP_PORT) || 8790;
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const API_DIR = path.join(REPO_ROOT, "apps", "api");
const BUILT_PAGE = path.join(REPO_ROOT, "apps", "web", "dist", "index.html");
// Shared modern Windows folder dialog (also used by the web/API picker).
const PICK_FOLDER_SCRIPT = path.join(API_DIR, "docs_workbench_api", "pick_folder.ps1");
const BOOT_TIMEOUT_MS = 45000;

let mainWindow = null;
let apiProcess = null;
let apiPort = 0;
let apiBaseUrl = "";
let registeredShortcuts = [];
let quitting = false; // set on intentional shutdown so child death is not "a crash"
let restarting = false; // set while relaunching the backend

const log = (...args) => console.log("[desktop]", ...args);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── Backend lifecycle ──────────────────────────────────────────────────────

function findFreePort(wanted = 0) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(wanted, API_HOST, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function startApi(port) {
  const entry = DEV_SERVER_URL ? "docs_workbench_api.main:app" : "docs_workbench_api.web_app:app";
  log(`spawning backend: uv run uvicorn ${entry} --port ${port} (cwd ${API_DIR})`);
  const child = spawn(
    "uv",
    ["run", "uvicorn", entry, "--host", API_HOST, "--port", String(port)],
    { cwd: API_DIR, env: { ...process.env }, stdio: ["ignore", "pipe", "pipe"] },
  );
  child.stdout.on("data", (d) => process.stdout.write(`[api] ${d}`));
  child.stderr.on("data", (d) => process.stdout.write(`[api] ${d}`));
  child.on("error", (err) => log("backend spawn error:", err.message));
  child.on("exit", (code, signal) => onApiExit(code, signal));
  return child;
}

function pingHealth(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: API_HOST, port, path: "/api/health", timeout: 1000 }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        try {
          resolve(res.statusCode === 200 && JSON.parse(body).status === "ok");
        } catch {
          resolve(false);
        }
      });
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForHealth(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await pingHealth(port)) return true;
    await delay(250);
  }
  return false;
}

function pingUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 1000 }, (res) => {
      res.resume();
      resolve(typeof res.statusCode === "number");
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUrl(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await pingUrl(url)) return true;
    await delay(250);
  }
  return false;
}

function stopApi() {
  const child = apiProcess;
  if (!child) return;
  apiProcess = null;
  try {
    child.kill("SIGTERM");
  } catch {
    /* already gone */
  }
  const hardKill = setTimeout(() => {
    try {
      if (!child.killed) child.kill("SIGKILL");
    } catch {
      /* already gone */
    }
  }, 2000);
  hardKill.unref();
}

function onApiExit(code, signal) {
  if (quitting || restarting) return;
  apiProcess = null;
  log(`backend exited unexpectedly (code ${code}, signal ${signal})`);
  const choice = dialog.showMessageBoxSync(mainWindow ?? undefined, {
    type: "error",
    buttons: ["Relaunch backend", "Quit"],
    defaultId: 0,
    cancelId: 1,
    message: "The Docs Workbench backend stopped unexpectedly.",
    detail: `Process exited (code ${code}, signal ${signal}).`,
  });
  if (choice === 0) void relaunchBackend();
  else {
    quitting = true;
    app.quit();
  }
}

async function relaunchBackend() {
  restarting = true;
  apiProcess = startApi(apiPort); // reuse the same free port
  const healthy = await waitForHealth(apiPort, BOOT_TIMEOUT_MS);
  restarting = false;
  if (!healthy) {
    dialog.showErrorBox("Docs Workbench", "The backend could not be relaunched.");
    quitting = true;
    app.quit();
    return;
  }
  if (mainWindow) mainWindow.webContents.reload();
}

async function bootBackend() {
  try {
    apiPort = DEV_SERVER_URL
      ? await findFreePort()
      : await findFreePort(BUILT_APP_PORT).catch(() => {
          log(`port ${BUILT_APP_PORT} is taken; using a free one, so page settings start fresh this time`);
          return findFreePort();
        });
  } catch (err) {
    dialog.showErrorBox("Docs Workbench", `Could not find a free port: ${err.message}`);
    app.quit();
    return false;
  }
  apiBaseUrl = `http://${API_HOST}:${apiPort}`;
  apiProcess = startApi(apiPort);
  const healthy = await waitForHealth(apiPort, BOOT_TIMEOUT_MS);
  if (!healthy) {
    dialog.showErrorBox(
      "Docs Workbench",
      "The backend did not become healthy in time.\n\nIs `uv` installed and are the API deps synced? Try `uv sync` in apps/api.",
    );
    quitting = true;
    stopApi();
    app.quit();
    return false;
  }
  log(`backend healthy on ${apiBaseUrl}`);
  return true;
}

// ── Window + state ─────────────────────────────────────────────────────────

function windowStateFile() {
  return path.join(app.getPath("userData"), "window-state.json");
}

function loadWindowState() {
  try {
    return JSON.parse(fs.readFileSync(windowStateFile(), "utf8"));
  } catch {
    return {};
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  const bounds = win.getNormalBounds();
  const state = { ...bounds, maximized: win.isMaximized() };
  try {
    fs.writeFileSync(windowStateFile(), JSON.stringify(state));
  } catch (err) {
    log("could not persist window state:", err.message);
  }
}

function createWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    width: state.width || 1280,
    height: state.height || 860,
    x: state.x,
    y: state.y,
    minWidth: 880,
    minHeight: 600,
    show: false,
    backgroundColor: "#0b0f17",
    title: "Docs Workbench",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [`--dw-api-base=${apiBaseUrl}`, "--dw-desktop=1"],
    },
  });

  if (state.maximized) mainWindow.maximize();
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("close", () => saveWindowState(mainWindow));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Open real external links in the OS browser, never a new Electron window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  const pageUrl = DEV_SERVER_URL || apiBaseUrl;
  log(`loading renderer: ${pageUrl}`);
  void mainWindow.loadURL(pageUrl);
}

// ── Native menu from the keyboard registry ─────────────────────────────────

// "mod+k" → "CmdOrCtrl+K". Bare single keys (o, c, [, ], /, ?) are vim-style and
// deliberately get NO accelerator: as global menu accelerators they would
// hijack those keystrokes while typing. They stay clickable menu items and the
// renderer's own (text-entry-guarded) dispatcher still handles the keypress.
function keysToAccelerator(keys) {
  const parts = String(keys).toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const hasMod = parts.includes("mod");
  const hasAlt = parts.includes("alt");
  if (!hasMod && !hasAlt) return undefined;
  const segments = [];
  if (hasMod) segments.push("CmdOrCtrl");
  if (hasAlt) segments.push("Alt");
  segments.push(key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1));
  return segments.join("+");
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const shortcutItems = registeredShortcuts.length
    ? registeredShortcuts.map((s) => ({
        label: s.description,
        accelerator: keysToAccelerator(s.keys),
        click: () => mainWindow && mainWindow.webContents.send("menu:command", s.id),
      }))
    : [{ label: "Shortcuts load with the workspace", enabled: false }];

  const template = [
    ...(isMac ? [{ role: "appMenu" }] : []),
    { role: "fileMenu" },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    { label: "Shortcuts", submenu: shortcutItems },
    { role: "windowMenu" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ── IPC + deep links ───────────────────────────────────────────────────────

// Under WSLg, Electron is a Linux process, so `dialog.showOpenDialog` renders the
// GTK chooser — the same dialog ZenNotes is limited to in WSL. But from WSL we
// CAN reach the real Windows Explorer picker by shelling to powershell.exe with
// the shared pick_folder.ps1. So: WSL -> Windows dialog (nicer than GTK), real
// Linux -> GTK, macOS/Windows -> handled by dialog.showOpenDialog below.
function isWsl() {
  if (process.platform !== "linux") return false;
  try {
    return /microsoft/i.test(fs.readFileSync("/proc/version", "utf8"));
  } catch {
    return false;
  }
}

function windowsPowershell() {
  const fixed = "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe";
  return fs.existsSync(fixed) ? fixed : "powershell.exe"; // else rely on PATH interop
}

function psString(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function wslpath(flag, value) {
  try {
    return execFileSync("wslpath", [flag, value], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

// Resolves to a WSL path, null (cancelled), or undefined (could not launch —
// caller falls back to dialog.showOpenDialog / the GTK chooser).
function pickFolderViaWindowsDialog(startPath) {
  let body;
  try {
    body = fs.readFileSync(PICK_FOLDER_SCRIPT, "utf8");
  } catch {
    return Promise.resolve(undefined);
  }
  const winStart = startPath ? wslpath("-w", startPath) : "";
  const script = `$DwStartPath = ${psString(winStart)};\n` + body;
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  return new Promise((resolve) => {
    const child = spawn(windowsPowershell(), ["-NoProfile", "-STA", "-EncodedCommand", encoded], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.on("error", () => resolve(undefined));
    child.on("exit", () => {
      const picked = out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).pop();
      if (!picked) return resolve(null); // empty stdout == cancelled
      // Hand back a WSL path so it matches the server-side picker + /api/scan.
      resolve(wslpath("-u", picked) || picked);
    });
  });
}

function registerIpc() {
  ipcMain.handle("dialog:pickFolder", async (_event, startPath) => {
    if (isWsl()) {
      const viaWindows = await pickFolderViaWindowsDialog(startPath);
      if (viaWindows !== undefined) return viaWindows; // path string, or null on cancel
      // undefined: Windows dialog unavailable — fall through to the GTK chooser.
    }
    const options = { title: "Select docs folder", properties: ["openDirectory", "createDirectory"] };
    if (startPath) options.defaultPath = startPath;
    const result = await dialog.showOpenDialog(mainWindow ?? undefined, options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.on("shortcuts:register", (_event, shortcuts) => {
    registeredShortcuts = Array.isArray(shortcuts) ? shortcuts : [];
    buildMenu();
  });
}

function registerDeepLink() {
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME, process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME);
  }
}

function deepLinkFromArgv(argv) {
  return (argv || []).find((arg) => typeof arg === "string" && arg.startsWith(`${DEEP_LINK_SCHEME}://`));
}

// Stub handler — Phase 4 `dw edit` consumes this later. For now: surface + focus.
function handleDeepLink(url) {
  if (!url) return;
  log("deep link:", url);
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
}

// ── Optional headless self-test (WSLg verification) ────────────────────────

function maybeSelfTest() {
  if (process.env.DW_DESKTOP_SELFTEST !== "1") return;
  const shot = process.env.DW_SHOT || "/tmp/dw-desktop-shot.png";
  const capture = async () => {
    try {
      await delay(2000); // let the renderer paint + make its first API calls
      // Prove the preload-injected base + CORS work end-to-end: fetch /api/health
      // from the page context (cross-origin, dev-server page → shell's API port).
      const probe = await mainWindow.webContents.executeJavaScript(
        `(async () => {
          const base = window.__DOCS_WORKBENCH__ && window.__DOCS_WORKBENCH__.apiBaseUrl;
          try {
            const r = await fetch(base + "/api/health");
            return { base, httpOk: r.ok, status: (await r.json()).status };
          } catch (e) { return { base, error: String(e) }; }
        })()`,
      );
      log("[selftest] renderer→api probe:", JSON.stringify(probe));
      const image = await mainWindow.webContents.capturePage();
      fs.writeFileSync(shot, image.toPNG());
      const { width, height } = image.getSize();
      log(`[selftest] OK api=${apiBaseUrl} shot=${shot} ${width}x${height}`);
    } catch (err) {
      log("[selftest] capture failed:", err && err.message);
    } finally {
      quitting = true;
      stopApi();
      app.quit();
    }
  };
  if (mainWindow) mainWindow.webContents.once("did-finish-load", capture);
  const watchdog = setTimeout(() => {
    log("[selftest] watchdog timeout — quitting");
    quitting = true;
    stopApi();
    app.quit();
  }, 30000);
  watchdog.unref();
}

// ── Boot ───────────────────────────────────────────────────────────────────

async function main() {
  registerDeepLink();
  registerIpc();
  buildMenu(); // native roles now; app shortcuts fill in once the renderer connects

  if (!DEV_SERVER_URL && !fs.existsSync(BUILT_PAGE)) {
    dialog.showErrorBox("Docs Workbench", "The page is not built yet.\n\nRun: pnpm --dir apps/web run build");
    quitting = true;
    app.quit();
    return;
  }

  if (!(await bootBackend())) return;

  const devUp = !DEV_SERVER_URL || (await waitForUrl(DEV_SERVER_URL, BOOT_TIMEOUT_MS));
  if (!devUp) {
    dialog.showErrorBox(
      "Docs Workbench",
      `The Vite dev server at ${DEV_SERVER_URL} is not reachable.\n\nStart it (pnpm --filter @docs-workbench/web dev) or run \`just desktop\`, which starts both.`,
    );
    quitting = true;
    stopApi();
    app.quit();
    return;
  }

  createWindow();
  maybeSelfTest();
  handleDeepLink(deepLinkFromArgv(process.argv));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    handleDeepLink(deepLinkFromArgv(argv));
  });
  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });
  app.whenReady().then(main).catch((err) => {
    log("fatal:", err && err.stack ? err.stack : err);
    dialog.showErrorBox("Docs Workbench", `Failed to start: ${err && err.message ? err.message : err}`);
    quitting = true;
    stopApi();
    app.quit();
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && apiBaseUrl) createWindow();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("before-quit", () => {
    quitting = true;
    stopApi();
  });
  app.on("will-quit", () => stopApi());
}

// Last-resort cleanup: never leave an orphan uvicorn behind.
process.on("exit", () => {
  if (apiProcess) {
    try {
      apiProcess.kill("SIGKILL");
    } catch {
      /* already gone */
    }
  }
});
process.on("SIGINT", () => {
  quitting = true;
  stopApi();
  process.exit(0);
});
process.on("SIGTERM", () => {
  quitting = true;
  stopApi();
  process.exit(0);
});
