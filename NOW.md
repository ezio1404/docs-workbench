---
focus: judge how strongly Compare, Board, Search/Ask and Read are connected
next: owner reads the assessment; scan the QR code with a real phone; the Tauri trial is on hold
plan: NEXT.md
---
# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session: the current focus and the one before it,
nothing older. It is also the session handoff.

## Current Focus (2026-12-31)

- **Start here:** the owner wants to know how strongly Compare, Board, Search and
  Ask, and Read are connected, before any rewrite. The Tauri + Rust + Svelte trial
  is on hold until then. Background:
  `ai_docs/closeouts/2026-12-28-rewrite-options-and-next-start.md`.
- N3 is done and merged: reading builds no editor, the editor keeps one
  CodeMirror view, and the previous document stays on screen while the next one
  loads. Numbers and limits:
  `ai_docs/performance/2026-12-24-file-switch-fixes.md`.
- The merge joined it with the 2026-12-27 rapid-click fix: at most one document
  opens per frame. Recents are now written only by `POST /api/recents`, not by a
  read. Windows numbers:
  `ai_docs/performance/2026-12-30-windows-file-switch-after-merge.md`.
- N2 is done: the desktop launchers show the built page. Closeout, with what is
  left: `ai_docs/closeouts/2026-12-30-tab-fix-desktop-build-phone-layout.md`.
- Phone and tablet access by QR code is merged (`docs/3-dev/phone-access.md`).
  The workspace now fits phones and tablets. Open: a real phone has not scanned
  the code.
- The "lags indefinitely" report (35 files, clicking down the list) was not
  reproduced on the Windows PC. It needs a run on the machine where it happens.
- The guard rails in `GOALS.md` are proposed and still need the owner's
  ratification.

## Previous Focus (2026-12-22)

- The Board stays on tldraw 5.5.2 with fixes only. Our own engine, mydraw, will
  replace it once it passes the swap gate in `GOALS.md` (decided 2026-11-09).
- Docs were reorganized 2026-12-23. The queue is `NEXT.md`, track status is
  `ROADMAP.md`, and retired files are in `ai_docs/_ARCHIVE/`.
- Board v2 Phases 0–5 are done (2026-10-21). Older history is in
  `ai_docs/_ARCHIVE/living-state/NOW-history-2026-05-to-2026-06.md`.
