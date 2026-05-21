# Current Context

## Current Focus

- Current AI documentation workflow source of truth is
  `docs/3-dev/ai-documentation-policy.md`.
- Shared agent procedure is
  `.agent/skills/ai-documentation-policy/SKILL.md`.
- Use Hybrid Lightweight Closeout as the default workflow: one compact
  `ai_docs/closeouts/YYYY-MM-DD-short-title.md` note for every meaningful
  AI/dev session.
- Reusable conversation-derived guidance belongs in
  `ai_docs/discussions/`, one topic per Markdown file.
- Route only durable bugs, concerns, handoffs, refactors, performance findings,
  reviews, case studies, tracked workstreams, or ADR-worthy choices into
  specialized docs.
- Keep `docs/context/current.md` short and current. Update it only when current
  focus, architecture, workflow, known issues, verification state, or source of
  truth changes.
- Dimension roadmap phase status lives in
  `ai_docs/2026-05-17-path-to-4-and-5-per-dimension.md`. Every phase
  completion must run `$ai-documentation-policy` before a phase checkbox is
  marked complete.
- Current active work has shifted to executing that dimension roadmap. Start
  from the roadmap, then use
  `ai_docs/2026-05-17-project-rating-and-suggested-topics.md` and
  `ai_docs/validation-2026-05-17/2026-05-17-validation-perf-tests-docs.md`
  as companion evidence before choosing a phase.
- The reader performance track remains complete. Its source of truth is
  `ai_docs/performance/2026-05-16-reader-performance-integrated-strategy.md`;
  keep `/api/read-bundle` deferred until reason-attributed cold-open p95
  exceeds 250 ms.
- Reader file-switch sub-100ms work is tracked separately. Its current source
  of truth is
  `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`.
- Root-file click latency for the finance-suite `ai_docs` fixture is captured in
  `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`; 10 files
  were requested, but 4 root-level files were available. Latest document commit
  p95 is 0.4 ms; document paint still has intermittent headless-frame outliers
  in the most recent measurement, with p95 187 ms. The first-viewport
  Markdown/CSS containment experiment used for that measurement was reverted
  after a scrolling regression report.
- Reader cached intent prefetch now treats an already-cached hover/focus as a
  real prefetch and starts document revalidation before click, so opening the
  cached document should not launch a duplicate click-window `/api/read` `304`
  when the intent revalidation is already fresh or in flight.
- `/api/read` now returns optional backend-rendered Markdown preview HTML
  (`rendered_html`) from a startup-warmed persistent Node worker that imports the same
  frontend Markdown renderer. The raw Markdown contract remains intact, and the
  frontend falls back to local render when the backend preview is unavailable
  or its context key is stale.

## Last Verified

