# ZenNotes Visual Parity — Theming, Highlighting, Layout & Settings

Date: 2026-06-13 (last update 2026-06-14)
Status: **Complete — all 8 phases done and verified in-browser.** Owner ratified
the 5 defaults 2026-06-13 (highlight.js; GitHub + keep Warm; the other three —
`data-theme`/`data-variant` model, user-level persistence, ~76ch measure — were
already realized in the working tree and accepted). Screenshots in
`playwright/phase-{1-layout,2-theme,3-syntax,4-settings,5-chrome,6-tree,7-families}/`.
**Phase 7** (2026-06-14) added 6 theme families — Nord, Catppuccin, Solarized,
Tokyo Night, One, Gruvbox — each Light + Dark, as 12 `index.css` token tables
(own `--syntax-*` palette each) + catalog entries; the picker/Appearance grid
needed no change (data-driven over `THEME_FAMILIES`).
Next: nothing parked — the track is closed.
Shape: One big master plan. **1 topic = 1 feature = 1 phase.** This file is the
source of truth — when a phase closes, tick its boxes and bump the **x / 8**
tracker below. Per-phase docs can be spun out later (like
`zennotes-evolution/`); for now everything lives here.

## Context

ZenNotes (the app the owner compared us against) feels more *polished* than
Docs Workbench, and the owner specifically wants its **GitHub Dark** look. The
analysis of five screenshots showed the polish is **architectural, not a single
pretty theme**:

- ZenNotes themes are **Family × Mode × Variant** (e.g. GitHub × Dark × Dimmed),
  driven from a small set of well-known palettes (GitHub, Nord, Catppuccin,
  Solarized, …) feeding one consistent token set across every surface.
- Code blocks are **fully syntax-highlighted**; our reader emits monochrome
  `<pre><code>` (`apps/web/src/lib/markdown/index.ts:91`). This is the single
  biggest visual gap.
- A dedicated **Settings → Appearance** home exposes family/mode/variant +
  chrome toggles (dark-sidebar tint, disclosure arrows), saved per-device.
- Dense, coherent **chrome**: breadcrumb, status-bar metrics (backlinks · words
  · chars · read-time), tree count badges, designed empty states.

Separately, the owner flagged a real **large-resolution scaling bug** in our
app. Confirmed in code: the center column has no width cap in the default
layout (`max-w-5xl` only applies in focused mode —
`apps/web/src/components/AppShellWorkspaceMain.tsx:40`) and the reading measure
defaults to unbounded (`--reading-width: none`, `width: 0` —
`ThemeProvider.tsx:27`, `workspaceStorage.ts:36`), so on a wide monitor text
runs 200+ chars beside fixed-px chrome (`grid-cols-[300px_1fr_360px]` —
`useAppShellController.ts:452`).

**Today's theme system:** one binary `dark: boolean` held in
`features/theme/ThemeProvider.tsx`, persisted **per-vault** inside
`StoredWorkspaceState` (`workspaceStorage.ts:22`), toggling a `.dark` class.
Colors are ~10 flat HSL tokens in `index.css` (`:root` / `.dark`), mapped in
`tailwind.config.ts`. A single sun/moon button in `AppShellHeader.tsx:149`.

