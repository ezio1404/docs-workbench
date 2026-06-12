# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session.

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

## Active Constraints

- CPO mode comes before CTO mode; select the target dimension, user value,
  scope, and acceptance signal before implementation.
- Do not mark any dimension phase complete until the acceptance signal is
  verified and `$ai-documentation-policy` has produced the required closeout.
- Preserve the rating and roadmap history. Add new closeouts or focused follow-on
  docs instead of overwriting prior review artifacts.
- Keep roadmap work scoped to the selected phase and its named files/surfaces.
- Keep `.agent/` as the shared AI guidance source.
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
