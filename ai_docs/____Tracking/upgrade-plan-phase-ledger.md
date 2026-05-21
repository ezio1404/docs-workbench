# Upgrade Plan Phase Ledger

Last updated: 2026-05-21
Status: Active companion ledger

This is the readable phase-count view for the FE / BE / DB upgrade plan. The
long-form source of truth remains `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
plus `FE-PLAN.md`, `BE-PLAN.md`, and `DB-PLAN.md`.

Update this file whenever a top-level FE, BE, or DB phase is completed,
started, blocked, unblocked, or moved out of soak. Do not update it for every
small session unless the phase count or status changes.

## Snapshot

| Track | Total phases | Complete | In soak / in progress | Not started / blocked | Next phase to move |
|---|---:|---:|---:|---:|---|
| FE | 9 | 6 | 1 | 2 | Phase 7 after BE/DB dependencies start |
| BE | 9 | 0 | 0 | 9 | Foundation Phase 0 via `BE-DB-FOUNDATION-PLAN.md` |
| DB | 4 | 0 | 0 | 4 | Foundation Phase 0 / Search-4 via `BE-DB-FOUNDATION-PLAN.md` |

## FE Track

Count rule: FE has 9 top-level phases, Phase 0 through Phase 8. Phase 4 is
tracked separately as soak until compatibility soak is explicitly closed.

| Phase | Status | Count treatment | Evidence | Next update trigger |
|---|---|---|---|---|
| Phase 0 - Measurement and bundle audit | Complete for local gate | Complete | `../performance/2026-05-20-fe-baseline-bundle.md`; `../performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md` | Real-vault runtime rerun changes only the evidence, not the phase count. |
| Phase 1 - Lazy-load heavy viewers | Complete | Complete | `../performance/2026-05-20-fe-phase-1-viewer-lazy.md` | Reopen only if viewer chunks regress into the initial bundle. |
| Phase 2 - TanStack Query introduction | Complete | Complete | Phase 2 closeouts for agents, AI sessions, search, and scan under `../performance/` | Reopen only for a new endpoint ownership slice. |
| Phase 3 - AppShell decomposition | Complete | Complete | `../performance/2026-05-20-fe-phase-3-11-final-appshell-compaction.md`; `AppShell.tsx` is 29 lines | Reopen only for a new decomposition regression. |
| Phase 4 - TanStack Router | 4.1 and 4.2 landed; compatibility soak remains | Soak / in progress | `../performance/2026-05-20-fe-phase-4-1-router-foundation.md`; `../performance/2026-05-20-fe-phase-4-2-route-url-ownership.md` | Mark complete only after compatibility soak is explicitly retired. |
| Phase 5 - Reader resource cache Query wrap | Complete | Complete | `../performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md` | Reopen only if cache ownership changes. |
| Phase 6 - Prefetch / deferred data | Complete, including follow-on router-context seam, first ReaderRoute loader slice, and sidecar Query consumer migration | Complete | `../performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`; `../performance/2026-05-21-fe-router-context-seam.md`; `../performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`; `../performance/2026-05-21-fe-sidecar-query-consumer-migration.md` | Reopen only for a documented Phase 6 regression or a narrow loader follow-up with a clear payoff. |
| Phase 7 - Operational routes | Not started | Blocked | `../_ONGOING/upgrade-plan/FE-PLAN.md` | Start only after BE Phase A-5, BE Phase B-6, and BE Phase H-30 are in motion or available. |
| Phase 8 - Optimistic UI | Not started | Blocked | `../_ONGOING/upgrade-plan/FE-PLAN.md`; `../_ONGOING/upgrade-plan/BE-PLAN.md`; `../_ONGOING/upgrade-plan/DB-PLAN.md` | Start only after BE + DB document version guards are enforced. |

## BE Track

Count rule: BE has 9 phases total: Phase 0 plus Phase A through Phase H.

| Phase | Status | Count treatment | Exit / start condition |
|---|---|---|---|
| Phase 0 - Preconditions | Planned by `BE-DB-FOUNDATION-PLAN.md`; implementation not started | Not started | P0.1 `apps/api/pyproject.toml`, P0.2 durable SQLite FTS5 `MATCH` + `bm25()`, and P0.3 ADR all land. Additional product features stay separate until foundation gates pass. |
| Phase A - Extraction lane | Not started | Blocked | Starts after all Phase 0 preconditions pass. |
| Phase B - Retrieval lane | Not started | Blocked | Starts after Phase A has extraction artifacts and Search-4 backing. |
| Phase C - Studio lane | Not started | Blocked | Starts after citation-first retrieval is available. |
| Phase D - Annotation, memory, resumability | Not started | Blocked | Starts after retrieval/versioning contracts are clear enough for cross-document state. |
| Phase E - File I/O lane | Not started | Blocked | Starts after version-guard and annotation-pointer rewrite rules are ready. |
| Phase F - Streaming and observability | Not started | Blocked | Can be sliced after job/extraction and watch-event surfaces exist. |
| Phase G - Security and boundary hardening | Not started | Blocked | Starts when path-touching endpoint expansion needs vault-token enforcement and fuzz coverage. |
| Phase H - Workbench-native features | Not started | Blocked | Starts after document identity/versioning and retrieval foundations exist. |

## DB Track

Count rule: DB has 4 phases. DB Phase 1 is the same practical work item as BE
Phase 0 P0.2.

| Phase | Status | Count treatment | Exit / start condition |
|---|---|---|---|
| Phase 1 - Search-4 durable SQLite FTS5 | Planned by `BE-DB-FOUNDATION-PLAN.md`; implementation not started | Not started | `/api/search` uses `MATCH` + `bm25()` from `.airead/index/search.sqlite3`; incremental update is implemented. |
| Phase 2 - Document versioning everywhere | Not started | Blocked | Starts after Search-4 and citation/version-token contracts are ready. |
| Phase 3 - Optional Postgres + pgvector mirror | Not started | Blocked | Starts only after SQLite is proven insufficient and Phase 1 is complete. |
| Phase 4 - Optional Celery + Redis worker tier | Not started | Blocked | Starts only after Phase 3 lands. |

## Update Checklist

1. Update the detailed handoff or closeout first.
2. Update this ledger's count and phase row.
3. Update `implementation-ledger.md` only if the workstream status changed.
4. Update `docs/context/current.md` when the current focus, source of truth, or
   verification state changes.
