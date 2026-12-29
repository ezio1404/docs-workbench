---
focus: Fast reading. N3 is done; N2 (daily launchers on the prod build) is next
next: N2 daily launchers on the prod build
plan: NEXT.md
---
# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session: the current focus and the one before it,
nothing older. It is also the session handoff.

## Current Focus (2026-12-24)

- N3 is done: reading builds no editor, the editor keeps one CodeMirror view,
  and the previous document stays on screen while the next one loads. Recents
  now records opens only. Numbers, checks and limits are in
  `ai_docs/performance/2026-12-24-file-switch-fixes.md`.
- Next is N2 (daily launchers use the prod build). On a slowed CPU the dev build
  was about 700 ms behind the click in every variant tested, so the launcher is
  now the largest remaining lever. See `NEXT.md`.
- The "lags indefinitely" report (35 files, clicking down the list) was not
  reproduced on this PC, before or after the fixes. It needs a run on the
  machine where it happens.
- The guard rails in `GOALS.md` are proposed and still need the owner's
  ratification.

## Previous Focus (2026-12-22)

- The Board stays on tldraw 5.5.2 with fixes only. Our own engine, mydraw, will
  replace it once it passes the swap gate in `GOALS.md` (decided 2026-11-09).
- Docs were reorganized 2026-12-23. The queue is `NEXT.md`, track status is
  `ROADMAP.md`, and retired files are in `ai_docs/_ARCHIVE/`.
- Board v2 Phases 0–5 are done (2026-10-21). Older history is in
  `ai_docs/_ARCHIVE/living-state/NOW-history-2026-05-to-2026-06.md`.
