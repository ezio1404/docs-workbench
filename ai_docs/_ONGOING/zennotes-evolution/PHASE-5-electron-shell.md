# Phase 5 — Electron Shell

Status: Stage A closed 2026-06-13 (dev shell; see `CHECKLIST.md` +
`CLOSEOUT-HANDOFF.md`); Stage B (packaged installers) parked
Size: L (split into two stages; Stage B parked until the rest is stable)
Depends on: Stage A can start after Phase 1; full value after Phase 3
ADR: "Desktop shell: Electron wrapping the existing web + API pair" (Phase 0, ADR B)

## CPO framing

The deliverable is "Docs Workbench as an app icon": launch one thing, get
window + backend + vault restore. No terminal, no browser tab. Same single
local user; no new capabilities beyond packaging and native window behavior.
The browser flow (`pnpm dev` + uvicorn) remains first-class and unchanged —
the shell is additive, never required.

## Architecture

```
Electron main ── spawns ──▶ uvicorn (127.0.0.1, random free port)
      │                            ▲
      └── BrowserWindow ──▶ Vite build, API base URL injected via preload
```

The renderer keeps talking plain HTTP to the API, so the preload/IPC surface
stays tiny: API port, native dialogs, window controls.

## Stage A — dev shell

1. New `apps/desktop/` workspace:
   - Electron main + preload; `contextIsolation: true`,
     `nodeIntegration: false`, sandboxed renderer.
   - Single-instance lock.
2. Backend lifecycle in the main process:
   - Spawn the API (`uv run uvicorn docs_workbench_api.main:app`) on a free
     port; poll `/api/health` before showing the window; kill the child on
     quit (and on crash, offer relaunch).
3. Native folder picker:
   - When running in the shell, the folder-pick flow uses Electron's
     `dialog.showOpenDialog` via IPC; web mode keeps the existing
     `apps/api/docs_workbench_api/folder_picker.py` path. Same layered
     pattern as `DOCS_WORKBENCH_FILE_EDITOR`.
4. Window-state persistence (bounds, maximized) stored beside the existing
   workspace restore.
5. Register the `docsworkbench://` URL scheme (stub handlers now; Phase 4's
   `dw edit` consumes it later).
6. Menu accelerators generated from the Phase 1 keyboard registry — one
   source of truth for shortcuts in both web and desktop.
7. `justfile`: `desktop` (run shell in dev) and `desktop-build` targets;
   update `docs/3-dev/setup-guide.md` (stack change → justfile + CI + setup
   docs together, per the repo-hygiene rule).

## Stage B — packaged installers (parked until A + Phases 1–4 are stable)

8. Bundle the Python backend with PyInstaller as a sidecar binary —
   **core API only**; optional extras (`[docling]`, `[ocr]`, `[markitdown]`)
   stay pip-install-for-power-users to keep bundle size sane.
9. electron-builder targets: Windows exe first (primary dev machine),
   Linux AppImage second, macOS unsigned later.
10. Explicit Won't-Have for now (matches the no-cloud stance): auto-update,
    code signing, crash reporting.

## Verification

- Stage A: launch via `just desktop` → window appears only after
  `/api/health` is green; pick a vault through the native dialog; full
  read/search/compare/ask loop works; quitting leaves no orphan uvicorn
  (check process table); second launch focuses the first instance.
- Port collision test: run the shell while a manual uvicorn holds 8787 —
  shell must come up on its random port regardless.
- Stage B: packaged app runs on a machine with no Python/uv/node installed.

## Risks

- **Dev environment is WSL2**: Electron windows under WSLg are flaky.
  Realistic loop: code in WSL, run/test the shell on the Windows side.
  Decide where the desktop dev loop lives at Stage A kickoff — this is the
  first thing to validate, before writing more shell code.
- PyInstaller + FastAPI/uvicorn has known pitfalls (dynamic imports,
  worker spawn); budget real time for Stage B, and do not let it block
  anything else.
- Zombie backend processes on crash — the main process must own
  child-process cleanup on every exit path.

## Exit criteria

Stage A: `just desktop` gives the full workbench in a native window with
native folder picking, verified per the checklist; ledger row added.
Stage B: a packaged installer runs clean on a Python-free machine.
