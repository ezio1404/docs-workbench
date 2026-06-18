---
title: ZenNotes Polish Phase 7 — Additional Theme Families (track closed)
date: 2026-06-14
status: implemented
tags:
  - docs-workbench
  - closeout
  - theming
  - zennotes-polish
---

# ZenNotes Polish Phase 7 — Additional Theme Families

Closes the final phase of the `zennotes-polish` track — **8 / 8 phases done.**

## Scope

Added 6 new theme families on top of the GitHub + Warm v1 set, each with a
**Light** and **Dark** table:

- **Nord** (Snow Storm light / Polar Night dark)
- **Catppuccin** (Latte / Mocha)
- **Solarized** (Light / Dark)
- **Tokyo Night** (Day / Night)
- **One** (Atom One Light / Dark)
- **Gruvbox** (Light / Dark, medium contrast)

The Phase-2 architecture made this purely additive: themes are
`data-theme="<family>"` (+ `.dark`) token tables in `index.css`, and both the
header picker and Settings → Appearance grid are data-driven over
`THEME_FAMILIES`. **No UI-component code changed.**

## Changed Files

- `apps/web/src/index.css` — 12 token tables (`[data-theme="X"]` +
  `[data-theme="X"].dark` per family). Same cascade as GitHub: the `.dark`
  family table out-specifies the light table in dark mode. Each table carries
  its **own** full `--syntax-*` palette so highlight.js / CM6 recolor
  automatically (Phase-3 vars) rather than inheriting `:root`'s GitHub-light
  syntax colors.
- `apps/web/src/features/theme/themes.ts` — 6 `THEME_FAMILIES` catalog entries
  (label / description / canvas swatch; single `default` dark variant each).
- `apps/web/src/features/persistence/workspaceStorage.ts` — grew the
  `ThemeFamily` union and added a `THEME_FAMILY_IDS` list so `normalizeFamily`
  validates against the list instead of the hardcoded `github`/`warm` check.
- `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md`,
  `ai_docs/____Tracking/implementation-ledger.md` — phase + track closeout.
- `playwright/phase-7-families/` — verification screenshots.

UI token values were produced by a one-off hex→HSL generator (canonical family
palettes → the file's `H S% L%` format) to avoid hand-conversion errors; syntax
tokens stay hex.

## Verification

- `pnpm --dir apps/web lint` (line-check + tsc) and `pnpm smoke` (vite build)
  both green.
- CDP against the dev server: a computed-style sweep confirmed all **16**
  family×mode tables resolve to the exact generated values and the `.dark` table
  correctly out-specifies the light table. Real provider-path apply (localStorage
  `theme-appearance.v1` / `theme-mode.v1` + reload) confirmed for all 6 — the
  `data-theme` attribute and `.dark` class are set and persist (Nord dark body
  resolves `rgb(47,53,65)` / `#d8dee9`). Every chrome surface (header, tabs,
  sources, sort, status bar, buttons / accents) reads coherently across
  Nord / Catppuccin / Tokyo Night / Solarized / Gruvbox. Zero theme console
  errors (only a pre-existing tanstack-devtools deprecation warning).

## Source Of Truth

`apps/web/src/index.css` (token tables) and
`apps/web/src/features/theme/themes.ts` (catalog). Track plan:
[[../_ONGOING/zennotes-polish/MASTER-PLAN]].

## Remaining Risk

Light-mode syntax palettes for a few families (Nord, Tokyo Night Day) were
hand-tuned for contrast on the lighter canvas rather than taken from an official
light syntax theme, since not every family ships one. They read cleanly but are
the most likely spot for a future color nudge. Per-family extra dark sub-variants
(Catppuccin Frappé/Macchiato, Tokyo Night Storm, Gruvbox hard/soft) were
intentionally left out of v1 to match the plan's "light/dark" scope; the
`data-variant` axis is already there if they're wanted later.