**Intended outcome:** a structured multi-theme system (GitHub family first,
matching the owner's preference), real syntax highlighting, a Settings home, a
fixed scaling model, and chrome density that closes the "polish" gap — without
touching the read-only product semantics.

## Phase 0 defaults — **RATIFIED 2026-06-13**

- **Theme model:** `data-theme="<family>"` + `data-variant="<variant>"` on
  `<html>`, with token tables per family/variant; keep the `.dark` class in sync
  so Tailwind `dark:` utilities and the CM6 editor theme still work.
- **Persistence:** move theme to a **user-level** localStorage key (like reading
  typography), not the per-vault snapshot; migrate the existing `dark` boolean
  on first load. (Matches ZenNotes' "saves on this device.")
- **Families v1:** **GitHub** (Light, Dark, Dark Dimmed) **+ keep current
  "Warm"** (Light + Dark) so nothing is lost. More families → Phase 7.
- **Highlighter:** **highlight.js** — ships official GitHub light/dark themes and
  drops into markdown-it's `highlight` option with minimal code; lighter than
  Shiki. (ADR records Shiki as the higher-fidelity alternative if wanted later.)
- **Default reading measure:** cap at ~`76ch` in the normal layout instead of
  `none`.

## Phase tracker — **8 / 8 complete**

- [x] **Phase 0** — Product decision on paper (CPO + ADR) · S · blocks all — **done 2026-06-13**
- [x] **Phase 1** — Large-resolution layout & reading-measure fix · S–M · independent — **done; verified in-browser 2026-06-13**
- [x] **Phase 2** — Theme token architecture (Family × Mode × Variant) · L · needs 0 — **done; verified in-browser 2026-06-13**
- [x] **Phase 3** — Code & diagram syntax highlighting · M · needs 2 — **done; verified in-browser 2026-06-13**
- [x] **Phase 4** — Settings → Appearance surface + theme picker · M · needs 2 — **done; verified in-browser 2026-06-13**
- [x] **Phase 5** — Reader chrome: breadcrumb + status-bar metrics · M · needs 2 (tokens) — **done; verified in-browser 2026-06-14**
- [x] **Phase 6** — Sidebar/tree density: count badges, sort, empty states · M · needs 2 (tokens) — **done; verified in-browser 2026-06-14**
- [x] **Phase 7** — Additional theme families (Nord, Catppuccin, Solarized, Tokyo Night, One, Gruvbox) · M · needs 2+3 — **done; verified in-browser 2026-06-14**

---

## Phase 0 — Product decision on paper (CPO + ADR)

**Goal:** ratify the theming/visual-parity scope before any code, per
`.agent/rules/cpo-cto/RULE.md` (mirrors how `zennotes-evolution` started).

- [x] PRD (`docs/1-product/prd.md`): added Must-Haves — themes (Family × Mode ×
      Variant, GitHub + Warm) and syntax-highlighted code blocks — 2026-06-13
- [x] Acceptance criteria (`docs/1-product/acceptance-criteria.md`): added
      "Feature Criteria — Theming & Visual Parity" (persist per-device + survive
      reload/vault-switch; readable measure 1280–3840px; office formats
      unaffected) — 2026-06-13
- [x] ADR-007 "Theme architecture: Family × Mode × Variant token tables via
      `data-theme`/`data-variant`, user-level persistence" — Proposed 2026-06-13
- [x] ADR-008 "Syntax highlighting via highlight.js in markdown-it + CM6" —
      Proposed 2026-06-13
- [x] Owner ratified the 5 defaults — 2026-06-13 (highlight.js; GitHub + keep
      Warm; the data-theme model, user-level persistence, and ~76ch measure
      were already in the working tree and are accepted)
- [x] Living state updated: `ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md`, `NOW.md`, `BACKLOG.md`,
      `docs/context/current.md` (+ `TODO.md`) — 2026-06-13. `DECISIONS.md`
      deferred until the owner ratifies the defaults.
- [x] This doc registered in `_ARCHIVE/tracking/implementation-ledger.md` (Proposed)
      + status line above updated — 2026-06-13

## Phase 1 — Large-resolution layout & reading-measure fix

**Goal:** the app stays readable and coherent on wide/high-res displays.
Independent of theming → ship first.

- [x] Reading measure capped by default (~`76ch`): `--reading-measure-auto: 76ch`
      and `.markdown-body { max-width: var(--reading-width, var(--reading-measure-auto)) }`;
      `DEFAULT_READING_SETTINGS.width = 0` (Auto), `READING_MEASURE_DEFAULT_CH = 76`
      (`index.css:21,179`, `workspaceStorage.ts:44,52`)
- [x] Reading column centred via `.markdown-body { margin-inline: auto }`
      (`index.css:180`); `AppShellWorkspaceMain.tsx:45` also caps+centres the
      main in the rail-collapsed / focus layout; a `standard | full` width mode
      adds a 4k bound `--reading-full-max: 1600px` (`index.css:24,186`)
- [x] Reading settings hold an explicit width override + an "Auto" (0) position
      mapping to `--reading-measure-auto`; lives in `SettingsDialog`
      (the old `ReadingSettingsPopover` folded in)
- [x] **Verified in-browser 2026-06-13** at 1280 / 2560 / 3840px: no horizontal
      overflow at any width; measure capped at 76ch (~70 chars at 2560/3840,
      ~53 at 1280 with both rails open), text centred (equal margins) — no
      dead-zone. Screenshots: `playwright/phase-1-layout/reader-{1280,2560,3840}.png`
      (+ `reader-2560-dark-baseline.png`). Theme persistence confirmed: setting
      `theme-mode.v1=dark` survives reload.

## Phase 2 — Theme token architecture (Family × Mode × Variant)

**Goal:** replace the binary `dark` with a structured, extensible theme system;
ship GitHub family + keep Warm.

- [x] Theme registry module (`features/theme/themes.ts`): typed catalog of
      families/variants + swatches + `resolveVariant` for the provider and the
      Phase-4 picker. Token **values** live in `index.css` keyed by
      `data-theme`/`data-variant` (the existing CSS-token pattern), not in TS.
- [~] 3-tier background layering: GitHub renders with the existing canvas
      (`--background`) + subtle (`--muted`) tiers; the distinct **inset** tier is
      deferred to **Phase 3**, where code blocks/inputs actually consume it (no
      unused token added now). Same reason **syntax token vars** land in Phase 3.
- [x] `ThemeProvider.tsx`: holds `{ family, variant }` (mode stays its own axis);
      writes `data-theme`/`data-variant` on `<html>`, keeps `.dark` in sync, and
      `toggleTheme` still flips light/dark within the current family
- [x] Persistence: new user-level key `docs-workbench.theme-appearance.v1`
      (`{family, variant}`) in `workspaceStorage.ts`; mode persistence stays in
      the existing `theme-mode.v1`. The orphaned `dark` boolean was dropped from
      `StoredWorkspaceState` and from the write path in `useWorkspaceSnapshot.ts`
- [x] Seed tokens: **GitHub** Light / Dark / Dark-Dimmed (Primer values,
      computed to HSL) + **Warm** Light / Dark (unchanged `:root` / `.dark`)
- [x] **Verified in-browser 2026-06-13** at 1440px: all 5 variants apply with
      correct token/canvas values and persist across reload — GitHub Dark Dimmed
      `#22272e`, GitHub Dark `#0d1117`, GitHub Light `#fff`, Warm Dark unchanged
      `225 16% 12%`; every surface (header, sidebar, reader, code panels, right
      rail, buttons) reads correctly; zero console errors; `lint` (tsc) + web
      `build` green. Screenshots: `playwright/phase-2-theme/`. Theme is now
      user-level so a vault switch cannot change it.

## Phase 3 — Code & diagram syntax highlighting

**Goal:** colored code + theme-matched diagrams (the biggest visual win).

- [x] Added `highlight.js` (`^11.11.1`, common bundle) wired into the fence
      renderer via `highlightCodeHtml` in `lib/markdown/index.ts` (`codeBlockHtml`);
      Copy button + the Fold/diagram source path unchanged. Unknown langs and the
      `code_block` path fall back to escaped plain text
- [x] Token colors driven from theme CSS vars: `.hljs-*` rules in `index.css`
      (ported from GitHub's official hljs theme) read `--syntax-*`, so code
      recolors with the theme without re-rendering. **Folded in from Phase 2:**
      added `--syntax-{comment,keyword,entity,constant,string,variable,tag}` +
      `--syntax-{addition,deletion}-{fg,bg}` and a distinct `--canvas-inset`
      tier per table (`:root`/`.dark`/github light/dark/dimmed); code `<pre>` bg
      now uses `--canvas-inset`
- [x] CM6 editor theme tracks the app theme (`features/editor/EditorPane.tsx`):
      a CSS-var `EditorView.theme` + a `HighlightStyle` on the same `--syntax-*`
      vars (so family/variant track automatically); the CM6 `dark` flag swaps via
      a `Compartment` reconfigure on mode change — never recreates the view, so
      unsaved edits survive a toggle (verified)
- [x] Mermaid: `theme` is picked per mode (`dark` in dark, `neutral` in light) at
      render time and is part of the diagram cache key
      (`features/reader/useDiagramRendering.ts`). Graphviz styling N/A — no
      Graphviz renderer exists in the app
- [x] **Verified in-browser 2026-06-13** at 1440px: reader code colored across
      GitHub Light/Dark/Dark-Dimmed (token colors match Primer exactly, e.g.
      keyword `#cf222e`/`#ff7b72`/`#f47067`, inset `#f6f8fa`/`#161b22`/`#1c2128`);
      mermaid renders dark in dark mode; CM6 editor colored + recolors live on
      mode toggle with content preserved; copy buttons intact; zero console
      errors; `lint` (tsc) + web `smoke` (vite build) green. Screenshots:
      `playwright/phase-3-syntax/`. **Known limitation:** an already-rendered
      mermaid SVG keeps its colors on a *live* mode toggle until it is re-rendered
      (re-open/reload) — the markdown HTML and diagram SVGs are content-cached and
      a pure theme toggle does not invalidate them.

## Phase 4 — Settings → Appearance surface + theme picker

**Goal:** a real Settings home for appearance, plus a quick header picker.

- [x] Settings modal with a left nav (Appearance + Typography). Made the existing
      `SettingsDialog` **controlled** via a new `features/settings/SettingsProvider`
      (`open` + `category` + `openSettings(category?)`) so the header picker, the
      command palette, and keyboard can all drive the one dialog.
- [x] Appearance panel (`SettingsDialog.tsx` `AppearancePanel`): **Family** grid
      (cards w/ live swatch from `THEME_FAMILIES`), **Mode** (Light/Dark/Auto —
      Auto already follows `prefers-color-scheme` via the Phase-2 provider),
      **Variant** segmented (shown only when the family has >1 dark variant; hints
      "applies in dark mode" when in light), **Chrome** toggles (tinted sidebar +
      disclosure arrows) via a new `ThemeChrome` user-level pref
      (`docs-workbench.theme-chrome.v1`) written as `data-chrome-*` on `<html>`;
      `index.css` owns the effect (solid-muted `.app-chrome-sidebar`, `display:none`
      on `.tree-disclosure-arrow`)
- [x] Compact header **theme picker** (`features/theme/ThemePicker.tsx`): a Palette
      button w/ current-family swatch dot opening a Popover with Mode + Family +
      Variant + a "More appearance settings…" link into the full grid. Added beside
      the gear (the header already used a gear for Settings, not a sun/moon)
- [x] Command-palette "**Open settings**" (`useCommandItems.ts`) + keyboard "**t** —
      Cycle theme (light/dark/auto)" (`useAppShortcuts.ts`) via the Phase-1 registry
- [x] **Verified in-browser 2026-06-13** (GitHub Chrome via CDP, vault loaded):
      header picker applies family/mode/variant live across the whole app and
      persists (`theme-appearance.v1={github,dimmed}`, `theme-mode.v1`); GitHub Dark
      Dimmed inset resolves to `214 16% 13%` (`#1c2128`); tinted sidebar → solid
      `--muted` (`rgb(44,50,58)`), disclosure arrows → chevron `display:none`
      (`theme-chrome.v1={sidebarTint:true,treeArrows:false}`); `t` cycles
      dark→auto→light; command palette "Open settings" opens the dialog at
      Appearance; zero console errors; `lint` (line-check + tsc) + web `smoke`
      (vite build) green. Screenshots: `playwright/phase-4-settings/`

## Phase 5 — Reader chrome: breadcrumb + status-bar metrics

**Goal:** match ZenNotes' breadcrumb + dense bottom status bar.

- [x] Breadcrumb (folder path › file) above the reader doc — `ReaderBreadcrumb`
      in `ReaderPage.tsx` splits `displayPath` into folder segments joined by
      `ChevronRight`, file in `text-foreground font-medium`; keeps the
      `data-reader-display-path` hook on the `<nav>`; flat files render the
      filename only, the no-doc state keeps the placeholder line
- [x] Status bar component (`components/reader/ReaderStatusBar.tsx`): backlinks ·
      words · characters · est. read-time. Words/chars/read-time computed via
      `useMemo` from `document.content` (`\S+` word count, `length`, ceil(words/200)
      min 1); the backlink count reuses `useDocumentConnections(vaultId, path, false)`
      so it shares the exact cached query the Connections panel uses (no new fetch
      path). Rendered only for a fully-loaded, non-view-only doc; `sticky bottom-0`
      with `-mx-4` so it spans the column and pins to the bottom while scrolling
- [x] **Verified in-browser 2026-06-14** at 1440px (controlled `p5vault` +
      `AGENTS.md`): counts exact vs ground truth — AGENTS 444w/3,182c/3min/0
      backlinks; alpha 0/8/48; **target 2 backlinks** (alpha+beta)/18w/98c; long
      1,623w/9,174c/9min. Updates on tab switch (alpha→target 0/8/48 → 2/18/98);
      nested breadcrumb renders `guides › intro › getting-started.md`; sticky bar
      stays pinned over scrolled long-doc content (barBottom≈mainBottom) and sits
      below content on short docs; flex-wrap collapse, no overflow; zero console
      errors; `lint` (line-check + tsc) + web `smoke` (vite build) green.
      Screenshots: `playwright/phase-5-chrome/`

## Phase 6 — Sidebar/tree density: count badges, sort, empty states

**Goal:** the tree reads as dense and informative as ZenNotes'.

- [x] Per-folder child-count (descendant doc) badges in `DocumentTree.tsx` via a
      new `countTreeDocuments` helper (`lib/workbench.ts`); the same badge is
      added to the per-source section header in `AppShellSourceColumn.tsx`
- [x] Sort modes **Name / Recent (modified)** with a segmented control in
      `AppShellSourceColumn.tsx` (tree mode only). **Created/ctime was dropped
      for v1** — `stat` exposes no reliable cross-platform birthtime (Linux has
      none), so an unreliable axis was not worth shipping. The scan payload did
      *not* carry timestamps, so `DocumentSummary` was extended with `mtime_ns`
      (already in scope in `scan_cached`/the search index loop — no extra stat
      on the hot path; a rare single-doc path stats as a fallback). Sort is a
      recursive comparator in `buildTree` (folders first + alphabetical, file
      leaves newest-first under "modified"); the chosen mode is a **user-level**
      pref (`docs-workbench.tree-sort.v1`) threaded through
      `useScannedVaultDerivations`, so reading order follows the visible order
- [x] Designed empty states via a shared `components/EmptyState.tsx` (tinted
      icon + title + hint), used in the tree (no documents / filtered-out),
      `ConnectionsPanel` (no document open), and the comments/annotations panel
      (no comments yet)
- [x] **Verified in-browser 2026-06-14** (CDP, ai_docs vault, 220 docs):
      source-header + nested-folder badges match scan ground truth exactly
      (root 1, `_ONGOING` 25, `closeouts` 71, `upgrade-plan` 14, …); Name sort
      is alphabetical, Recent sort matches API `mtime_ns`-desc order exactly and
      persists as `tree-sort.v1=modified`; "No comments yet" empty state renders.
      API serves `mtime_ns` (≈1.78e18); `lint` (line-check + tsc) + web `smoke`
      (vite build) + API `pytest` (399 passed) green. Screenshots:
      `playwright/phase-6-tree/`

## Phase 7 — Additional theme families

**Goal:** breadth beyond GitHub once the architecture is proven.

- [x] Added 6 families — **Nord, Catppuccin (Latte/Mocha), Solarized, Tokyo Night
      (Day/Night), One (Atom), Gruvbox** — each Light + Dark. Catalog entries
      (label/description/swatch, single `default` dark variant) in
      `features/theme/themes.ts`; `ThemeFamily` union + a `THEME_FAMILY_IDS` list
      generalize `normalizeFamily` in `workspaceStorage.ts` (no longer hardcoded
      to github/warm). The picker + Appearance grid are data-driven over
      `THEME_FAMILIES`, so no UI-component change was needed
- [x] 12 token tables in `index.css` (`[data-theme="X"]` + `[data-theme="X"].dark`
      per family, same cascade as GitHub). Each table carries its **own** full
      `--syntax-*` palette (hljs/CM6 recolor automatically via the Phase-3 vars)
      rather than inheriting `:root`'s GitHub-light colors. UI tokens are the
      canonical palette values converted to HSL by a one-off generator script
- [x] **Verified in-browser 2026-06-14** (CDP, dev server): all **16**
      family×mode token tables resolve to the exact generated values and the
      `.dark` table correctly out-specifies the light table (computed-style sweep);
      real provider-path apply (localStorage `theme-appearance.v1`/`theme-mode.v1`
      + reload) confirmed for all 6 — `data-theme`/`.dark` set and persist; Nord
      dark body resolves `rgb(47,53,65)`/`#d8dee9`. Every surface (header, tabs,
      sources, sort, status bar, buttons/accents) reads coherently across
      Nord/Catppuccin/Tokyo Night/Solarized/Gruvbox; zero theme console errors
      (only a pre-existing tanstack-devtools deprecation warn); `lint`
      (line-check + tsc) + web `smoke` (vite build) green. Screenshots:
      `playwright/phase-7-families/`

---

## Critical files

- `apps/web/src/features/theme/ThemeProvider.tsx` — theme state + CSS var writer
- `apps/web/src/features/theme/ReadingSettingsPopover.tsx` — typography controls (fold into Settings)
- `apps/web/src/features/persistence/workspaceStorage.ts` — persistence + `dark` migration
- `apps/web/src/index.css` — token tables, `markdown-body`, code/diagram CSS
- `apps/web/tailwind.config.ts` — token → utility mapping (add tiers)
- `apps/web/src/lib/markdown/index.ts` — `codeBlockHtml` (`:91`), highlight hook
- `apps/web/src/features/reader/useDiagramRendering.ts` — mermaid theme (`:32`)
- `apps/web/src/features/editor/EditorPane.tsx` — CM6 editor theme
- `apps/web/src/components/AppShellWorkspaceMain.tsx` — center max-width (`:40`)
- `apps/web/src/features/workspace/useAppShellController.ts` — shell grid (`:452`)
- `apps/web/src/components/AppShellHeader.tsx` — theme toggle → picker (`:149`)
- `apps/web/src/components/{DocumentTree,AppShellSourceColumn,reader/ReaderPage}.tsx` — chrome

## Verification (overall)

- Per phase: `pnpm --dir apps/web lint` + `pnpm smoke` green; API `pytest` green
  if any endpoint changes (Phase 6 sort).
- Browser verification via the `local-browser-verification` skill at 1280 /
  2560 / 3840 px: theme apply + persist across reload and vault switch, colored
  code + diagrams in each GitHub variant, readable measure, Settings flows,
  breadcrumb/status-bar accuracy. Zero console errors.
- Each closed phase: tick its boxes here, bump the **x / 8** tracker, add an
  implementation-ledger row, and append a closeout entry — same discipline as
  `zennotes-evolution`.

## Notes / open questions for Phase 0

- Confirm families v1 (GitHub + Warm) and whether to pull any Phase-7 family
  forward (owner uses **GitHub Dark Dimmed**, which Phase 2 ships).
- Confirm highlight.js vs Shiki.
- Phase 6 sort needs file timestamps — verify the scan/tree payload before
  committing to created/modified sort, or scope to name-sort for v1.
