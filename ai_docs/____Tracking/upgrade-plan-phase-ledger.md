# Upgrade Plan Phase Ledger

Last updated: 2026-06-19 (BE/DB foundation Phase 0 + Phase 1 COMPLETE — P0.3 ADR-011 Accepted; 1.1 document identity, 1.2 indexing status, 1.3 health/readiness + preview /api routing; 461 API tests green + live preview smoke; FE Phase 7 unblocked. 2026-05-22: G-27 + H-34 + F-24 shipped; A-1..A-5 still deferred)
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
| FE | 9 | 6 | 2 | 1 | Phase 7 foundation slice shipped 2026-06-19 (`/indexing` + `/documents/$id` standalone routes over Phase 1 read models); full SSE/citation dashboards still gated on BE A-5/B |
| BE | 9 | 1 | 1 | 7 | All lightweight H items shipped (F-25, H-31, H-32, H-33, H-35); next needs user direction (H-30 compare, H-34 bundle, or B-6 retrieval) |
| DB | 4 | 2 | 0 | 2 | Phase 3 gated (need documented bottleneck); Phase 4 gated |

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
| Phase 7 - Operational routes | **Foundation slice done 2026-06-19**; full dashboards still blocked | In progress | `../_ONGOING/upgrade-plan/FE-PLAN.md` | `/indexing` + `/documents/$id` shipped as standalone routes over BE/DB Phase 1 read models (RootLayout pathname-branch keeps them off the workspace stack; code-split; browser-verified). SSE job dashboard / citation+chunks debug still gated on BE A-5 / B. Closeout: `../closeouts/2026-06-19-fe-p7-operational-routes.md`. |
| Phase 8 - Optimistic UI | Not started | Blocked | `../_ONGOING/upgrade-plan/FE-PLAN.md`; `../_ONGOING/upgrade-plan/BE-PLAN.md`; `../_ONGOING/upgrade-plan/DB-PLAN.md` | Start only after BE + DB document version guards are enforced. |

## BE Track

Count rule: BE has 9 phases total: Phase 0 plus Phase A through Phase H.

| Phase | Status | Count treatment | Exit / start condition |
|---|---|---|---|
| Phase 0 - Preconditions | **Complete** — P0.1, P0.2, P0.3 all done | Complete | P0.1 closeout: `../closeouts/2026-05-22-be-p0-1-api-package-manifest.md`. P0.2 closeout: `../closeouts/2026-05-22-db-phase-1-search-4-fts5.md`. P0.3 = `docs/2-architecture/adr/011-backend-foundation-boundary.md` **Accepted** 2026-06-19; BE/DB plans linked. |
| Phase 1 - Operational read models | **Complete 2026-06-19** — 1.1, 1.2, 1.3 all done | Complete | 1.1 document identity (`GET /api/documents` + `/api/documents/{id}`, `DocumentDetail`). 1.2 indexing status (`GET /api/indexing`, read-only `IndexingStatus`). 1.3 health/readiness + preview `/api` routing (Vite `preview.proxy` + co-started/health-gated API in `docs-workbench-preview`; `tools/preview-api-smoke.py` / `just preview-smoke` passed live against `:4173`). 461 API tests green. Closeouts: `../closeouts/2026-06-19-be-p1-1-document-identity.md`, `-be-p1-2-indexing-status.md`, `-be-p1-3-health-and-preview-routing.md`. **Unblocks FE Phase 7** (`/indexing`, `/documents/$id`). |
| Phase A - Extraction lane | A-1/A-2/A-3 parsers deferred (user: skip heavy deps 2026-05-22); A-4/A-5 deferred until parsers are needed | Blocked / Deferred | ADR-004 accepted; parsers explicitly deferred. Resume when a heavy parser is requested. |
| Phase B - Retrieval lane | Not started | Blocked | Starts after Phase A has extraction artifacts and Search-4 backing. |
| Phase C - Studio lane | Not started | Blocked | Starts after citation-first retrieval is available. |
| Phase D - Annotation, memory, resumability | Not started | Blocked | Starts after retrieval/versioning contracts are clear enough for cross-document state. |
| Phase E - File I/O lane | Not started | Blocked | Starts after version-guard and annotation-pointer rewrite rules are ready. |
| Phase F - Streaming and observability | Not started | Blocked | Can be sliced after job/extraction and watch-event surfaces exist. |
| Phase G - Security and boundary hardening | G-27 complete (Depends enforcement + 62 token rejection tests); G-28 deferred (needs A-1); G-29 complete | Partial — in progress | Closeout: `../closeouts/2026-05-22-be-g27-h34-f24-non-docling-bundle.md`. |
| Phase H - Workbench-native features | H-31/H-32/H-33/H-34/H-35/F-24/F-25 complete; H-30 deferred | Partial — in progress | H-30: needs version-aware compare config design decision. |

## DB Track

Count rule: DB has 4 phases. DB Phase 1 is the same practical work item as BE
Phase 0 P0.2.

| Phase | Status | Count treatment | Exit / start condition |
|---|---|---|---|
| Phase 1 - Search-4 durable SQLite FTS5 | Complete | Complete | closeout: `../closeouts/2026-05-22-db-phase-1-search-4-fts5.md`. `/api/search` uses `MATCH` + `bm25()` from `.airead/index/search.sqlite3`; incremental update implemented; 108 tests pass. |
| Phase 2 - Document versioning everywhere | Complete | Complete | closeout: `../closeouts/2026-05-22-db-phase-2-document-versioning.md`. `version_token` on read/annotation/bookmark responses; 409 on mismatch; 122 tests pass. |
| Phase 3 - Optional Postgres + pgvector mirror | Not started | Blocked | Starts only after SQLite is proven insufficient and Phase 1 is complete. |
| Phase 4 - Optional Celery + Redis worker tier | Not started | Blocked | Starts only after Phase 3 lands. |

## Update Checklist

1. Update the detailed handoff or closeout first.
2. Update this ledger's count and phase row.
3. Update `implementation-ledger.md` only if the workstream status changed.
4. Update `docs/context/current.md` when the current focus, source of truth, or
   verification state changes.
