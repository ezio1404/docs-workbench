---
focus: Fast reading (ROADMAP N2, N3); Board v2 done, tldraw gets fixes only until the mydraw swap
next: N2 daily launchers on the prod build, then N3 reading skips the editor
plan: ROADMAP.md
---
# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session.

## Current Focus (2026-12-22)

- Next steps are N2 (daily launchers use the prod build) and N3 (reading skips
  the editor, no body unmount on switch). See `ROADMAP.md` §4.
- The Board stays on tldraw 5.5.2 with fixes only. Our own engine, mydraw, will
  replace it once it passes the swap gate in `GOALS.md` (decided 2026-11-09).
- The guard rails in `GOALS.md` are proposed and still need the owner's
  ratification.

## Previous Focus (2026-10-21)

- Board v2 Phases 0–5 are done (Board is a workspace tab inside AppShell).
  Its "Later" row (templates, collaboration, Excalidraw) moved to mydraw on
  2026-11-09.
- `ROADMAP.md` was refreshed 2026-10-22 (all tracks, old vs new, stale-doc triage); the sections below are history
  from May–June 2026.

## Current Focus (2026-05-22)

- **P0 — Upgrade plan in flight.** Current long-form handoff:
  `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`. FE Phase 3 is complete (3.1
  through 3.11). Phase 4.1 router foundation is complete, and Phase 4.2
  route-level compact URL ownership is complete. Phase 5 reader resource cache
  Query wrap is complete; the reader cache remains the scheduler/referrer/ETag
  owner while document body reads flow through `qk.reader.document(vaultId, path)`.
  Phase 6.1 route preload policy is complete; view-only document hover/focus
  preloads route chunks only and does not fetch `/api/read` bodies.
  Phase 6.2 sidecar-deferred guards are complete; annotations/bookmarks stay
  outside the document-open path, selected-file memory remains drawer-open only,
  and CDP verification confirms reader content renders while sidecars are
  paused. Phase 6.3 hover-prefetch hit-rate proof, the router-context seam,
  the first ReaderRoute loader migration, and the sidecar Query consumer
  migration are complete; `ReaderRoute` now seeds Query from cached
  annotations/bookmarks/memory peeks without fetching sidecars, and
  `MarksProvider` / `AIChatProvider` read those Query keys when present while
  keeping provider-owned fetch/revalidation.
  The same-day reader interaction regression is fixed: loader deps are path-only,
  and internal markdown links activate Reader through route-aware navigation.
  `urlState.ts` remains for initial compact URL reads and path helpers during
  compatibility soak. Latest closeout:
  `ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md`.
  Fixed bug note:
  `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.
  Next FE choice: wait for BE/DB route data to unblock Phase 7, pick another
  route loader slice only with a documented reason, or rerun real-vault runtime
  metrics before product-level performance claims.
  BE/DB foundation is now in progress. BE P0.1 (`apps/api/pyproject.toml`)
  landed 2026-05-22; closeout at
  `ai_docs/closeouts/2026-05-22-be-p0-1-api-package-manifest.md`. Next BE step
  is P0.2 (durable FTS5 `MATCH` + `bm25()` in `search_index.py`) or P0.3
  (ADR-00X extraction lane). New product features stay in later phases after
  all three P0 gates pass.
  **2026-05-22 session:** L1–L2–L3 cache invalidation seam discussion analyzed
  and cross-referenced against the live codebase
  (`ai_docs/discussions/2026-05-22-l1-l2-l3-cache-invalidation-seam.md`).
  Adversarial Codex review ran against the full working tree; three findings
  surfaced: [HIGH] markdown render cache key ignores link-resolution registry
  context, [MEDIUM] preview launcher has no API backend path, [MEDIUM] API test
  scripts fail from a clean uv install. All three findings were aligned to the
  existing phase ladder and written into the correct acceptance gates:
  FE-PLAN.md Phase 5 gate + §6 risk row (markdown render cache /
  ScanFingerprint), BE-DB-FOUNDATION-PLAN.md P0.1 gate (--extra dev clean
  install), BE-DB-FOUNDATION-PLAN.md Phase 1.3 gate (preview launcher API
  routing).
- **P1 — Dimension roadmap execution.** Current source of truth:
  `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`.
- **P2 — Companion rating snapshot.** Already pulled for the current cycle:
  `ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md` to understand
  the current scores before selecting a phase.
- **P3 — Validation evidence.** Already pulled for the current cycle:
  `ai_docs/validation-2026-05-17/2026-05-17-validation-perf-tests-docs.md`
  when working on performance, tests, docs/process, or CI claims.

Completed roadmap phases in this focus:

- **§7 Implementation quality, Quality-1 through Quality-4** — accepted with
  closeouts and the `useEffect` audit.
- **§8 Docs & process, Docs-1** — `NOW.md` reflects the current focus and
  `CHANGELOG.md` has an Unreleased backfill for shipped work.
- **§4 Search, Search-1** — SQLite FTS5 index foundation is keyed by vault
  fingerprint and warmed during scan.
- **§4 Search, Search-2** — result quality is accepted: stable fields,
  snippet highlights, heading context, line context, and Search UI rendering.
- **§4 Search, Search-3** — Search scope chips now cover vault, current
  folder, current document, and the active compare selection set; Search
  results hand off back to Reader with lineage and matched-heading scroll.

Recommended next lanes from the companion evidence:

- **Search-4 Sidecar coverage** if the next goal is continuing product
  utility.
- **Test-1 API endpoint baseline** or **Test-5 CI gates** if the next goal is
  quality defense.
- **Docs-2 ADR hygiene** if the next goal is finishing the docs/process climb
  before heavier code work.

## Planned Track (2026-06-11) — ZenNotes-inspired evolution

- Phase plan at `ai_docs/_ONGOING/zennotes-evolution/` (README +
  PHASE-0 … PHASE-5, one file per phase; `CHECKLIST.md` is the execution
  source of truth).
- **Phase 0 closed 2026-06-12.** ADR-005 (CM6 Editor workspace) and ADR-006
  (Electron shell) accepted by owner; PRD and acceptance criteria updated;
  closeout in `ai_docs/_ONGOING/zennotes-evolution/CLOSEOUT-HANDOFF.md`.
- Decision shape: no stack migration; separate Editor workspace (CM6,
  Markdown-only) distinct from the read-only Reader; office formats stay
  view-only; ripgrep mode + `dw` CLI; Electron shell wraps the existing
  web + API pair.
- Next: Phase 1 (Reader borrowables) and Phase 2 (write path + incremental
  indexing) are both unblocked and independent of each other.
- Sequencing vs the in-flight upgrade plan: code phases start only after the
  upgrade-plan P0 gates pass, or by explicit owner decision.

## Active Track (2026-06-13) — ZenNotes visual parity (zennotes-polish)

- **In progress, 7 / 8 complete.** Source of truth:
  `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md` (one big plan, 1 topic = 1
  phase). Closes the "polish" gap vs ZenNotes: structured multi-theme system
  (GitHub family first, owner's preference), real syntax highlighting, a
  Settings → Appearance home, a large-resolution scaling fix, and denser
  reader/tree chrome — without touching read-only product semantics.
- **Phase 0 (product decision on paper) closed 2026-06-13.** Owner ratified the
  5 defaults (highlight.js; GitHub + keep Warm; plus the `data-theme`/`data-variant`
  model, user-level persistence, and ~`76ch` measure — already realized in the
  working tree). PRD must-haves + an acceptance-criteria section added; ADR-007
  (theme Family × Mode × Variant) and ADR-008 (highlight.js) written as Proposed.
- **Phase 1 (large-resolution layout & reading-measure fix) closed and verified
  in-browser 2026-06-13** at 1280/2560/3840px: no horizontal overflow, reading
  measure capped at 76ch (`--reading-measure-auto`) and centred, `standard|full`
  width modes with a 4k `--reading-full-max` bound, and user-level `theme-mode.v1`
  (light/dark/auto) persistence surviving reload. Screenshots in
  `playwright/phase-1-layout/`.
- **Phase 2 (theme token architecture) closed and verified in-browser
  2026-06-13.** `features/theme/themes.ts` catalog; `ThemeProvider` holds
  `{family, variant}` + writes `data-theme`/`data-variant` and keeps `.dark` in
  sync; user-level `theme-appearance.v1`; orphaned `dark` boolean dropped from
  `StoredWorkspaceState`; GitHub Light/Dark/Dark-Dimmed (Primer→HSL) + Warm
  Light/Dark tables in `index.css`. All 5 variants verified, zero console
  errors, lint+build green (`playwright/phase-2-theme/`). Inset tier + syntax
  vars deferred to Phase 3.
- **Phase 3 (code & diagram syntax highlighting) closed and verified in-browser
  2026-06-13.** `highlight.js` (common bundle) wired into the fence renderer
  (`lib/markdown/index.ts`, Copy intact); `.hljs-*` rules in `index.css` (ported
  from GitHub's hljs theme) read new `--syntax-*` + `--canvas-inset` vars so code
  recolors with the theme without re-rendering; the CM6 editor
  (`features/editor/EditorPane.tsx`) tracks the theme via CSS-var theme +
  `HighlightStyle`, with the `dark` flag swapped through a `Compartment` (no view
  recreate); mermaid picks `dark`/`neutral` per mode (`useDiagramRendering.ts`).
  Verified across GitHub Light/Dark/Dark-Dimmed — token colors match Primer,
  editor recolors live with content preserved, zero console errors, lint+smoke
  green (`playwright/phase-3-syntax/`). Known limit: a live mode toggle doesn't
  recolor an already-rendered mermaid SVG until re-render.
- **Phase 4 (Settings → Appearance surface + theme picker) closed and verified
  in-browser 2026-06-13.** `AppearancePanel` (`features/settings/SettingsDialog.tsx`)
  gained a Family grid (swatch cards), Mode, a Variant segmented control (shown
  only when the family has >1 dark variant), and Chrome toggles (tinted sidebar,
  disclosure arrows) backed by a new user-level `theme-chrome.v1`
  (`ThemeProvider.chrome`/`setChrome` → `data-chrome-*` on `<html>`; `index.css`
  owns the effect). The dialog is now controlled via a new
  `features/settings/SettingsProvider` so a compact header theme-picker popover
  (`features/theme/ThemePicker.tsx`), a command-palette "Open settings", and a
  keyboard "t — Cycle theme" all drive it. Verified via CDP: family/mode/variant
  apply live + persist, GitHub Dark Dimmed inset `#1c2128`, sidebar tint + arrow
  hide work, zero console errors, lint+smoke green (`playwright/phase-4-settings/`).
