---
focus: Fast reading (NEXT N2, N3); Board v2 done, tldraw gets fixes only until the mydraw swap
next: N2 daily launchers on the prod build, then N3 reading skips the editor
plan: NEXT.md
---
# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session: the current focus and the one before it,
nothing older. It is also the session handoff.

## Current Focus (2026-12-22)

- Next steps are N2 (daily launchers use the prod build) and N3 (reading skips
  the editor, no body unmount on switch). See `NEXT.md`.
- The Board stays on tldraw 5.5.2 with fixes only. Our own engine, mydraw, will
  replace it once it passes the swap gate in `GOALS.md` (decided 2026-11-09).
- The guard rails in `GOALS.md` are proposed and still need the owner's
  ratification.
- Docs were reorganized 2026-12-23. The queue is `NEXT.md`, track status is
  `ROADMAP.md`, and retired files are in `ai_docs/_ARCHIVE/`.
- 2026-12-29: phone and tablet access by QR code is built and not committed
  (`docs/3-dev/phone-access.md`). Open: a real phone has not scanned the code,
  and the workspace is not laid out for phone widths.

## Handoff (2026-12-28)

- The owner wants to rewrite the standalone app with other tools. The stack is
  not decided. First question: build the small Tauri + Rust + Svelte trial?
  Until then the queue above stands.
- `packages/doc-view` works and is committed on branch `feat/doc-view`.
- Start from `ai_docs/closeouts/2026-12-28-rewrite-options-and-next-start.md`.

## Previous Focus (2026-10-21)

- Board v2 Phases 0–5 are done (Board is a workspace tab inside AppShell).
  Its "Later" row (templates, collaboration, Excalidraw) moved to mydraw on
  2026-11-09.
- `ROADMAP.md` was refreshed 2026-10-22 (all tracks, old vs new, stale-doc triage). The May–June history that
  used to follow is in `ai_docs/_ARCHIVE/living-state/NOW-history-2026-05-to-2026-06.md`.
