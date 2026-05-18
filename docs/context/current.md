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

## Last Verified

| Date | Check | Result |
|---|---|---|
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
