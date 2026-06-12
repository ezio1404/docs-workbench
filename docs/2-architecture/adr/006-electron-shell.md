# ADR-006: Desktop Shell — Electron Wrapping the Existing Web + API Pair

**Date:** 2026-06-11
**Status:** Accepted (2026-06-12)

---

## Context

Docs Workbench runs as a local client/server pair: a Vite/React web app
talking to a FastAPI/uvicorn backend on localhost (default port 8787).
Launching it today requires a terminal (API) plus a browser tab (web). The
desired experience is "an app icon": launch one thing, get a window, the
backend, and the restored workspace.

The OS-coupled pieces already exist on the Python side
(`folder_picker.py`, `file_opener.py`, `folder_opener.py` shell out to
native tools), so the app already behaves like a desktop app that happens to
render in a browser.

Constraint: the browser flow (`pnpm dev` + uvicorn) must remain first-class —
the shell is additive, never required. Development happens in WSL2, where
Electron windows are flaky; the shell will be run/tested on the Windows side.

---

## Decision

Add an **Electron shell** in `apps/desktop/` that wraps the existing pair
without modifying it:

```
Electron main ── spawns ──▶ uvicorn (127.0.0.1, random free port)
      │                            ▲
      └── BrowserWindow ──▶ Vite build, API base URL injected via preload
```

- The main process owns the Python API as a child process: spawn on a
  random free port, poll `/api/health` before showing the window, kill on
  quit, single-instance lock.
- Renderer security: `contextIsolation: true`, `nodeIntegration: false`,
  sandboxed. The renderer keeps talking plain HTTP to the API, so the
  preload/IPC surface stays tiny (API port, native dialogs, window
  controls).
- In-shell folder picking uses Electron's `dialog.showOpenDialog` via IPC;
  web mode keeps the existing `folder_picker.py` path (same layered pattern
  as `DOCS_WORKBENCH_FILE_EDITOR`).
- Two stages: **Stage A** dev shell (run from the repo), **Stage B**
  packaged installers (PyInstaller sidecar for the core API — optional
  extras `[docling]`/`[ocr]`/`[markitdown]` excluded — plus
  electron-builder). Auto-update, code signing, and crash reporting are
  explicit Won't-Haves for now, matching the no-cloud stance.

---

## Reasons

- The app is already a localhost client/server pair; a shell is the
  smallest change that delivers the desktop experience. Nothing is
  rewritten.
- ZenNotes proves this exact shape (shared web core + Electron desktop) at
  comparable scale.
- A random free port plus health-check removes the "8787 already in use"
  failure class entirely.
- Keeping HTTP between renderer and API means the web and desktop builds
  share one code path; only the folder picker branches.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Tauri | Smaller binaries, but adds a Rust toolchain and a second IPC model for no product gain; the heavy part of the bundle is the Python sidecar either way |
| PWA install | No process ownership: cannot spawn/supervise the API, no native dialogs or single-instance behavior |
| Rewrite backend in Node to bundle inside Electron | Discards the working FastAPI backend, parsers, and extraction lane; enormous cost |
| Ship desktop-only (drop browser mode) | Browser mode is the daily dev loop in WSL2 and the simplest deployment; the shell must stay additive |

---

## Consequences

**Positive:**
- One-click launch with backend lifecycle, native folder picking, window
  state, and a `docsworkbench://` deep-link scheme (later consumed by
  `dw edit`).
- Menu accelerators generate from the same keyboard registry as the web app.

**Negative / Trade-offs:**
- Electron bundle weight; accepted as the proven path.
- A second app surface to verify (`just desktop` targets, setup-guide
  updates) per the repo-hygiene rule.

**Risks:**
- WSL2 dev loop: build in WSL, run on Windows — validate this loop first at
  Stage A kickoff before writing more shell code.
- PyInstaller + FastAPI/uvicorn pitfalls (dynamic imports, spawn behavior);
  Stage B is parked behind its own milestone and blocks nothing else.
- Orphaned uvicorn children on crash; the main process must own cleanup on
  every exit path.
