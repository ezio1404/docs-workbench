# Codex Handover — Upgrade Plan Workstream

Date: 2026-05-20 (Asia/Manila)
Audience: Codex CLI / GPT-5.4 picking up this workstream.
Scope: `ai_docs/_ONGOING/upgrade-plan/` only. Do not act on any other workstream from this file.

This file is a prompt you can read end-to-end and start working. Keep `HANDOFF.md` in this folder as the longer human-readable reference; this file is the operational handover.

## Role

You are continuing the FE/BE/DB upgrade workstream defined under `ai_docs/_ONGOING/upgrade-plan/`. Honor the repo's CPO-first / CTO-second rule (`.agent/rules/cpo-cto/RULE.md`) and the AI documentation policy (`.agent/skills/ai-documentation-policy/SKILL.md`). Repo hygiene rule applies (`.agent/rules/repo-hygiene/RULE.md`): the working tree may contain user changes; do not revert what you did not write.

## Read first, in this order

1. `AGENTS.md` (repo entry point for AI agents).
2. `ai_docs/_ONGOING/upgrade-plan/README.md` (the synthesis index).
3. `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md` (the plan currently in execution).
4. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` (the full handoff — durable decisions, files changed, deferred items, verification commands).
5. The six closeouts under `ai_docs/performance/` named in `HANDOFF.md`'s status table.

Do not start coding before step 5 is read.

## Current state — one paragraph

FE-PLAN Phase 0 (bundle baseline) is partial: bundle-bytes captured, runtime metrics deferred. Phase 1 (lazy-load `pdfjs-dist` + `docx-preview` + `xlsx`) is complete on the bundle-byte gate; initial JS dropped from 519 KB gzip to 215 KB gzip. Phase 2 slices 1-4 are complete: `@tanstack/react-query` is wired into `apps/web/src/App.tsx`, the key factory lives at `apps/web/src/lib/queryKeys.ts`, `/api/agents` is on `useQuery`, `/api/ai/sessions` list/create is Query/mutation-owned in `apps/web/src/features/ai/AIChatProvider.tsx`, `/api/search` is Query-owned through `SearchProvider.runSearch()`, and `POST /api/scan` is Query-owned through `VaultProvider.runScan()`. Initial JS is now 228 KB gzip. The original low-risk Phase 2 endpoint list is complete. `BE-PLAN.md` and `DB-PLAN.md` are untouched planning artifacts. Phases 3-8 not started. Phase 4 (router) is blocked on the deferred Phase 0/1 runtime metrics. Phase 8 (optimistic UI) is blocked on BE+DB document versioning. Two caches live in parallel (TanStack Query + `ReaderResourceCacheProvider`) — this is by design until FE-PLAN Phase 5.

## Constraints — do not violate

- **Do not** start Phase 4 (TanStack Router) without the deferred runtime metrics. See `HANDOFF.md` "Deferred items still owed".
- **Do not** push AI streaming into TanStack Query. The `AIChatProvider` reducer/SSE flow stays as-is per `FE-PLAN.md` §1.2. Only data fetches (not token streams) migrate to Query.
- **Do not** delete or replace the reader resource cache (`apps/web/src/features/reader-cache/`). Phase 5 wraps it around Query; until then it is the sole owner of reader document body fetches.
- **Do not** enable optimistic UI for annotations / bookmarks / memory / rename / move. Blocked by BE+DB version guard.
- **Do not** silently start a larger structural slice if the next goal is ambiguous. Phase 3 AppShell decomposition and runtime metrics are now the main FE choices.
- **Do not** add `markdown-it-*` plugins or any new heavy library to the initial chunk without recording the bundle delta in a closeout.
- **Do not** modify `apps/web/src/app/AppShell.tsx` broadly outside Phase 3. The Phase 2 search and scan edits were intentionally narrow call redirections; AppShell decomposition is the next structural phase.
- **Do not** skip the closeout. Every meaningful change writes one closeout under `ai_docs/performance/<date>-<short-title>.md` per the AI documentation policy.

## Next continuation choice

Phase 3 (AppShell decomposition) is in flight. Read `ai_docs/performance/2026-05-20-fe-phase-3-1-appshell-audit.md` before touching `AppShell.tsx` — it carves Phase 3 into 11 sub-slices (3.1 audit, 3.2 search helpers/interactions, 3.3 compare, 3.4 reader-cache/prefetch/scroll, 3.5 reader-open lifecycle, 3.6 scan/restore, 3.7 marks, 3.8 workspace handoffs + ai binding + lightbox + derivations + persistence + URL sync, 3.9 command palette, 3.10 lazy-wrap workspaces, 3.11 final compaction). Codex spawns receive one sub-slice at a time from the main advisor.

Two Phase 3 amendments are now active (recorded in `FE-PLAN.md` §3 Phase 3):

- **Amendment A** — `tools/check-web-file-lines.cjs` now caps `apps/web/src/components/` at 500 lines AND `apps/web/src/features/` at 900 lines. The 900 ceiling sits just above the existing `features/reader-cache/readerResourceCacheStore.ts` (885 lines). Do not cross 900 in `features/` without first splitting; do not split `readerResourceCacheStore.ts` (Phase 5 will rewrite it).
- **Amendment B** — Phase 3 does NOT use `<Outlet />`. Workspaces are `React.lazy()`-wrapped shells under `apps/web/src/components/{Reader,Compare,Search,Ask}Workspace.lazy.tsx` (parallel to Phase 1 viewer pattern), switched by `activePage` in AppShell. Phase 4 will replace the switch with `<Outlet />` mechanically.

Other FE continuation choices remain available but are not the active track:
- Runtime metrics for Phase 0 + Phase 1 (TODO.md P1; gates Phase 4).
- BE or DB plan work — independent tracks, not started.

## Future endpoint slice template

The original low-risk Phase 2 endpoint list is complete. If another endpoint migration is explicitly chosen later:

1. Find every call site of the existing fetcher in `apps/web/src/lib/api.ts` and document the call paths.
2. Add Query ownership at the natural ownership site (usually the provider that already holds the related state). Use `useQuery` when the surface is continuously observed; use `queryClient.fetchQuery()` when the existing product behavior is explicitly click-to-run, as `/api/search` now does.
3. If the existing flow dispatches into a reducer, add a bridge `useEffect` that watches `data` and dispatches when it arrives. This preserves the reducer/consumer contract — same pattern used for `ai.agents`.
4. For mutation-driven endpoints: identify every mutation in `lib/api.ts` that should invalidate the query; wrap them in `useMutation` and call `queryClient.invalidateQueries({ queryKey: qk.<surface>.<name>(...) })` from `onSuccess`.
5. Do not migrate consumers (components that read the data) in the same slice. Keep the reducer-driven surface unchanged; the slice is about how the data is fetched, not how it is read.
6. Update `apps/web/src/lib/queryKeys.ts` header to mark the migrated endpoint as TanStack-owned.

## Verification before declaring slice complete

```bash
pnpm --filter @docs-workbench/web build       # must succeed
pnpm --filter @docs-workbench/web lint        # line cap + tsc --noEmit
pnpm run smoke                                 # turbo, all packages
```

Record per-asset gzip + brotli for the new build (Node `zlib` snippet in `HANDOFF.md`). Compare initial-chunk gzip vs the last slice; the foundation cost (+~12 KB gz) was paid in slice 1, so subsequent slices should add ~0 KB.

Static call-site audit for the migrated endpoint: `grep -rEn '<fetcher-name>' apps/web/src` should return only the export in `lib/api.ts` and the new Query ownership site. Detail endpoints can remain imperative only when the closeout explicitly scopes them out, as `/api/ai/sessions/{session_id}` did.

## Stop signals

Stop and report back to the user (do not proceed) if:

- A constraint above would be violated by the next step.
- The build fails for a reason that is not a syntax fix.
- `tsc --noEmit` surfaces a type error in a file you did not modify (could mean Phase 1/2 implicit contract changed).
- The bundle initial-chunk gzip rises by more than 5 KB without a written justification.
- You discover an undocumented assumption in the plan that would require a plan amendment to proceed.

## Output expected from your run

A new closeout at the appropriate `ai_docs/performance/<date>-<short-title>.md` path, an updated row in `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`, and an updated `HANDOFF.md` status table in this folder. No new top-level docs unless the AI documentation policy says so.
