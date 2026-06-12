# Codex Handover — Upgrade Plan Workstream (2026-05-21 checkpoint)

Date: 2026-05-21 (Asia/Manila), post-Phase-6.3 and post-router-context-seam.
Audience: Codex CLI / GPT-5.4 picking up this workstream.
Supersedes: `HANDOFF-CODEX-2026-05-20.md` in this folder for the current pickup state.
Scope: `ai_docs/_ONGOING/upgrade-plan/` only. Do not act on any other workstream from this file.

## Executed Update (2026-05-21)

Option 1's first ReaderRoute loader slice has now landed. Closeout:
`ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`.
`ReaderRoute` declares a loader, passes only the resolved document path through `loaderDeps`,
resolves `vaultId` through router context, and seeds Query only from cached
`getMarks()` / `getMemory()` sidecar peeks. The loader does not fetch sidecars
or acquire reader-cache referrers. Search, Compare, and Ask remain guarded
against loaders. Prefer `HANDOFF.md` plus the latest closeout before using this
file for any future FE slice.

Regression follow-up: the same session fixed reader interaction churn by
narrowing loader deps from full compact search to `{ path }`, and fixed internal
markdown links to activate Reader through route-aware navigation. Bug note:
`ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`.

This file is a prompt you can read end-to-end and start working. Keep `HANDOFF.md` as the longer human-readable reference; this file is the operational handover for Codex.

## Role

You are continuing the FE/BE/DB upgrade workstream defined under `ai_docs/_ONGOING/upgrade-plan/`. The main advisor (Claude Code) delegates one slice per Codex spawn; you implement, run the acceptance gate, write the closeout, and update `HANDOFF.md`. Honor the repo's CPO-first / CTO-second rule (`.agent/rules/cpo-cto/RULE.md`), the AI documentation policy (`.agent/skills/ai-documentation-policy/SKILL.md`), and the repo hygiene rule (`.agent/rules/repo-hygiene/RULE.md`): the working tree may contain unrelated user changes; do not revert what you did not write.

## Pre-pickup check (do this FIRST)

Phase 6 closed on its acceptance gate, and the Phase 6.3 follow-on seam slice landed in this checkpoint. Verify both before queuing any new slice:

```bash
ls apps/web/src/lib/queryClient.ts \
   apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts \
   apps/web/src/features/persistence/workspaceStorage.ts \
   apps/web/src/routes/router.tsx \
   tools/router-context-seam-policy-check.cjs \
   tools/reader-prefetch-hit-rate-policy-check.cjs \
   tools/reader-prefetch-hit-rate-cdp-check.cjs \
   ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md \
   ai_docs/performance/2026-05-21-fe-router-context-seam.md 2>/dev/null

grep -q "createRootRouteWithContext<RouterContext>" apps/web/src/routes/router.tsx && echo "router-context: OK"
grep -q "export function getReaderResourceCache" apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts && echo "cache-singleton: OK"
grep -q "export function getActiveVaultId" apps/web/src/features/persistence/workspaceStorage.ts && echo "vault-selector: OK"

pnpm run smoke:prefetch        # expects 4 passing static guards
pnpm --filter @docs-workbench/web lint
pnpm --filter @docs-workbench/web build
git diff --check
```

If any of the seam files are missing, the seam guard is missing, or `smoke:prefetch` does not list four guards → the seam slice did not land. Stop and report to the user.

If everything is there → proceed to the slice picker in §"Next slice candidates" below.

## Read first (in order)

