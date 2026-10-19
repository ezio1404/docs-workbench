# Closeout — Workspace switch: loading state, explained errors, no blank app

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`

## Problem (owner)

Switching workspace "just loads", and a selected folder that fails shows
"just an error". The owner wants a responsive loading state and a clear
"you cannot do this / here is why".

Root causes:

- `useScanRestore.handleScan` reset the reader, tabs, caches, marks and search
  **before** the scan, and `scan/started` cleared `vaultId`. The app went blank
  on every switch, and stayed blank after a failed scan.
- The only feedback was the sidebar status box ("Status: scanning" / red text).
- `openapiClient.responseError` re-read an already-consumed response body, so
  every API error (app-wide) showed the HTTP status text ("Bad Request")
  instead of the API's `detail`.

## What changed

- `VaultProvider`: `scan/started` keeps the current vault; it adds
  `scanningPath` and `scanError {path, message}` plus `dismissScanError`.
  `failScan(path, message)`.
- `useScanRestore`: scan first, then reset and restore. A failed scan leaves
  the current workspace untouched.
- New `components/WorkspaceScanStatus.tsx`:
  - `WorkspaceScanOverlay`: the current workspace is dimmed and blocked, with an
    "Opening “X”…" card (`role="status"`, shown after 150 ms so cached scans
    don't flash).
  - `WorkspaceScanErrorNotice`: a plain-language reason (folder not found / no
    readable documents / server unreachable / invalid path), the raw path,
    "You're still in “Y”", and Retry / Remove from list / Dismiss
    (`role="alert"`).
- `WorkspaceSwitcher`: while scanning it shows a spinner and "Opening X…" and is
  disabled (no second switch mid-scan). A failed entry gets a warning icon.
  Header "N changed" refresh is disabled while scanning.
- `openapiClient`: `responseError(response, data)` uses the parsed body.

## Verification (dev, headless Chromium 1600×1000)

- Broken folder (registered, then deleted): the switcher showed "Opening
  broken-ws…"; the workspace stayed (280 rows, same doc); the notice read
  "Couldn't open “broken-ws”: Folder not found … You're still in “ai_docs”."
  Screenshot: `playwright/workspace-switch-error-notice.png`.
- Slow real vault (`/mnt/c`): the overlay appeared at 150 ms, the switcher was
  locked, and the old workspace stayed visible until 65 docs loaded.
  Screenshot: `playwright/workspace-switch-loading.png`.
- "Remove from list" removed the entry from the API registry and closed the
  notice; switching back restored `ai_docs`.
- Stress tool, Editor mode (cold passes reload, so this covers the initial
  scan): all 8 pass. All policy checks pass. `pnpm run lint` and `vite build`
  pass.

## Notes

- The saved workspace list still contains stale entries from earlier agent
  test sessions (`/tmp/tmp*/project`, `/tmp/claude-1000/.../scratchpad/...`).
  They now fail with an explained notice; removing them is the owner's call.
- A scan cannot be cancelled mid-flight (no abort on `/api/scan`).

## Follow-up (owner): error centered, focus-taking

- `WorkspaceScanErrorNotice` is now an `alertdialog` centered over the same
  dimmed backdrop as the loading state. Focus moves to Retry. Escape, a
  backdrop click or Dismiss closes it, and focus returns to the workspace
  switcher (`data-workspace-switcher-trigger`), because the dropdown item that
  started the scan no longer exists.
- Verified: dialog centered in the workspace area (800, 457 in a 1600×857
  viewport); Retry focused on open; focus back on "Switch workspace" after
  Escape and after "Remove from list"; the test entry was removed from the
  registry. Screenshot: `playwright/workspace-switch-error-centered.png`.