| Date | Check | Result |
|---|---|---|
| 2026-05-21 | Reader root-file click latency: `node tools/reader-file-switch-measure.cjs --root-only --sample 10` against `/home/ejanton/personal/projects/finance-suite/ai_docs` | Experimental first-viewport Markdown run later reverted for scrolling; 4 root files measured, click-to-ack p95 1.9 ms, URL p95 0.8 ms, document commit p95 0.4 ms, document paint p95 187 ms, markdown render/cache p95 2.8 ms, highlight paint p95 1.7 ms, read/annotations/bookmarks `Server-Timing` p95 2.2/3/2.4 ms. |
| 2026-05-21 | Backend Markdown preview: `node --check apps/web/scripts/markdown-render-worker.mjs`; `uv run pytest apps/api/tests`; `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `git diff --check`; live localhost API check against `/home/ejanton/personal/projects/finance-suite/ai_docs` | Passed; `/api/read` returns `rendered_html`, preserves raw Markdown, and reports `read_rendered_html_render`/`read_rendered_html_cache` in `Server-Timing`. Startup-warmed live read for `README.md` was 13.62 ms, then backend-cache read was 3.91 ms. Build still has the existing large chunk warning. |
| 2026-05-21 | Reader file switch: `node tools/reader-file-switch-measure.cjs --sample 14` against `/home/ejanton/personal/projects/finance-suite/ai_docs` | Experimental first-viewport Markdown run later reverted for scrolling; click-to-ack p95 1.9 ms, URL p95 1 ms, document commit p95 0.4 ms, document paint p95 202.7 ms, markdown render/cache p95 3 ms, highlight paint p95 1.5 ms, read/annotations/bookmarks `Server-Timing` p95 1.8/3.1/3 ms. |
| 2026-05-21 | Reader file switch: `node --check tools/reader-file-switch-measure.cjs`; `pnpm --filter @docs-workbench/web lint`; targeted API pytest; `git diff --check`; 14-switch CDP harness against `/home/ejanton/personal/projects/finance-suite/ai_docs` | Passed; click-to-ack p95 2.8 ms, URL p95 1.3 ms, header commit p95 0.5 ms, read/annotations/bookmarks `Server-Timing` p95 3.5/10.6/10.2 ms, AI session requests 0 while drawer closed. Full first paint p95 remains 235.6 ms. |
| 2026-05-18 | Ask UI refactor: `pnpm --dir apps/web run lint`; `pnpm run smoke`; HTTP checks; cached Chromium CDP browser check | Passed; Ask now uses a compact context summary, composer-owned controls, labeled chat turns, and verified expanded Details panel. Playwright MCP still lacks `chrome-for-testing`. |
| 2026-05-18 | Compare Phase 2 reducer consolidation: `pnpm --dir apps/web run lint`; `pnpm run smoke` | Passed; Compare selection writes now route through `CompareProvider` intent actions, and ADR-003 is accepted. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Compare Phase 1 selection guards: `pnpm --dir apps/web run lint`; `pnpm run smoke` | Passed; intentional empty selection no longer auto-refills in code, and limit changes preserve the current base folder when possible. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | `find ai_docs -maxdepth 1 -type d \| sort` | Passed; `discussions` exists alongside the other AI documentation buckets. |
| 2026-05-18 | `rg -c "^### Phase tracker" ai_docs/2026-05-17-path-to-4-and-5-per-dimension.md` | Passed; 10 dimension phase trackers are present. |
| 2026-05-18 | `pnpm --dir apps/web run lint` | Passed after Compare Phase 1 quick fixes (bugs 2, 5, 6). |
| 2026-05-18 | `pnpm run smoke` | Passed; pre-existing Vite large chunk warning unchanged. |
| 2026-05-18 | `python3 /home/ejanton/.codex/skills/.system/skill-creator/scripts/quick_validate.py .agent/skills/ai-documentation-policy` | Passed; shared AI documentation skill is valid. |
| 2026-05-18 | `find ai_docs -maxdepth 1 -type d` | Passed; `closeouts`, `bugs`, and `concerns` exist while existing buckets remain. |
| 2026-05-18 | Targeted `rg -n` policy reference check | Passed; policy references are present in the docs index, agent spec, AI workflow, decisions, and current context. |
| 2026-05-17 | `pnpm --dir apps/web run lint` | Passed |
| 2026-05-17 | `node tools/reader-perf-cdp-measure.cjs --sample 50 --wait-ms 750 --shuffle --seed 20260517 --summary-only` | Passed; 40 cold opens, cold p95 227.7 ms |
| 2026-05-17 | `pnpm run lint` | Passed |
| 2026-05-17 | `pnpm run smoke` | Passed; existing Vite large chunk warning remains |
| 2026-05-17 | `pnpm run smoke:prefetch` | Passed |
| 2026-05-17 | `node tools/reader-perf-cdp-measure.cjs --offset 0 --sample 20 --wait-ms 750 --summary-only` | Passed; `prefetch.byReason.reader-pagination` present |
| 2026-05-16 | `pnpm --dir apps/web run lint` | Passed |
| 2026-05-16 | `pnpm --dir apps/web run build` | Passed; existing Vite large chunk warning remains |

## Handoff Notes

- Start with `AGENTS.md`.
- Read `.agent/specs/SPEC.md` for the docs map.
- Current performance source of truth is
  `ai_docs/performance/2026-05-16-reader-performance-integrated-strategy.md`.
- Current reader file-switch measurement source of truth is
  `ai_docs/performance/2026-05-21-reader-file-switch-measurement.md`.
- Current root-file click latency source of truth is
  `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`.
- Current AI documentation policy is
  `docs/3-dev/ai-documentation-policy.md`.
- Shared AI documentation skill is
  `.agent/skills/ai-documentation-policy/SKILL.md`.
- Default AI/dev session closeouts go in `ai_docs/closeouts/`.
- Durable discussion guidance goes in `ai_docs/discussions/`.
- Latest active-focus closeout is
  `ai_docs/closeouts/2026-05-18-active-focus-closing-remarks.md`.
- Current dimension-roadmap focus reset closeout is
  `ai_docs/closeouts/2026-05-18-dimension-roadmap-focus-reset.md`.
- Latest handoff is
  `ai_docs/performance/2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md`.
- Closeout note is
  `ai_docs/performance/2026-05-17-reader-performance-track-closeout.md`.
- Compact summary folder is
  `ai_docs/performance/reader-performance-track/`.
- `tools/reader-perf-cdp-measure.cjs` requires a running Chromium CDP endpoint,
  defaulting to `http://127.0.0.1:9333`.
- Next useful work is product cleanup or a new performance track; this
  nine-phase reader performance track is complete.
- Git is initialized on `main`, but there is no first commit yet. Review the
  untracked baseline before staging the whole project.
