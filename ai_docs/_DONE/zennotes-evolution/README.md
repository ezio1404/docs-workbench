# ZenNotes-Inspired Evolution — Phase Plan

Date: 2026-06-11
Status: Phases 0–4 closed (0: 2026-06-12, 1–4: 2026-06-13); Phase 5 Stage A closed (2026-06-13); Stage B parked
Origin: `ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`

## Decision summary

- No stack migration. Docs Workbench already runs the same family of stack as
  ZenNotes (React + TypeScript + Vite). CodeMirror 6 is adopted as a
  component, not a platform.
- ~~Reader and Editor are **separate features**. The Reader stays read-only
  forever (stated invariant); editing lives in a new sibling Editor workspace.~~
  **Reversed 2026-06-15 (ADR-010, supersedes ADR-005):** Reader and Editor are
  **unified** into one document workspace with in-place CodeMirror editing
  (Editor / Split / Preview). Office formats stay view-only; annotation anchors
  re-validate on save. See `ai_docs/_DONE/unify-reader-editor/`.
- Markdown/text editing only. Office formats (PDF/DOCX/XLSX/CSV/HTML) remain
  view-only — that is the product's moat, not a gap.
- Electron is a shell around the existing web + API pair, never a requirement;
  the browser version stays first-class.

## Phase order

| Phase | File | Depends on | Size |
|---|---|---|---|
| 0 — Product decision on paper | `PHASE-0-product-decision.md` | — | S |
| 1 — Reader borrowables | `PHASE-1-reader-borrowables.md` | 0 | M |
| 2 — Write path + incremental indexing | `PHASE-2-write-path-and-indexing.md` | 0 | M |
| 3 — Editor workspace (CodeMirror 6) | `PHASE-3-editor-workspace.md` | 2 | L |
| 4 — ripgrep backend + `dw` CLI | `PHASE-4-cli-and-ripgrep.md` | 2 (CLI write cmds) | M |
| 5 — Electron shell | `PHASE-5-electron-shell.md` | 3 (Stage A can start after 1) | L |

Phases 1 and 2 are independent of each other. Phase 4 can overlap Phase 3.
Phase 5 Stage B (installers) is parked until everything else is stable.

NotebookLM-style synthesis and the ideas canvas are deliberately **not**
phases here: they sit on top of the `dw` CLI surface (Phase 4) and the Ask
workspace, and get their own discussion/spec when Phase 4 lands.

## Status tracking

Execution detail lives in two sibling files:

- `CHECKLIST.md` — per-item checkbox status for every phase (source of truth
  for progress; keep notes/refs inline there).
- `CLOSEOUT-HANDOFF.md` — one accumulating entry per **completed** phase
  (summary, verification, deviations, handoff). Single file by design; do
  not create per-phase closeout files for this plan.

Update the table below as phases progress; mirror milestones into
`ai_docs/_ARCHIVE/tracking/implementation-ledger.md` per the AI documentation
policy.

| Phase | Status | Notes |
|---|---|---|
| 0 | **Closed 2026-06-12** | ADR-005/ADR-006 accepted by owner; living state updated; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 1 | **Closed 2026-06-13** | Tags view, Connections panel (+ new `GET /api/links`), keyboard registry + `?` sheet, reading typography; browser-verified; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 2 | **Closed 2026-06-13** | `POST /api/files/write` (mtime-checked, Markdown/text only, 409 + sha256 on conflict), incremental index upsert + delete-from-index, anchor stale-flagging; 388 API tests green; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 3 | **Closed 2026-06-13** | Editor workspace (CodeMirror 6) behind `editor-enabled` flag; 3 explicit entry points (reader button, tree context menu, palette) gated to `.md`/`.txt`; save loop + 409 conflict dialog + reader freshness; mtime-precision JS save bug found & fixed client-side; browser-verified; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 4 | **Closed 2026-06-13** | ripgrep exact/regex line search (`GET /api/search?mode=exact\|regex` + `rg_search.py`, scanner-shared ignore rules, 2s/500 cap, 501 when `rg` absent) with a Ranked\|Exact\|Regex chip in Search; `dw` CLI (`apps/cli/`, stdlib-only, API-only) with list/read/search/tags/backlinks/append; 408 API+CLI tests green; manual end-to-end verified; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 5 | **Stage A closed 2026-06-13; Stage B parked** | Electron dev shell (`apps/desktop/` — `main.cjs` + `preload.cjs`): owns the backend lifecycle (free port → `uv run uvicorn` → health-gate → kill on quit, no orphan; relaunch-on-crash offer), renderer served from the Vite dev server with a preload-injected absolute API base, native folder picker via IPC (web keeps `folder_picker.py`), window-state persistence, `docsworkbench://` stub, registry-driven menu accelerators, `just desktop`/`desktop-build`. Headless WSLg self-test verified the boot loop + port-collision + renderer↔API/CORS + no-orphan; GUI interactions deferred. Stage B (electron-builder installers + PyInstaller sidecar) parked. Closeout in `CLOSEOUT-HANDOFF.md` |
