# Claude Handoff - FE Upgrade Plan Phase 4.2

Status note, 2026-05-21: Phase 4.2 and Phase 5 have landed after this handoff
was written. Use `HANDOFF.md` plus the latest closeout for current state.
References below to `useAppShellUrlSync` are historical pickup context; no
standalone file with that name exists in the current tree.

Date: 2026-05-20 (Asia/Manila)
Status: Ready for Claude Code continuation
Audience: Claude Code / local agent taking over the FE upgrade-plan workstream.

This handoff is scoped only to `ai_docs/_ONGOING/upgrade-plan/`. Do not treat it
as instructions for unrelated roadmap work.

## Read First

1. `AGENTS.md`
2. `.agent/rules/cpo-cto/RULE.md`
3. `.agent/rules/repo-hygiene/RULE.md`
4. `.agent/specs/SPEC.md`
5. `ai_docs/_ONGOING/upgrade-plan/README.md`
6. `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
7. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
8. `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`

## Current Phase Status

- Current phase: **FE Phase 4 - TanStack Router introduction**.
- Current subsection: **4.2 next - route-level URL ownership**.
- Latest completed subsection: **4.1 router foundation**.
- Full FE phases complete: **4/9** - Phase 0, Phase 1, Phase 2, Phase 3.
- Phase 3 subsection status: **3.1-3.11 complete, 11/11**.
- Phase 4 was **in progress** when this handoff was written. In current repo
  state, Phase 4.2 superseded the AppShell-level URL writer with route ownership
  hooks; `urlState.ts` remains load-bearing, and no standalone
  `useAppShellUrlSync.ts` exists.

## Current State

Phase 0, Phase 1, Phase 2, and Phase 3 are complete for the FE upgrade plan.
Phase 4.1 is complete:

- TanStack Router is pinned and mounted.
- `/reader`, `/search`, `/compare`, and `/ask` are code-based routes.
- Legacy root compact URLs redirect to route paths.
- AppShell workspace rendering now goes through TanStack `<Outlet />`.
- Route compatibility was checked through Chrome CDP across 8 direct and legacy
  URL cases.

`BE-PLAN.md` and `DB-PLAN.md` are still planning artifacts. Do not begin BE or
DB implementation unless the user explicitly pivots.

## What Codex Worked On

This is the work completed in the latest Codex pass:

- Added pinned router packages:
  - `@tanstack/react-router` `1.170.4`
  - `@tanstack/router-devtools` `1.167.0`
- Removed `zod` after bundle review. The first router slice uses a small manual
  compact-key validator instead.
- Changed `apps/web/src/App.tsx` to mount `<RouterProvider router={router} />`.
- Moved the existing provider tree into `apps/web/src/app/AppProviders.tsx`.
- Kept provider ordering intact:
  - server cache
  - theme/commands
  - vault
  - workspace
  - reader
  - compare
  - search
  - reader cache
  - marks
  - shell
- Added code-based router files under `apps/web/src/routes/`:
  - `router.tsx`
  - `searchValidators.ts`
  - `workspaceRouteContext.tsx`
  - `ReaderRoute.tsx`
  - `SearchRoute.tsx`
  - `CompareRoute.tsx`
  - `AskRoute.tsx`
- Updated `apps/web/src/components/AppShellWorkspaceMain.tsx` to render
  `<Outlet />` instead of the Phase 3 `activePage` switch.
- Added `apps/web/src/features/workspace/useWorkspaceRouting.ts` to bridge
  TanStack route paths back to `WorkspaceProvider.activePage`.
- Updated `apps/web/src/features/workspace/useAppShellController.ts` so tab
  activation uses the router bridge.
- Updated `apps/web/src/lib/urlState.ts` with direct route path support and
  compatibility parsing for repeated and array-encoded `f` params.
- Added `tools/router-url-compat-cdp-check.cjs` for direct and legacy URL
  compatibility checks.
- Wrote the closeout:
  `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`.
- Updated living state and handoff docs:
  - `ai_docs/_ONGOING/upgrade-plan/README.md`
  - `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
  - `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
  - `ai_docs/_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md`
  - `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`
  - `docs/context/current.md`
  - `NOW.md`
  - `TODO.md`

## Verified

Latest Codex verification passed:

```bash
pnpm --filter @docs-workbench/web lint
pnpm --filter @docs-workbench/web build
pnpm run smoke
node --check tools/router-url-compat-cdp-check.cjs
curl -s -I http://127.0.0.1:5173/reader
curl -s -I http://127.0.0.1:5173/search?q=runtime-marker
curl -s -I http://127.0.0.1:8787/docs
node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333
git diff --check
```

The CDP route compatibility check passed **8/8**:

- legacy reader compact URL -> `/reader` -> Reader
- legacy search compact URL -> `/search` -> Search
- legacy compare compact URL -> `/compare` -> Compare
- legacy ask compact URL -> `/ask` -> Ask
- direct `/reader` route -> Reader
- direct `/search` route -> Search
- direct `/compare` route -> Compare
- direct `/ask` route -> Ask

Bundle state after Phase 4.1:

- Initial JS gzip: **228,679 B**
- Phase 0 baseline initial JS gzip: **519,020 B**
- Delta vs baseline: **-290,341 B (-55.9%)**
- Delta vs Phase 3.11: about **+29 KB gzip**

The +29 KB gzip is accepted as router architecture cost, not a performance win.
Do not describe Phase 4.1 as a latency improvement.

## Next Steps For Claude

1. Confirm the Phase 4.1 files exist and the handoff is current:

   ```bash
   ls apps/web/src/app/AppProviders.tsx \
      apps/web/src/routes/router.tsx \
      apps/web/src/routes/searchValidators.ts \
      apps/web/src/routes/workspaceRouteContext.tsx \
      apps/web/src/routes/ReaderRoute.tsx \
      apps/web/src/routes/SearchRoute.tsx \
      apps/web/src/routes/CompareRoute.tsx \
      apps/web/src/routes/AskRoute.tsx \
      apps/web/src/features/workspace/useWorkspaceRouting.ts \
      tools/router-url-compat-cdp-check.cjs \
      ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md
   ```

2. Start **Phase 4.2 - route-level URL ownership**.

   Target: migrate compact URL writes from `useAppShellUrlSync` /
   `urlState.ts` toward TanStack route `useSearch()` / `useNavigate()`.

3. Keep this bounded:

   - Preserve every existing compact URL key.
   - Keep `tools/router-url-compat-cdp-check.cjs` passing.
   - Do not delete `urlState.ts` in Phase 4.2.
   - Historical note: no standalone `useAppShellUrlSync.ts` exists in the
     current tree; Phase 4.2 replaced the AppShell-level URL writer with
     route-local ownership hooks.
   - Keep provider public APIs stable.
   - Do not re-add `zod` unless the route schema grows enough to justify the
     entry-path bundle cost.

4. Treat the legacy compare redirect carefully.

   Current behavior: legacy root compare URLs with repeated `f` params can
   redirect to an array-encoded `f` search value. The parser accepts both forms.
   Phase 4.2 should either normalize back to repeated `f` params or clearly
   document the new canonical route shape.

5. Run the acceptance gate before updating status:

   ```bash
   pnpm --filter @docs-workbench/web lint
   pnpm --filter @docs-workbench/web build
   pnpm run smoke
   node --check tools/router-url-compat-cdp-check.cjs
   node tools/router-url-compat-cdp-check.cjs --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333
   git diff --check
   ```

6. After Phase 4.2:

   - Write a closeout under `ai_docs/performance/`.
   - Update `HANDOFF.md`.
   - Update `TODO.md`, `NOW.md`, `docs/context/current.md`, and
     `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` only if their current
     source-of-truth state changed.

## Constraints

- Preserve local user changes. The worktree is dirty and contains unrelated
  ongoing changes.
- Do not revert files you did not intentionally edit.
- Do not start Phase 5 until Phase 4 route ownership is accepted.
- Do not start Phase 8. It is blocked by BE + DB document versioning.
- Do not use synthetic runtime metrics for product-level performance claims.
  A real representative vault rerun is still owed.

## Source Of Truth

- Current long-form status:
  `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md`
- Active FE plan:
  `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`
- Latest closeout:
  `ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`
- Current context:
  `docs/context/current.md`
- Active TODO:
  `TODO.md`

## Risks

- Phase 4 is still partial: route-level search ownership is not complete.
- `urlState.ts` remains a compatibility layer and should not be deleted yet.
- The router foundation increased initial JS by about 29 KB gzip over Phase
  3.11. Keep future Phase 4 work honest about this cost.
- Browser/CDP verification requires a running app and a CDP Chrome endpoint on
  `127.0.0.1:9333`.
