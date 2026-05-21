# Codex Handover — Upgrade Plan Workstream (2026-05-20 checkpoint)

Status note, later 2026-05-20: Phase 5 reader cache Query wrap has landed
after this handoff was written. Use `HANDOFF.md` and
`ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md` for the
current continuation state. References below to `useAppShellUrlSync` are
historical pickup context; no standalone file with that name exists in the
current tree. This file is kept as the 4.1-to-4.2 pickup brief.

Date: 2026-05-20 (Asia/Manila), post-runtime-gate checkpoint.
Audience: Codex CLI / GPT-5.4 picking up this workstream.
Supersedes: `HANDOFF-CODEX.md` in this folder. This dated file was operative for the 4.1-to-4.2 pickup and is now superseded by `HANDOFF.md` plus the latest closeout.
Scope: `ai_docs/_ONGOING/upgrade-plan/` only. Do not act on any other workstream from this file.

This file is a prompt you can read end-to-end and start working. Keep `HANDOFF.md` in this folder as the longer human-readable reference; this file is the operational handover for Codex.

## Role

You are continuing the FE/BE/DB upgrade workstream defined under `ai_docs/_ONGOING/upgrade-plan/`. The main advisor (Claude Code) delegates one sub-slice per Codex spawn; you implement, run the acceptance gate, write the closeout, and update HANDOFF.md. Honor the repo's CPO-first / CTO-second rule (`.agent/rules/cpo-cto/RULE.md`) and the AI documentation policy (`.agent/skills/ai-documentation-policy/SKILL.md`). Repo hygiene rule applies (`.agent/rules/repo-hygiene/RULE.md`): the working tree may contain user changes; do not revert what you did not write.

## Pre-pickup check (do this FIRST)

Phase 4 sub-slice **4.1 landed in this checkpoint**. Its scope was the TanStack Router foundation: pinned router packages, code-based `/reader`, `/search`, `/compare`, and `/ask` routes, legacy compact URL root redirects, `<Outlet />` in the workspace body, and an 8-case CDP URL compatibility check. Before queuing any Phase 4.2 work, verify 4.1 actually landed:

```bash
ls apps/web/src/app/AppProviders.tsx \
   apps/web/src/routes/router.tsx \
   apps/web/src/routes/searchValidators.ts \
   apps/web/src/routes/workspaceRouteContext.tsx \
   apps/web/src/routes/ReaderRoute.tsx \
   apps/web/src/routes/SearchRoute.tsx \
   apps/web/src/routes/CompareRoute.tsx \
   apps/web/src/routes/AskRoute.tsx \
   apps/web/src/components/AppShellWorkspaceMain.tsx \
   apps/web/src/features/workspace/useWorkspaceRouting.ts \
   apps/web/src/features/workspace/useAppShellController.ts \
   tools/router-url-compat-cdp-check.cjs \
   ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md 2>/dev/null

wc -l apps/web/src/app/AppShell.tsx   # expect 29 after 3.11 and still small after 4.1
pnpm --filter @docs-workbench/web build && pnpm --filter @docs-workbench/web lint
```

If any 4.1 router file is missing or `AppShell.tsx` has grown substantially -> 4.1 is incomplete; do not start Phase 4.2. Report the gap to the user.

If files exist but the closeout doc is missing -> write the closeout yourself (precedent: `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`) before queuing follow-on work. The closeout is part of the acceptance gate, not an appendix.

If everything landed -> continue Phase 4 with route-level search-param ownership. The runtime-metrics gate has now been captured on a synthetic mixed-format fixture, but a real-vault rerun is still recommended before product-level performance claims.

## Read first (in order)