- **Phase 5 (reader chrome — breadcrumb + status-bar metrics) closed and verified
  in-browser 2026-06-14.** `ReaderBreadcrumb` (`components/reader/ReaderPage.tsx`)
  renders the folder path › file above the doc (`ChevronRight` separators, file
  bolded; flat files show just the filename; keeps the `data-reader-display-path`
  hook). New `components/reader/ReaderStatusBar.tsx` shows backlinks · words ·
  chars · est. read-time — words/chars/read-time `useMemo`'d from `document.content`
  (`\S+` count, `length`, `ceil(words/200)` min 1), backlink count reusing
  `useDocumentConnections(…, false)` so it shares the Connections panel's cached
  query (no new fetch). The bar is `sticky bottom-0` (spans the column via `-mx-4`)
  and shows only for fully-loaded non-view-only docs. Verified at 1440px: counts
  exact vs ground truth (target = 2 backlinks/18w/98c; a long doc 1,623w/9,174c/9min),
  metrics update on tab switch, nested breadcrumb renders `guides › intro › file`,
  the bar pins over scrolled content, flex-wrap collapse, zero console errors,
  lint+smoke green (`playwright/phase-5-chrome/`).
- **Phase 6 (sidebar/tree density) closed and verified in-browser 2026-06-14.**
  Per-folder descendant-count badges in `DocumentTree.tsx` + the source headers
  (`AppShellSourceColumn.tsx`) via a new `countTreeDocuments` (`lib/workbench.ts`).
  A **Name / Recent (modified)** tree sort (segmented control, tree mode only);
  Created/ctime dropped for v1 — no reliable cross-platform birthtime. The scan
  payload carried no timestamps, so `DocumentSummary` gained `mtime_ns` (backend
  `models.py`/`vault.py`/`search_index.py`, reusing the fingerprint mtime already
  in scope; `api-types.ts` updated); sort is a recursive `buildTree` comparator
  (folders first + alphabetical, files newest-first under "modified") with a
  user-level pref (`tree-sort.v1`). A shared `components/EmptyState.tsx` gives the
  tree, `ConnectionsPanel`, and the comments panel designed empty states. Verified
  via CDP (ai_docs, 220 docs): badge counts match scan ground truth exactly,
  Recent sort matches API `mtime_ns`-desc order exactly and persists, "No comments
  yet" renders; lint + web smoke + API pytest (399) green
  (`playwright/phase-6-tree/`).