1. `AGENTS.md` (repo entry point).
2. `ai_docs/_ONGOING/upgrade-plan/README.md` (synthesis index).
3. `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md` (active plan).
4. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` (long-form status; source of truth for "what shipped when").
5. `ai_docs/performance/2026-05-21-fe-router-context-seam.md` (latest closeout — read this BEFORE any router-loader work).
6. `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md` (Phase 6.3 closeout; §"Minimal seam change" was corrected on 2026-05-21 — note the correction).
7. The file(s) you are about to modify, based on the slice you pick.

Do not start coding before step 7.

## Current state — one paragraph

Phase 0 bundle + synthetic runtime baseline is committed. Phase 1 viewers are lazy-loaded out of the initial chunk. Phase 2 slices 1–4 are on TanStack Query. Phase 3 AppShell decomposition is complete (`AppShell.tsx` is 29 lines). Phase 4.1 router foundation + Phase 4.2 route-local compact URL ownership are complete. Phase 5 reader cache Query wrap is complete (`ReaderResourceCacheProvider` injects the app `QueryClient`; document body reads flow through `qk.reader.document(vaultId, path)`; the reader cache remains the scheduler/referrer/ETag owner). Phase 6.1 (route preload policy + view-only no-body-fetch guard), Phase 6.2 (sidecar-deferred guards), and Phase 6.3 (hover-prefetch hit-rate proof + route-loader readiness analysis) are complete. **Phase 6 acceptance gate met live on the synthetic vault (overall hover-prefetch hit rate 1.0 ≥ 0.5).** The Phase 6.3 follow-on **router-context seam slice** landed 2026-05-21: singleton `QueryClient` extracted to `apps/web/src/lib/queryClient.ts` and threaded into `createRouter({ context: { queryClient, getActiveVaultId } })`; reader resource cache promoted to a module-level singleton via `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts` (its existing `getDocument`/`getMarks`/`getMemory` peeks already serve non-React callers — no new public surface); `getActiveVaultId()` added next to existing persistence helpers and threaded as a function so loaders read fresh state. `tools/router-context-seam-policy-check.cjs` fails the smoke if any route declares `loader:`/`beforeLoad:` before the migration slice — relax this guard surgically only when actually starting the migration. Initial JS gzip is **229,544 B** (289,476 B below the Phase 0 baseline). `BE-PLAN.md` and `DB-PLAN.md` are untouched. Phase 8 optimistic UI is blocked on BE + DB document versioning.

## Active plan amendments (do not violate)

Recorded in `FE-PLAN.md` §3 Phase 3:

- **Amendment A — `features/` line cap at 900 lines.** `tools/check-web-file-lines.cjs` caps `apps/web/src/components/` at 500 and `apps/web/src/features/` at 900. `readerResourceCacheStore.ts` is at 895 lines — adding to it will tip the cap. The 2026-05-21 seam slice moved the singleton accessor + test escape hatch into a separate `readerResourceCacheSingleton.ts` for exactly this reason. If you need to extend the store, consider whether a new sibling module is more appropriate.
- **Amendment B — Lazy-switch was replaced by `<Outlet />` in Phase 4.1.** Keep the lazy workspace chunks (`apps/web/src/components/{Reader,Compare,Search,Ask}Workspace.lazy.tsx`); the router now mounts them via `<Outlet />`.

## Constraints — do not violate

- **Phase 6 is closed** on its acceptance gate. Do not re-open it without a documented reason. Do not present synthetic runtime metrics as real-user benchmarks.
- **Do not** push AI streaming into TanStack Query. `AIChatProvider` reducer/SSE stays as-is per FE-PLAN §1.2. Only data fetches migrate; token streams do not.
- **Do not** delete or replace the reader resource cache implementation. Loaders consume it through `getReaderResourceCache(queryClient)`; the store's referrer-acquiring API stays reserved for React consumers mounted under `ReaderResourceCacheProvider`.
- **Do not** add `loader:` or `beforeLoad:` to any route in `apps/web/src/routes/` while `tools/router-context-seam-policy-check.cjs` still forbids them — unless your slice IS the loader migration, in which case relax the guard's `forbidden` list surgically (one route at a time) and document the relaxation in your closeout.
- **Do not** enable optimistic UI for annotations / bookmarks / memory / rename / move. Blocked by BE+DB version guard.
- **Do not** rename existing exports or change the public surface of `useSearch`, `useCompare`, `useVault`, `useReader`, `useWorkspace`, `AIChatProvider`, `ReaderResourceCacheProvider`.
- **Do not** delete `apps/web/src/lib/urlState.ts` while compatibility soak continues. It is still load-bearing for initial compact URL reads.
- **Do not** promote `vaultId` into the URL. The decision in the 2026-05-21 seam closeout is to read it from the persisted workspace key via `getActiveVaultId()`. Promoting it would re-open the URL parity gate from Phase 4.
- **Do not** skip the closeout. Every slice writes its own closeout under `ai_docs/performance/2026-05-21-<title>.md` per the AI documentation policy. The closeout is the FIRST deliverable, not the last.

## Next slice candidates

Pick one. Each has an acceptance gate that you must run live.

### Option 1 — Router-loader migration (ReaderRoute slice complete)

The first ReaderRoute loader slice landed on 2026-05-21 after this handoff was
written. Use `2026-05-21-fe-reader-route-loader-cached-sidecars.md` as the
current source before starting any follow-on. Original concrete scope:

- Declare `loader:` (or `beforeLoad:`) on `ReaderRoute` and, if appropriate, the other workspace routes.
- Use the loader to call `queryClient.ensureQueryData(...)` for sidecar reads (annotations/bookmarks/memory) via the existing reader-cache peek methods, e.g.:
  ```ts
  queryClient.ensureQueryData({
    queryKey: qk.reader.annotations(vaultId, path),
    queryFn: () => getReaderResourceCache(queryClient).getMarks(vaultId, path),
  })
  ```
- Resolve `vaultId` inside the loader via `context.getActiveVaultId()` — call it as a function each time so you get fresh localStorage state.
- **Relax the seam guard surgically.** Edit `tools/router-context-seam-policy-check.cjs`: remove the route(s) you migrate from the `forbidden` list. Keep other routes guarded. Document the relaxation in your closeout.
- Do not break the sidecar-deferred invariant. The Phase 6.2 guard still requires that `ReaderRoute` not declare `loadMarks`/`loadMemory` calls; if loader code calls `getMarks`, that's allowed because it goes through the reader-cache singleton, not through the React provider.

Hard constraints for this slice:

- Initial gzip must not rise by more than 5 KB without a recorded justification.
- The hover-prefetch hit-rate CDP guard must still pass (loaders should not regress the existing prefetch hit path).
- The view-only no-body-fetch CDP guard must still pass.
- The router URL compatibility CDP guard must still pass.
- The reader-cache Query bridge CDP guard must still pass (one fresh + one 304 under tab churn).

Acceptance gate:

```bash
pnpm --filter @docs-workbench/web lint
pnpm --filter @docs-workbench/web build
pnpm run smoke
pnpm run smoke:prefetch                                       # static guards (seam guard included)
node tools/router-context-seam-policy-check.cjs               # after your surgical relaxation
node --check tools/reader-prefetch-viewonly-cdp-check.cjs
node --check tools/reader-sidecar-deferred-cdp-check.cjs
node --check tools/reader-prefetch-hit-rate-cdp-check.cjs
# Live, with web/api/Chrome up (see verification commands below):
node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333
git diff --check
```

Closeout precedent: `ai_docs/performance/2026-05-21-fe-router-context-seam.md`.

### Option 2 — Real-vault runtime rerun

No code changes. Run `tools/runtime-metrics-cdp-measure.cjs` against a real representative vault (the user must provide the path) and append the second dataset to `ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md` (or write a sibling closeout — match the precedent of the original Phase 0 runtime closeout).

Hard constraint: you do not have a real-vault path. **Ask the user before starting.** Do not invent one.

### Option 3 — Begin FE Phase 7 (operational routes)

`/indexing`, `/documents/$id`, Studio surfaces in `/ask`. **Blocked on BE Phase A.** Do not start without confirming BE Phase A has begun.

## Operating model

- **One Codex spawn per slice.** Each spawn is fresh; no shared context with prior spawns. The main advisor briefs each one with the slice, the destination files, the constraints, and the acceptance gate.
- **Main advisor reviews each result.** If acceptance gate fails, the advisor diagnoses and either continues the same Codex agent via SendMessage or re-spawns with a corrected brief.
- **Closeout shape:** match the most recent slice's closeout. Required sections vary by slice type; for the router-loader migration, mirror `2026-05-21-fe-router-context-seam.md` (Scope, Implementation, Phase 6.3 closeout correction if applicable, Bundle Numbers, Verification Commands Run, Changed Files, Source Of Truth, Remaining Risk).
- **HANDOFF.md update:** add the new closeout link to the Phase 6 row of the status table; add a decisions row; add a verification-commands block if your slice introduces new gates.

## Verification commands (re-runnable for any slice)

```bash
# Build + bundle inspection
pnpm --filter @docs-workbench/web build
pnpm --filter @docs-workbench/web lint   # line cap (500 components/, 900 features/) + tsc --noEmit
pnpm run smoke                            # turbo: build for every package
pnpm run smoke:prefetch                   # 4 static Phase 6 + seam guards

