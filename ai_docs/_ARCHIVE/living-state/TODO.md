# TODO

Use this file for short-lived active tasks. Move durable product work to
`BACKLOG.md` and durable decisions to `DECISIONS.md` or an ADR.

follow `.agents/rules/coding/RULE.md`

## Priority 1
[x] 2026-05-18 — Start dimension roadmap execution from `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`. Recommended first scope: §7 Implementation quality, Quality-1 through Quality-4 component/provider decomposition. Quality-1 through Quality-4 are accepted; Quality-3 audit: `ai_docs/refactors/2026-05-18-useeffect-audit-and-provider-migration.md`.

[x] 2026-05-18 — Compare tab: fix folder/file selection bugs and consolidate state. Plan: `ai_docs/refactors/2026-05-18-compare-state-consolidation-plan.md`

[x] 2026-05-20 — Resume the upgrade plan workstream. Entry point: `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`. Phase 2 slice 2 (`/api/ai/sessions` list/create via TanStack Query/mutation) is complete with closeout `ai_docs/performance/2026-05-20-fe-phase-2-ai-sessions-slice.md`.

[x] 2026-05-20 — Continue the upgrade plan workstream. Phase 2 slice 3 (`/api/search` via TanStack Query runner) is complete with closeout `ai_docs/performance/2026-05-20-fe-phase-2-search-slice.md`.

[x] 2026-05-20 — Continue the upgrade plan workstream. Phase 2 slice 4 (`/api/scan` via `VaultProvider.runScan()` Query runner) is complete with closeout `ai_docs/performance/2026-05-20-fe-phase-2-scan-slice.md`.

[x] 2026-05-20 — Continue the upgrade plan workstream. Phase 2's original low-risk endpoint list is complete; Phase 3 AppShell decomposition is now in flight (3.1 audit, 3.2 search, 3.3 compare complete; 3.4 dispatched to Codex). Closeouts under `ai_docs/performance/2026-05-20-fe-phase-3-*`.

[x] 2026-05-20 — Resume the upgrade plan via the Codex handover at `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md`. Phase 3.5 (`openDocument` + reader-tab open/close lifecycle) is complete with closeout `ai_docs/performance/2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md`. `AppShell.tsx` is now 2,090 lines.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.6 scan/restore + vault actions (`features/vault/useScanRestore.ts`, `features/vault/useVaultActions.ts`). Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md`. `AppShell.tsx` is now 1,829 lines.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.7 marks navigation + CRUD (`features/marks/useMarkNavigation.ts`, `features/marks/useMarksActions.ts`). Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md`. `AppShell.tsx` is now 1,554 lines.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.8 workspace handoffs + AI binding + lightbox + derivations + persistence + URL sync. Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md`. `AppShell.tsx` is now 1,150 lines.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.9 command-palette items factory (`features/command-palette/useCommandItems.ts`). Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-9-command-items-extract.md`. `AppShell.tsx` is now 1,084 lines.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.10 lazy-wrap the four workspaces (`components/{Reader,Compare,Search,Ask}Workspace.lazy.tsx`). Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md`. `AppShell.tsx` is now 1,081 lines; four workspace chunks are emitted.

[x] 2026-05-20 — Continue Phase 3 AppShell decomposition with 3.11 header / source column / right aside extract + final compaction. Closeout: `ai_docs/performance/2026-05-20-fe-phase-3-11-final-appshell-compaction.md`. `AppShell.tsx` is now 29 lines; Phase 3 is complete.

[x] 2026-05-20 — Capture deferred Phase 0/1 runtime metrics before starting Phase 4 router work. Synthetic mixed-format fixture and CDP harness landed; closeout: `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md`.

[x] 2026-05-20 — Start FE Phase 4 TanStack Router introduction. Phase 4.1 router foundation is complete: code-based workspace routes, `<Outlet />`, root compact-URL redirects, and 8-case CDP route compatibility. Closeout: `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`.

[x] 2026-05-20 — Continue FE Phase 4 with route-level URL ownership. Route-owned compact URL hooks are mounted for Reader/Search/Compare/Ask, the obsolete `useUrlSync.ts` writer is removed, and the 8-case CDP route compatibility check remains green. Closeout: `ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md`.

[x] 2026-05-20 — Continue FE Phase 5 with reader resource cache Query wrap. The reader cache public API, scheduler, referrer holds, aborts, and ETag behavior are preserved while document body reads flow through `qk.reader.document(vaultId, path)`. Closeout: `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md`.

[x] 2026-05-20 — Choose the next FE upgrade slice: Phase 6 prefetch/deferred data, or the real-vault runtime rerun if making product-level performance claims. Phase 6.1 route preload policy is complete with closeout `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`.

[x] 2026-05-21 — Continue FE Phase 6 with deferred reader route data and hit-rate telemetry. Phase 6.2 sidecar-deferred guards are complete with closeout `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`.

[x] 2026-05-21 — Continue FE Phase 6.3 with hover-prefetch hit-rate proof and route-loader readiness notes. Complete with closeout `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`; the follow-on router-context seam is complete with closeout `ai_docs/performance/2026-05-21-fe-router-context-seam.md`.

[x] 2026-05-21 — Proceed from `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-21.md` with the ReaderRoute loader migration. `ReaderRoute` now declares a loader that seeds cached annotations/bookmarks/memory peeks into Query without fetching sidecars; Search/Compare/Ask remain guarded. Same-day fix narrowed loader deps to path-only and made internal markdown links route-aware. Closeout: `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`; bug note: `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.

[x] 2026-05-21 — Continue the FE Phase 6 follow-on with sidecar Query consumer migration. `MarksProvider` and `AIChatProvider` now read loader-seeded sidecar Query keys when present while keeping provider-owned sidecar fetch/revalidation; reader-cache invalidation clears mirrored sidecar Query keys. Closeout: `ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md`.

[x] 2026-05-21 — (done 2026-06-19) Start BE/DB foundation Phase 0 from `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`. Recommended first implementation slice: P0.1 API package manifest or P0.2 Search-4 durable SQLite FTS5. Additional product features stay separate.

[x] 2026-06-13 — (done 2026-06-14) Start the ZenNotes visual-parity track. Plan: `ai_docs/_DONE/zennotes-polish/MASTER-PLAN.md` (0 / 8). Phase 0 blocks all coding: ratify (or amend) the 5 recommended defaults with the owner, then write the PRD must-haves (`docs/1-product/prd.md`), acceptance criteria (`docs/1-product/acceptance-criteria.md`), and 2 ADRs (theme architecture via `data-theme`/`data-variant`; highlight.js in markdown-it + CM6). Phase 1 (large-resolution layout fix) is independent and can ship first.
## Priority 2
[ ] 2026-05-20 — Rerun `tools/runtime-metrics-cdp-measure.cjs` against a real representative vault before making product-level performance claims. Synthetic numbers are sufficient for the local Phase 4 start gate only.

[x] 2026-05-18 — Before editing, pull the companion rating and evidence files: `ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md`, `ai_docs/validation/2026-05-17-validation-perf-tests-docs.md`, and `ai_docs/closeouts/2026-05-18-path-to-4-and-5-phase-tracker.md`.

[x] Refactor Ask UI flow — spec: `docs/1-product/refactor-ask-ui-flow.md` (target 2026-05-18)
## Priority 3
[x] 2026-05-18 — After a selected phase is accepted, run `$ai-documentation-policy`, add the closeout, and update the roadmap phase tracker only with verification evidence.