- **Next: Phase 7** — additional theme families (Nord, Catppuccin, Solarized,
  Tokyo Night, One, Gruvbox); the last remaining phase, parked. Note: much of
  Phases 0–1 plus other work lives in a large uncommitted working-tree diff (not
  yet committed).

## Shipped (2026-06-15) — Unified Reader/Editor workspace (ADR-010)

- **Complete, all 6 phases A–F, browser-verified.** Owner reversed ADR-005's
  Reader/Editor separation: the Reader and the standalone CM6 Editor are now
  **one in-place document workspace** with an **Editor / Split / Preview** toggle.
  Default mode = **Editor**, user-selectable in Settings → Editor. Office formats
  stay view-only (no toggle). The right rail keeps its panels. Annotation anchors
  re-validate on save (ADR-005's v1 stance kept).
- **ADR-010** supersedes ADR-005 (ADR-006 Electron untouched). The standalone
  `editor` route/page, the Editor nav tab, and the `editor-enabled` flag were
  removed — editing is default-on for `.md`/`.txt`.
- Reused, not rebuilt: `EditorPane` (CM6), `renderMarkdownWithMetadata` (preview),
  `useEditorSave` (API write loop). No backend changes.
- Record: `ai_docs/_ONGOING/unify-reader-editor/` (README + CLOSEOUT-HANDOFF);
  ledger row Done; screenshots in `apps/web/playwright/unify-reader-editor/`.
- Non-blocking follow-ups: `EDITOR_VIEWPORT` fixed-height calc → true flex-fill;
  smarter annotation re-anchoring (v1 = stale-flag-on-save); the `openEditorTab`
  seed hook awaits a precision-preserved `ReadResult.mtime_ns`.

## Active Constraints

- CPO mode comes before CTO mode; select the target dimension, user value,
  scope, and acceptance signal before implementation.
- Do not mark any dimension phase complete until the acceptance signal is
  verified and `$ai-documentation-policy` has produced the required closeout.
- Preserve the rating and roadmap history. Add new closeouts or focused follow-on
  docs instead of overwriting prior review artifacts.
- Keep roadmap work scoped to the selected phase and its named files/surfaces.
- Keep `.agents/` as the shared AI guidance source.
- Preserve local changes and update docs when behavior changes.

## Next Checkpoint

- [x] Choose the exact roadmap phase to execute from
  `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`.
- [x] Read the selected phase's current score, deliverables, named files, and
  acceptance signal before editing.
- [x] Implement the selected phase as a focused session.
- [x] Run the cheapest meaningful verification for the touched surface.
- [x] Add the required closeout, then update the phase tracker only if the
  acceptance evidence is real.
- [ ] Select the next phase from Search, Tests, Docs-2, or another user-chosen
  dimension.

## Closing Remarks

- Previous Compare and Ask focus is closed:
  `ai_docs/closeouts/2026-05-18-active-focus-closing-remarks.md`.
- The first implementation-quality lane is closed:
  `ai_docs/closeouts/2026-05-18-implementation-quality-effect-audit.md`.
- The living-state reset is closed:
  `ai_docs/closeouts/2026-05-18-docs-1-living-state-reset.md`.
- The search index foundation is closed:
  `ai_docs/closeouts/2026-05-18-search-1-index-foundation.md`.
- The search result quality phase is closed:
  `ai_docs/closeouts/2026-05-18-search-2-result-quality.md`.
- The search scope and handoff phase is closed:
  `ai_docs/closeouts/2026-05-18-search-3-scope-and-handoff.md`.
- The latest FE upgrade-plan closeout is:
  `ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md`.
- The latest BE/DB foundation planning closeout is:
  `ai_docs/closeouts/2026-05-21-be-db-foundation-planning.md`.
- The latest fixed bug note is:
  `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.
- Continue from the roadmap file, not from stale TODO or backlog template text.