# Per-asset raw / gzip / brotli (precise)
node -e "const fs=require('fs'),z=require('zlib');const f=fs.readdirSync('apps/web/dist/assets').find(n=>n.startsWith('index-')&&n.endsWith('.js'));const b=fs.readFileSync('apps/web/dist/assets/'+f);console.log(f,'raw='+b.length,'gz='+z.gzipSync(b,{level:9}).length,'br='+z.brotliCompressSync(b,{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}}).length);"

# Bundle visualizer
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.html --template treemap
cd apps/web && npx vite-bundle-visualizer -o /tmp/bundle.json --template raw-data

# Runtime fixture + metrics harness
python tools/create-runtime-metrics-fixture.py /tmp/docs-workbench-runtime-vault
node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Live CDP gates — require:
#   pnpm run dev                                                    # web at 127.0.0.1:5173, api at 127.0.0.1:8787
#   chromium --headless=new --remote-debugging-port=9333 --remote-allow-origins=* \
#     --user-data-dir=/tmp/cdp-profile --disable-gpu --no-sandbox about:blank
node tools/reader-prefetch-hit-rate-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-prefetch-viewonly-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-sidecar-deferred-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/reader-cache-query-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333 --fixture /tmp/docs-workbench-runtime-vault
node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333

# Static call-site audit pattern (replace <SYM> per slice)
grep -rEn '\b<SYM>\b' apps/web/src
```

The Playwright Chromium that ships with the repo lives at `~/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome` if a system `chromium`/`google-chrome` is unavailable.

## Stop signals — report back instead of proceeding

- Any acceptance-gate command fails for a reason not in your edits.
- `tsc --noEmit` surfaces an error in a file you did not modify.
- Bundle initial-chunk gzip rises by more than 5 KB without a recorded reason.
- View-only hover/focus starts fetching `/api/read` bodies.
- Sidecar reads appear in `ReaderRoute.tsx` or `useReaderLifecycle.ts` (Phase 6.2 invariant).
- A route-loader implementation requires duplicating reader-cache ownership rather than going through `getReaderResourceCache(queryClient)`.
- A public provider API (`useSearch`, `useCompare`, `useVault`, `useReader`, `useWorkspace`, `AIChatProvider`, `ReaderResourceCacheProvider`) would need to change.
- You discover an undocumented assumption in the plan that would require a plan amendment.

## What is NOT done

- `BE-PLAN.md` and `DB-PLAN.md` are untouched planning artifacts.
- Cross-plan dependencies (DB Phase 1 SQLite FTS5 `MATCH`, BE Phase A extraction lane, BE/DB document versioning) are not in flight.
- ReaderRoute loader migration first slice is complete, but provider consumers do not read loader-seeded Query sidecar data yet. Search/Compare/Ask still do not declare loaders.
- Real-vault runtime rerun. Synthetic Phase 0/1 numbers are captured; a real representative vault has not been measured.
- No ADR has been written. The plans remain "Accepted / In Progress on FE only."
- `urlState.ts` is still load-bearing during compatibility soak. Do not delete it in any of the Option 1/2/3 slices.

## Files referenced

- Plan: `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`.
- Long-form status: `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`.
- Latest closeout: `ai_docs/performance/2026-05-21-fe-router-context-seam.md`.
- Phase 6.3 closeout (with the 2026-05-21 §"Minimal seam change" correction): `ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`.
- Previous Phase 6 closeouts: `ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`; `ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`.
- Phase 5 closeout: `ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md`.
- Predecessor Codex handoff: `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md` (kept for reference).
- Predecessor Claude handoff: `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CLAUDE-2026-05-21.md`.
- Static guards: `tools/{reader-prefetch-policy-check,reader-sidecar-deferred-policy-check,reader-prefetch-hit-rate-policy-check,router-context-seam-policy-check,check-web-file-lines}.cjs`.
- Live CDP guards: `tools/{reader-prefetch-viewonly-cdp-check,reader-sidecar-deferred-cdp-check,reader-prefetch-hit-rate-cdp-check,reader-cache-query-cdp-check,router-url-compat-cdp-check}.cjs`.
- Seam modules: `apps/web/src/lib/queryClient.ts`; `apps/web/src/features/reader-cache/readerResourceCacheSingleton.ts`; `apps/web/src/features/persistence/workspaceStorage.ts` (`getActiveVaultId`); `apps/web/src/routes/router.tsx` (`RouterContext`).
