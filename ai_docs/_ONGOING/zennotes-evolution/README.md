# ZenNotes-Inspired Evolution — Phase Plan

Date: 2026-06-11
Status: Phase 0 closed 2026-06-12; code phases not started
Origin: `ai_docs/discussions/2026-06-11-zennotes-comparison-and-feature-inventory.md`

## Decision summary

- No stack migration. Docs Workbench already runs the same family of stack as
  ZenNotes (React + TypeScript + Vite). CodeMirror 6 is adopted as a
  component, not a platform.
- Reader and Editor are **separate features**. The Reader stays read-only
  forever (stated invariant); editing lives in a new sibling Editor workspace.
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
`ai_docs/____Tracking/implementation-ledger.md` per the AI documentation
policy.

| Phase | Status | Notes |
|---|---|---|
| 0 | **Closed 2026-06-12** | ADR-005/ADR-006 accepted by owner; living state updated; closeout entry in `CLOSEOUT-HANDOFF.md` |
| 1 | Not started | |
| 2 | Not started | |
| 3 | Not started | |
| 4 | Not started | |
| 5 | Not started | |