1. `AGENTS.md` (repo entry point).
2. `ai_docs/_ONGOING/upgrade-plan/README.md` (synthesis index).
3. `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md` (active plan; §3 Phase 3 was amended 2026-05-20).
4. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` (long-form status; the source of truth for "what shipped when").
5. `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md` (the sub-slice carve; this file's table-of-truth for what each X.X covers).
6. The most recent implementation closeout — currently `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`.
7. `apps/web/src/app/AppShell.tsx` (file under refactor).

Do not start coding before step 7.

## Current state — one paragraph

Phase 0 (bundle baseline) is complete for the local gate: bundle bytes plus synthetic mixed-format runtime metrics are captured in the Phase 0 closeout and runtime closeout. Phase 1 (lazy-load heavy viewers) is complete, including post-split PDF/DOCX/XLSX runtime smoke. Phase 2 slices 1-4 are complete (`/api/agents`, `/api/ai/sessions` list/create, `/api/search`, `/api/scan` all on TanStack Query). Phase 3 (AppShell decomposition) is complete: **3.1 audit, 3.2 search, 3.3 compare, 3.4 reader-cache/prefetch/scroll, 3.5 reader-open lifecycle, 3.6 scan/restore + vault actions, 3.7 marks navigation + CRUD, 3.8 workspace binding / URL sync / markdown click extraction, 3.9 command-palette items factory, 3.10 lazy workspace wrappers, and 3.11 final AppShell compaction are all complete.** Phase 4 is now in progress: **4.1 router foundation is complete** with code-based `/reader`, `/search`, `/compare`, `/ask` routes, `<Outlet />`, legacy compact URL redirects, and an 8-case CDP URL compatibility check. AppShell.tsx: 2,737 -> 2,524 (after 3.2) -> 2,439 (after 3.3) -> 2,247 (after 3.4) -> 2,090 (after 3.5) -> 1,829 (after 3.6) -> 1,554 (after 3.7) -> 1,150 (after 3.8) -> 1,084 (after 3.9) -> 1,081 (after 3.10) -> 29 (after 3.11 and still after 4.1). Initial JS gz: 519 KB (baseline) -> 199.5 KB (after 3.11) -> 228.7 KB (after 4.1, -55.9% vs baseline). `BE-PLAN.md` and `DB-PLAN.md` are untouched. Next FE slice is Phase 4.2: migrate route-level search-param ownership while keeping compact URL compatibility. Phase 8 (optimistic UI) is blocked on BE+DB document versioning.

## Active plan amendments (do not violate)

Both adopted 2026-05-20 and recorded in `FE-PLAN.md` §3 Phase 3:

- **Amendment A — `features/` line cap at 900 lines.** `tools/check-web-file-lines.cjs` now caps `apps/web/src/components/` at 500 lines AND `apps/web/src/features/` at 900 lines. The 900 ceiling sits just above `features/reader-cache/readerResourceCacheStore.ts` (885 lines), which Phase 5 will rewrite by wrapping rather than splitting in place. Do not cross 900 in `features/` without first splitting. Do not split `readerResourceCacheStore.ts` (Phase 5's job).
- **Amendment B — Lazy-switch instead of `<Outlet />`.** Phase 3 could not use `<Outlet />` literally before the router work. Phase 3 wrapped the four workspaces in `React.lazy()` shells under `apps/web/src/components/{Reader,Compare,Search,Ask}Workspace.lazy.tsx` (parallel to Phase 1 viewer pattern), switched by `activePage` in AppShell. Phase 4.1 has now replaced that switch with `<Outlet />`; keep the lazy workspace chunks intact.

## Constraints — do not violate

- **Phase 4 is in progress.** Phase 4.1 landed; continue with route-level search-param ownership. Do not present synthetic Phase 0/1 runtime numbers as real-user performance benchmarks; rerun on a real representative vault before making product-level perf claims.
- **Do not** push AI streaming into TanStack Query. `AIChatProvider` reducer/SSE stays as-is per FE-PLAN §1.2. Only data fetches migrate; token streams do not.
- **Do not** delete or replace the reader resource cache (`apps/web/src/features/reader-cache/`). Phase 5 wraps it around Query; until then it remains the sole owner of reader document body fetches.
- **Do not** enable optimistic UI for annotations / bookmarks / memory / rename / move. Blocked by BE+DB version guard.
- **Do not** silently change a sub-slice's scope. If the audit-defined scope conflicts with reality, STOP and report to the main advisor.
- **Do not** add `markdown-it-*` plugins or any new heavy library to the initial chunk without recording the bundle delta in a closeout.
- **Do not** modify `apps/web/src/app/AppShell.tsx` broadly outside the active follow-on scope. Phase 3 is complete, AppShell is 29 lines, and Phase 4.1 kept it compact.
- **Do not** rename existing exports or change the public surface of `useSearch`, `useCompare`, `useVault`, `useReader`, `useWorkspace`, `AIChatProvider`, `ReaderResourceCacheProvider`. Hook bindings receive AppShell-local state, not provider-state.
- **Do not** modify `lib/workbench.ts` to add new exports during 3.4–3.7. Catalog row M1 (general helpers) is reserved for a later sub-slice; if a hook needs `uniquePaths` and it is not yet exported from `lib/workbench`, declare a local copy in the hook file.
- **Do not** skip the closeout. Every sub-slice writes its own closeout under `ai_docs/performance/2026-05-20-fe-phase-3-<N>-<title>.md` per the AI documentation policy. The closeout is the FIRST deliverable, not the last.

## Operating model

- **One Codex spawn per X.X.** Each spawn is fresh; no shared context with prior spawns. The main advisor briefs each one with the audit pointer, the exact catalog rows, the destination files, the constraints, and the acceptance gate.
- **Main advisor reviews each result.** If acceptance gate fails, the advisor diagnoses and either continues the same Codex agent via SendMessage or re-spawns with a corrected brief.
- **Closeout shape:** match the most recent slice's closeout. Required sections: Scope, Implementation (hook signatures), Bundle Numbers, AppShell.tsx Line Delta, Static Call-Site Audit, Verification, Changed Files, Effect Ordering, Source Of Truth, Remaining Risk.
- **HANDOFF.md update:** add the new closeout link to the relevant phase row of the status table; increment the count in the "N FE-PLAN milestones/slices have landed" sentence.

## Pattern notes from observed Codex behavior

- The Phase 2 closeouts and Phase 3.2 closeout were skipped by Codex. Phase 3.3 included the closeout after the brief explicitly promoted it. Phase 3.4 brief promotes the closeout as the FIRST listed deliverable. If a future sub-slice still gets a missing closeout, the main advisor will write it as a fallback rather than re-spawning Codex.
- Hook-binding count of 6 is the upper limit. `useCompareInteractions` (3.3) and `useReaderScroll` (3.4) both sit at 6. If a planned hook would need a 7th binding, the carve is wrong — split the hook before proceeding.
- Effect-ordering preservation is achievable by placing each `use<Slice>(...)` call at the original code's line range. Document any unavoidable shift in the closeout's "Effect Ordering" section.
- The `uniquePaths` helper currently lives in `AppShell.tsx`; later catalog M1 moves it to `lib/workbench.ts`. Until then, hooks that need it declare a local copy.

## Next gate

Phase 3 is complete, the Phase 0/1 runtime gate is captured on the synthetic fixture, and Phase 4.1 router foundation is complete. Historical next gate at write time: continue Phase 4 with route-level search-param ownership by migrating the compact URL write path from the AppShell-level URL writer / `urlState.ts` toward route `useSearch()` / `useNavigate()` while keeping `tools/router-url-compat-cdp-check.cjs` passing.

## Sub-slice-execution template (for the slice currently in scope)

When the main advisor hands you a sub-slice:

1. Read the brief in full. The brief contains: scope (catalog rows), destination files, hook signatures, the constraints, the acceptance gate.
2. Read the audit (`ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md`) for the row(s) named in scope.
3. Read the most recent slice's closeout for the precedent shape.
4. Search AppShell.tsx for the named symbols (line numbers in the audit are pre-3.2; they shift down per slice).
5. Extract symbols into the new file(s). Preserve dependency arrays. Preserve effect bodies.
6. Wire up AppShell.tsx: imports, hook call sites, JSX rewrites.
7. Run the acceptance gate (`pnpm --filter @docs-workbench/web build && pnpm --filter @docs-workbench/web lint && pnpm run smoke`).
8. Compute per-asset gzip / brotli via the Node `zlib` snippet in `HANDOFF.md`.
9. Run static call-site greps named in the brief; verify only the new files contain definitions and AppShell contains qualified call-site references.
10. **Write the closeout** at `ai_docs/performance/2026-05-20-fe-phase-3-<N>-<title>.md`.
11. **Update `HANDOFF.md` status table:** edit the relevant phase row to add the new closeout link.
12. Print a final summary under 200 words: what landed, line delta, bundle delta, closeout path, HANDOFF.md update.

## Verification commands (re-runnable for any slice)

```bash
# Build + bundle inspection
pnpm --filter @docs-workbench/web build
pnpm --filter @docs-workbench/web lint   # line cap (500 components/, 900 features/) + tsc --noEmit
pnpm run smoke                            # turbo: build for every package

