# Docs Workbench — UI/UX Review

A visual walkthrough and design critique of the current Docs Workbench web UI,
captured from the running app on `http://127.0.0.1:5173` (Reader/Compare/Search/Ask
workspace, light + dark themes).

- **Captured:** 2026-06-15, viewport 1440×900, default seeded vault
  (*Architecture and Infra Study*, 9 sources).
- **Method:** headless Chromium via chrome-devtools, one screenshot per surface and
  per meaningful interactive state.

## Documents

| File | What it covers |
| --- | --- |
| [`ui-critique.md`](./ui-critique.md) | Full screen-by-screen inventory **and** the design critique, severity-ranked, with prioritized recommendations. |
| [`screenshots/`](./screenshots) | All 18 source PNGs referenced by the critique. |

## TL;DR

The app is **functionally rich and visually coherent** — a genuine three-pane
documentation workbench with strong theming, a focus mode, reading metadata, and
snippet search. The dominant UX risk is **density and redundancy**, not capability:

1. **Three stacked header bars** plus per-chip micro-actions crowd the top ~120px.
2. **Redundant entry points** — Compare / Search / Ask each exist as a *global tab*,
   a *per-document action*, and (for AI) a *side drawer* — so the same verb means
   three different things.
3. **Right-rail duplication** — on Compare and Search the right rail mostly repeats
   controls already shown in the center.
4. **Quiet empty states and tiny, low-contrast targets** reduce discoverability and
   accessibility.

See [`ui-critique.md`](./ui-critique.md) for the evidence and the fix list.
