// Minimal WSLg viability probe for the Phase 5 Electron shell.
//
// Goal (Stage A, item 1): determine whether an Electron window can actually
// render under WSLg before committing to a single-environment dev loop. This
// file is intentionally NOT the real shell — no backend spawn, no IPC, no
// single-instance lock yet. It opens one window, proves it painted by writing
// a screenshot, logs every failure path, then quits.
//
// Launched via `--no-sandbox` (see package.json `probe:wslg`) so the probe
// isolates the WSLg *rendering* question from the unrelated chrome-sandbox
// setuid-root requirement, which is a separate Stage A concern.

const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const SHOT_PATH = process.env.PROBE_SHOT || "/tmp/dw-desktop-probe.png";
const log = (...a) => console.log("[probe]", ...a);

let captured = false;

async function captureAndQuit(win, reason) {
  if (captured) return;
  captured = true;
  try {
    const image = await win.webContents.capturePage();
    const png = image.toPNG();
    fs.writeFileSync(SHOT_PATH, png);
    const { width, height } = image.getSize();
    log(`SCREENSHOT ok (${reason}): ${SHOT_PATH} ${width}x${height} ${png.length}b`);
  } catch (err) {
    log("SCREENSHOT FAILED:", err && err.message ? err.message : err);
  } finally {
    setTimeout(() => app.quit(), 300);
  }
}

app.whenReady().then(() => {
  log("app ready · electron", process.versions.electron, "· chrome", process.versions.chrome);

  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    show: false,
    backgroundColor: "#1e3a8a",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once("ready-to-show", () => {
    log("ready-to-show → showing window");
    win.show();
  });
  win.webContents.on("did-finish-load", () => {
    log("did-finish-load");
    // small delay to let the GPU/compositor paint before capture
    setTimeout(() => captureAndQuit(win, "did-finish-load"), 800);
  });
  win.webContents.on("did-fail-load", (_e, code, desc) =>
    log("DID-FAIL-LOAD:", code, desc),
  );
  win.webContents.on("render-process-gone", (_e, details) =>
    log("RENDER-PROCESS-GONE:", JSON.stringify(details)),
  );

  win.loadFile(path.join(__dirname, "probe.html"));
});

app.on("child-process-gone", (_e, details) =>
  log("CHILD-PROCESS-GONE:", JSON.stringify(details)),
);
app.on("window-all-closed", () => app.quit());
process.on("uncaughtException", (err) => {
  log("UNCAUGHT:", err && err.stack ? err.stack : err);
  app.quit();
});

// Hard safety net: never let the probe hang the session.
setTimeout(() => {
  log("WATCHDOG timeout — quitting");
  app.quit();
}, 25000);