# Per-asset raw/gzip/brotli
cd apps/web/dist && node -e "const fs=require('fs'),z=require('zlib');for(const f of fs.readdirSync('assets').concat(['index.html'])){const p=f==='index.html'?f:'assets/'+f;if(!fs.existsSync(p))continue;const b=fs.readFileSync(p);console.log(p,'raw='+b.length,'gz='+z.gzipSync(b,{level:9}).length,'br='+z.brotliCompressSync(b,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}}).length);}"

# Bundle visualizer
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.html --template treemap
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.json --template raw-data

# AppShell.tsx line count
wc -l apps/web/src/app/AppShell.tsx

# Runtime metrics harness
python tools/create-runtime-metrics-fixture.py /tmp/docs-workbench-runtime-vault
node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Router URL compatibility
node --check tools/router-url-compat-cdp-check.cjs
node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Static call-site audit pattern (replace <SYM> per slice)
grep -rEn '\b<SYM>\b' apps/web/src
```

## Stop signals — report back instead of proceeding

- Any acceptance-gate command fails for a reason not in your edits.
- `tsc --noEmit` surfaces an error in a file you did not modify.
- Bundle initial-chunk gzip rises by more than 5 KB without a written justification.
- A hook's binding count would exceed 6.
- You hit a circular import or a binding requirement that pulls in symbols from outside the sub-slice's scope.
- You discover an undocumented assumption in the plan that would require a plan amendment.

## What is NOT done

- `BE-PLAN.md` and `DB-PLAN.md` are untouched planning artifacts.
- Cross-plan dependencies (DB Phase 1 SQLite FTS5 `MATCH`, BE Phase A extraction lane, BE/DB document versioning) are not in flight.
- Historical at write time: Phase 4 was not fully complete. Current state is in `HANDOFF.md`; route-level URL ownership has landed, no standalone `useAppShellUrlSync.ts` exists, and `urlState.ts` remains load-bearing for initial compact URL reads.
- No ADR has been written. The plans remain "Accepted / In Progress on FE only."
- Real-vault runtime rerun is still useful before product-level performance claims. It no longer gates Phase 4 implementation.

## Files referenced

- Plan: `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`.
- Audit: `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md`.
- Per-slice closeouts: `ai_docs/performance/2026-05-20-fe-phase-{0|1|2-*|3-1|3-2|3-3|3-4|3-5|3-6|3-7|3-8|3-9|3-10|3-11|4-1}*.md` and `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md`.
- Long-form status: `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`.
- Predecessor codex handoff: `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX.md` (kept for reference).
- Line-cap tool: `tools/check-web-file-lines.cjs`.
