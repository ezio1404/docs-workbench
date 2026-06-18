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
- **Active track (2026-06-13): ZenNotes visual parity.** Source of truth:
  `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md` (one big plan, **3 / 8**).
  Closes the visual "polish" gap: Family × Mode × Variant theme system (GitHub
  first), real syntax highlighting, a Settings → Appearance home, a
  large-resolution scaling fix, and denser chrome — read-only semantics
  untouched. Phase 0 closed (owner ratified the 5 defaults; PRD/AC + ADR-007/008
  written). Phase 1 closed and verified in-browser at 1280/2560/3840px (76ch
  measure cap, no overflow; `playwright/phase-1-layout/`). Phase 2 (theme token
  architecture) closed and verified: GitHub Light/Dark/Dark-Dimmed + Warm via
  `data-theme`/`data-variant`, user-level persistence, `dark` boolean retired
  (`playwright/phase-2-theme/`). Next: Phase 3 (highlight.js). Ledger In Progress.
- Local frontend dev defaults to `http://127.0.0.1:5173`. Set `WEB_HTTPS=1`
  with `./docs-workbench-run` or `pnpm --dir apps/web run dev:https` for a
  trusted mkcert-backed HTTPS frontend behind Vite's `/api` proxy. Use
  `./docs-workbench-http2-run` for Vite HTTPS without the `/api` proxy so
  frontend assets can use HTTP/2; that path sets `VITE_API_BASE_URL` and CORS
  while keeping FastAPI on local HTTP. Use `./docs-workbench-preview` for a
  build-then-`vite preview` web check on `http://127.0.0.1:4173`.
- Dimension roadmap phase status lives in
  `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`. Every phase
  completion must run `$ai-documentation-policy` before a phase checkbox is
  marked complete.
- Implementation quality Quality-1 through Quality-4 are complete. The
  remaining explicit frontend boundary is `AppShell.tsx`, which is outside the
  accepted component line/effect gate and should be treated as a future
  orchestration split target before the gate is broadened.
- Docs/process Docs-1 is complete. `NOW.md` now reflects completed roadmap
  phases and likely next lanes, and `CHANGELOG.md` has an Unreleased backfill
  for shipped reader performance, UX flow, view-only, AI, Search handoff,
  Compare, Ask, and implementation-quality work.
- Search-1 is complete. Backend search now uses a SQLite FTS5 index keyed by
  `(vault root, scan_fingerprint)` and warmed during `Vault.scan()`. The full
  Search dimension is not complete: sidecar coverage, semantic search, and
  search memory phases remain open.
- Search-2 is complete. `SearchMatch` has stable result fields and
  `SearchWorkspace` renders snippet highlights, heading context, line context,
  match kind, score, and result actions.
- Search-3 is complete. Search scope mode is provider-owned, Search chips cover
  vault/current-folder/current-doc/active compare selection set, Reader-to-Search
  defaults to current-document scope, and Search-to-Reader records lineage while
  scrolling to the matched heading or line. Search-4 sidecar coverage remains
  the next Search product lane.
- Search pagination follow-up is complete. `/api/search` now returns
  `SearchResultPage` with `items`, `total`, `limit`, and `offset`; the frontend
  renders only the current server page, and Reader-to-Search reruns the current
  query in current-document scope when a query already exists.
- Current active work has shifted to executing that dimension roadmap. Start
  from the roadmap, then use
  `ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md` and
  `ai_docs/validation-2026-05-17/2026-05-17-validation-perf-tests-docs.md`
  as companion evidence before choosing a phase.
- The reader performance track remains complete. Its source of truth is
  `ai_docs/performance/2026-05-16-reader-performance-integrated-strategy.md`;
  keep `/api/read-bundle` deferred until reason-attributed cold-open p95
  exceeds 250 ms.
- FE upgrade plan in flight: `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md`. Phase 0
  baseline at `ai_docs/performance/2026-05-20-fe-baseline-bundle.md`. Phase 1
  (lazy-load `pdfjs-dist` + `docx-preview` + `xlsx`) complete on bundle-byte
  gate (`ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.md`). Phase 2
  slices 1-4 complete: `@tanstack/react-query` is wired
  (`apps/web/src/App.tsx`), query keys live at
  `apps/web/src/lib/queryKeys.ts`, `/api/agents` is on `useQuery`,
  `/api/ai/sessions` list/create is Query/mutation-owned with the
  `AIChatProvider` reducer surface preserved, `/api/search` is Query-owned
  through `SearchProvider.runSearch()`, and `POST /api/scan` is Query-owned
  through `VaultProvider.runScan()`
  (`ai_docs/performance/2026-05-20-fe-phase-2-tanstack-agents-slice.md`,
  `ai_docs/performance/2026-05-20-fe-phase-2-ai-sessions-slice.md`,
  `ai_docs/performance/2026-05-20-fe-phase-2-search-slice.md`,
  `ai_docs/performance/2026-05-20-fe-phase-2-scan-slice.md`). Initial JS after
  Phase 5 is 228,582 B gz (down from 519,020 B gz at baseline). Phase 3
  AppShell decomposition is complete: 3.1 audit, 3.2 search, 3.3 compare,
  3.4 reader-cache/prefetch/scroll, 3.5 reader-open lifecycle, 3.6
  scan/restore + vault actions, 3.7 marks navigation + CRUD, 3.8 workspace
  binding / URL sync / markdown click extraction, 3.9 command-palette
  items factory, 3.10 lazy workspace wrappers, and 3.11 final AppShell
  compaction are complete. `AppShell.tsx` is now 29 lines after 3.11. Phase
  0/1 runtime metrics are captured on a synthetic mixed-format fixture:
  cold `/reader` app shell ready 194.4 ms, cold reader document paint 39.6 ms,
  warm reader paint 22.2-23.4 ms, search first hit 14.7 ms, compare first
  result 16.0 ms, and cold PDF first page 624.6 ms
  (`ai_docs/performance/2026-05-20-fe-runtime-metrics-synthetic-vault.md`).
  Phase 4 is now in compatibility soak: 4.1 router foundation is complete with
  pinned TanStack Router packages, code-based `/reader`, `/search`, `/compare`,
  and `/ask` routes, root compact-URL redirects, `<Outlet />`, and an 8-case
  Chrome CDP URL compatibility check
  (`ai_docs/performance/2026-05-20-fe-phase-4-1-router-foundation.md`). 4.2
  route-level compact URL ownership is complete through route-local
  `useSearch()` / `useNavigate()` hooks, and the obsolete `useUrlSync.ts`
  browser-history writer is removed
  (`ai_docs/performance/2026-05-20-fe-phase-4-2-route-url-ownership.md`).
  Phase 5 reader resource cache Query wrap is complete:
  `ReaderResourceCacheProvider` injects the app `QueryClient`, document body
  fetches flow through `qk.reader.document(vaultId, path)`, and the reader cache
  remains the scheduler/referrer/abort/ETag owner
  (`ai_docs/performance/2026-05-20-fe-phase-5-reader-cache-query-wrap.md`).
  Phase 6.1 route preload policy is complete:
  `apps/web/src/routes/routePreload.ts` gates route preload targets and
  text-only body prefetch, workspace tabs and Reader handoff buttons
  route-preload on hover/focus, and the live CDP guard confirms view-only PDF
  hover does not call `/api/read` while Markdown hover still body-prefetches
  (`ai_docs/performance/2026-05-21-fe-phase-6-1-route-preload-policy.md`).
  Phase 6.2 sidecar-deferred guards are complete: annotations/bookmarks remain
  in `MarksProvider`, selected-file memory remains drawer-open only,
  `sidecar_hydration_started` is tracked in reader perf summaries, and the live
  CDP guard confirms Markdown content renders while `/api/annotations` and
  `/api/bookmarks` are paused
  (`ai_docs/performance/2026-05-21-fe-phase-6-2-sidecar-deferred-guards.md`).
  Phase 6.3 hover-prefetch hit-rate proof is complete: static + live CDP guards
  enforce the ≥0.5 hit-rate gate, and the synthetic fixture observed 1.0 under
  `document-tree-intent`
  (`ai_docs/performance/2026-05-21-fe-phase-6-3-prefetch-hit-rate-and-loader-readiness.md`).
  The router-context seam is complete: singleton `QueryClient`, reader-cache
  singleton access, and `getActiveVaultId()` are available to loaders
  (`ai_docs/performance/2026-05-21-fe-router-context-seam.md`). The first
  ReaderRoute loader migration is complete: `ReaderRoute` now passes only the
  resolved reader document path through `loaderDeps`, resolves the active vault through router context,
  and seeds Query from cached annotations/bookmarks/memory peeks without fetching
  sidecars
  (`ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`).
  The sidecar Query consumer migration is complete: `MarksProvider` and
  `AIChatProvider` read loader-seeded sidecar Query keys when present while
  preserving provider-owned sidecar fetch/revalidation, and reader-cache
  invalidation clears mirrored sidecar Query keys
  (`ai_docs/performance/2026-05-21-fe-sidecar-query-consumer-migration.md`).
  Same-day regression follow-up fixed annotation/bookmark/highlight URL churn
  and route-aware internal markdown links
  (`ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md`).
  `urlState.ts` remains for initial compact URL reads and path helpers. A
  real-vault metric rerun remains recommended before product-level performance
  claims.
- Readable phase counts for the FE / BE / DB upgrade workstream live in
  `ai_docs/____Tracking/upgrade-plan-phase-ledger.md`. Update that sibling
  ledger after any top-level phase is completed, started, blocked, unblocked,
  or moved out of soak.
- BE/DB foundation sequencing now lives in
  `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`. It is a
  planning-only slice: start with P0.1 API manifest or P0.2 durable SQLite FTS5
  Search-4, keep document/indexing/health read models in Phase 1, and keep
  extraction, Studio, semantic/vector retrieval, version-aware Compare, file
  ops, Postgres, and Celery in later feature phases.

## Last Verified

| Date | Check | Result |
|---|---|---|
| 2026-06-13 | ZenNotes Phase 5 Stage A (Electron dev shell): `pnpm --dir apps/web lint`; `pnpm smoke`; headless WSLg self-test (`DW_DESKTOP_SELFTEST=1 electron apps/desktop --no-sandbox`) with a manual uvicorn holding `:8787` | Passed. Web lint (line caps + tsc) + smoke (3 policy checks + vite build) green; zero Python changed. Self-test: backend spawned on random port 40155 (port-collision), health-gated window, in-page `fetch(apiBaseUrl + "/api/health")` → `{httpOk:true,status:"ok"}` (injected base + CORS), real app rendered (screenshot 1280×833), exit 0, no orphan uvicorn; `window-state.json` written. GUI interactions (native pick dialog, full read/search/compare/ask, second-launch focus, crash modal) + real renderer sandbox deferred. |
| 2026-06-13 | ZenNotes Phase 4 (ripgrep backend + `dw` CLI): `python -m pytest apps/api/tests apps/cli/tests`; `pnpm --dir apps/web lint`; `pnpm --dir apps/web smoke`; `pnpm typegen:api` (temp uvicorn :8799); manual `dw` end-to-end against live uvicorn | Passed. 408 API+CLI tests green (8 new `test_rg_search.py`, 10 new `test_cli.py`); web lint + vite build green; `api-types.ts` regenerated with the search `mode` param + health `regex_search` field. Manual: `dw search "^TODO" --regex` line-accurate, `dw append` re-surfaced in `dw search --exact`, server-down → exit 3. |
| 2026-05-21 | BE/DB foundation planning docs: repo-grounded review of `HANDOFF.md`, `BE-PLAN.md`, `DB-PLAN.md`, current search-index/persistence notes, and `git diff --check` | Passed. Created `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`, updated handoff and phase ledgers, and kept this as planning only. No BE/DB implementation started. |
| 2026-05-21 | FE sidecar Query consumer migration: `node tools/reader-sidecar-deferred-policy-check.cjs`; `node --check tools/reader-cache-query-bridge-check.cjs`; `node tools/reader-cache-query-bridge-check.cjs`; `node tools/router-context-seam-policy-check.cjs`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke:prefetch`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; precise zlib bundle check; `git diff --check` | Passed. `MarksProvider` and `AIChatProvider` now read loader-seeded sidecar Query keys when present while preserving provider-owned fetch/revalidation. Reader-cache invalidation clears mirrored sidecar Query keys. Initial JS is 721,175 B raw / 230,175 B gzip / 194,394 B brotli. No live CDP sidecar-consumer smoke was run in this session. |
| 2026-05-21 | FE ReaderRoute loader cached sidecar seed + interaction regression fix: pre-pickup seam gate; `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `pnpm run smoke:prefetch`; `node tools/router-context-seam-policy-check.cjs`; `node tools/reader-sidecar-deferred-policy-check.cjs`; live Chrome CDP hit-rate, view-only, sidecar-deferred, reader-cache, router URL compatibility, and clean reader interaction checks; `git diff --check` | Passed. `ReaderRoute` now declares a loader, passes only `{ path }` through `loaderDeps`, resolves `vaultId` via router context, and seeds Query only from cached `getMarks()` / `getMemory()` peeks. Internal markdown links activate `/reader` through route-aware navigation. Search/Compare/Ask remain guarded. Initial JS is 719,515 B raw / 230,252 B gzip / 194,127 B brotli (below the +5 KB stop signal). |
| 2026-05-21 | FE-PLAN Phase 6.2 (sidecar-deferred guards): `node tools/reader-sidecar-deferred-policy-check.cjs`; `node --check tools/reader-sidecar-deferred-cdp-check.cjs`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke:prefetch`; live Chrome CDP stalled-sidecar check; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `git diff --check` | Passed. Reader document open remains the critical path; annotations/bookmarks stay out of `ReaderRoute` and `useReaderLifecycle`; selected-file memory remains drawer-open only. Live CDP paused target annotations/bookmarks for `guides/markdown-with-image.md` and still saw the path plus `Runtime Metrics Markdown` content before sidecars were released. Initial JS is 229,421 B gzip. |
| 2026-05-21 | FE-PLAN Phase 6.1 (route preload policy and view-only guard): `node tools/reader-prefetch-policy-check.cjs`; `pnpm --filter @docs-workbench/web lint`; `node --check tools/reader-prefetch-viewonly-cdp-check.cjs`; live Chrome CDP view-only hover check; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `git diff --check` | Passed. `routePreload.ts` is now the route preload policy boundary; reader document body prefetch is allow-listed to text-capable documents. Live CDP saw zero `/api/read` calls for `view-only/sample-10-page.pdf` hover and one body prefetch for `codex/review.md` hover. Initial JS is 229,366 B gzip; full Phase 6 deferred route data and hit-rate telemetry remain open. |
| 2026-05-21 | FE upgrade audit drift resolution: `test ! -e apps/web/src/features/url-state/useAppShellUrlSync.ts`; stale-phrase `rg`; `git diff --check` | Passed. Active docs now state there is no standalone `useAppShellUrlSync.ts`; AppShell-level URL sync assembly was superseded by Phase 4.2 route-local URL ownership hooks. The Phase 1-4 audit is marked addressed, and Phase 5-stale recommendations now point to Phase 6 / route-loader follow-up. |
| 2026-05-20 | FE-PLAN Phase 5 (reader resource cache Query wrap): `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `node --check tools/reader-cache-query-bridge-check.cjs`; `node tools/reader-cache-query-bridge-check.cjs`; `node --check tools/reader-cache-query-cdp-check.cjs`; live Chrome CDP reader-cache check; `git diff --check` | Passed. Reader document body fetches now go through `qk.reader.document(vaultId, path)` under the reader cache boundary; the provider API, scheduler, referrer holds, aborts, invalidation helpers, and ETag conditional revalidation remain centralized in the reader cache. Live CDP saw one fresh markdown read, one `304` conditional markdown revalidation, and one fresh review read under tab churn. Initial JS is 228,582 B gzip; real-vault runtime metrics remain a performance-claim follow-up. |
| 2026-05-20 | FE-PLAN Phase 4.2 (route-level compact URL ownership): `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `node --check tools/router-url-compat-cdp-check.cjs`; HTTP checks for `/reader` and API docs; Chrome CDP URL compatibility check; static URL writer grep; `git diff --check` | Passed. Reader/Search/Compare/Ask route components now mount route-local compact URL ownership hooks, `useUrlSync.ts` is removed, AppShell remains 29 lines, and 8/8 direct plus legacy URL cases matched expected route and active tab. Initial JS is 228,166 B gzip; `urlState.ts` remains for initial compact URL reads and path helpers. |
| 2026-05-20 | FE-PLAN Phase 4.1 (TanStack Router foundation): `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; HTTP checks for `/reader`, `/search`, and API docs; `node --check tools/router-url-compat-cdp-check.cjs`; Chrome CDP URL compatibility check; `git diff --check` | Passed. Code-based routes for `/reader`, `/search`, `/compare`, and `/ask` are live; legacy compact root URLs redirect to route paths; AppShell workspace body renders `<Outlet />`; 8/8 direct and legacy URL cases matched the expected route and active tab. Initial JS is 228,679 B gzip after removing `zod` and production devtools chunks. Later Phase 4.2 replaced the AppShell-level URL writer with route ownership hooks; `urlState.ts` remains load-bearing for initial compact URL reads, but no standalone `useAppShellUrlSync.ts` exists in the current tree. |
| 2026-05-20 | FE-PLAN Phase 0/1 runtime gate: synthetic mixed-format fixture + Chrome CDP harness; `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; `git diff --check` | Passed. Fixture generated at `/tmp/docs-workbench-runtime-vault`; UI scan loaded 7 docs plus saved Ask-session sidecar. Runtime numbers captured: app shell ready 194.4 ms, cold reader paint 39.6 ms, warm reader paint 22.2-23.4 ms, search first hit 14.7 ms, compare first result 16.0 ms, PDF first page 624.6 ms, DOCX ready 378.5 ms, XLSX ready 396.1 ms. Synthetic local gate is clear for Phase 4; real-vault rerun remains a performance-claim follow-up. |
| 2026-05-20 | FE-PLAN Phase 3.11 (final AppShell compaction): `pnpm --filter @docs-workbench/web lint`; `pnpm --filter @docs-workbench/web build`; `pnpm run smoke`; static definition/composition/prefetch greps; per-asset zlib bundle check | Passed. Header, saved-path tabs, source column, workspace body switch, right aside, reader side panel, compare wrapper, and controller hook are extracted. `AppShell.tsx` is 29 lines (1,081 -> 29). Initial JS is 626,703 B raw / 199,535 B gzip / 168,304 B brotli (+795 B gzip vs 3.10, below the +5 KB stop signal). Phase 3 is complete; runtime workspace-switch verification remains deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.10 (lazy workspace wrappers): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static workspace chunk audit; per-asset zlib bundle check | Passed. Reader, Compare, Search, and Ask workspace pages now load through lazy shells; `ComparePage` was split from eager `ComparePanel` so the compare page forms its own chunk. `AppShell.tsx` is 1,081 lines (1,084 -> 1,081). Initial JS is 622,651 B raw / 198,740 B gzip / 167,530 B brotli (-32,150 B gzip vs 3.9). Workspace chunks emitted: `AskWorkspace`, `ReaderPage`, `SearchWorkspace`, and `ComparePage`. Runtime workspace-switch verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.9 (command-palette items factory extraction): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static Phase 3.9 grep; per-asset zlib bundle check | Passed. Command-palette item construction moved to `features/command-palette/useCommandItems.ts`. `AppShell.tsx` is 1,084 lines (1,150 -> 1,084). Initial JS is 725,698 B raw / 230,890 B gzip / 193,665 B brotli (+167 B gzip vs 3.8, below the +5 KB stop signal). Runtime command-palette verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.8 (workspace binding / URL sync / markdown-click extraction): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static Phase 3.8 grep; per-asset zlib bundle check | Passed. Workspace handoffs, AI workspace binding, image lightbox, scanned-vault derivations, persistence snapshot, URL sync assembly, and Markdown click handling moved into feature hooks. `AppShell.tsx` is 1,150 lines (1,554 -> 1,150). Initial JS is 725,060 B raw / 230,723 B gzip / 193,458 B brotli (+440 B gzip vs 3.7, below the +5 KB stop signal). Runtime workspace verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.7 (marks navigation + CRUD extraction): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static marks grep; per-asset zlib bundle check | Passed. Mark navigation, URL-driven mark effects, and cross-document mark opening moved to `features/marks/useMarkNavigation.ts`; annotation/bookmark create/update/delete handlers moved to `features/marks/useMarksActions.ts`. `AppShell.tsx` is 1,554 lines (1,829 -> 1,554). Initial JS is 722,778 B raw / 230,283 B gzip / 193,009 B brotli (+382 B gzip vs 3.6, below the +5 KB stop signal). Runtime marks verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.6 (scan/restore + vault actions extraction): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static vault-action grep; per-asset zlib bundle check | Passed. Scan restore moved to `features/vault/useScanRestore.ts`; saved path removal, folder/file open, reveal, changed-file refresh, and folder picker moved to `features/vault/useVaultActions.ts`. `AppShell.tsx` is 1,829 lines (2,090 -> 1,829). Initial JS is 721,418 B raw / 229,901 B gzip / 192,879 B brotli (+349 B gzip vs 3.5, below the +5 KB stop signal). Runtime vault verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 3.5 (reader-open lifecycle extraction): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; static lifecycle grep; per-asset zlib bundle check | Passed. `openDocument`, reader-tab open/close handlers, reader request refs, and reader abort helpers moved to `features/reader/useReaderLifecycle.ts` and `features/reader/readerErrors.ts`. `AppShell.tsx` is 2,090 lines (2,247 -> 2,090). Initial JS is 720,055 B raw / 229,552 B gzip / 192,498 B brotli (+119 B gzip vs 3.4, below the +5 KB stop signal). Runtime reader-open verification deferred (needs representative vault). |
| 2026-05-20 | FE-PLAN Phase 2 slice 4 (`/api/scan` -> Query runner): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; `rg -n '\bscan\(' apps/web/src` | Passed. Initial JS is 716,543 B raw / 228,335 B gzip / 191,603 B brotli (+34 B gzip vs slice 3). `scan()` has zero call sites outside `lib/api.ts` and the `VaultProvider` Query runner. Live duplicate-fetch verification deferred (needs running app + representative vault). |
| 2026-05-20 | FE-PLAN Phase 2 slice 3 (`/api/search` -> Query runner): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; `grep -rEn '\bsearchDocs\b' apps/web/src` | Passed. Initial JS is 716,154 B raw / 228,301 B gzip / 191,474 B brotli (+266 B gzip on total initial load vs slice 2). `searchDocs` has zero call sites outside `lib/api.ts` and the `SearchProvider` Query runner. Live duplicate-fetch and time-to-first-search-hit verification deferred (needs running app + representative vault). |
| 2026-05-20 | FE-PLAN Phase 2 slice 2 (`/api/ai/sessions` list/create -> Query/mutation): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; `grep -rEn '\blistAiSessions\b' apps/web/src`; `grep -rEn '\bcreateAiSession\b' apps/web/src` | Passed. Initial JS is 715,452 B raw / 228,035 B gzip / 191,380 B brotli (+1,115 B gzip on the main JS vs slice 1). `listAiSessions` and `createAiSession` have zero call sites outside `lib/api.ts` and the new Query/mutation sites in `AIChatProvider.tsx`. `getAiSession` detail read intentionally remains imperative. Live duplicate-fetch verification deferred (needs running app + vault). |
| 2026-05-20 | FE-PLAN Phase 2 slice 1 (`/api/agents` → useQuery): `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; `grep -rE 'getAiAgents\b'` call-site audit | Passed. Initial JS 672,380 B raw / 215,159 B gz → 711,806 B / 226,920 B (+11.7 KB gz for the TanStack Query foundation). Lazy viewer chunks unchanged. `getAiAgents` has zero call sites outside `lib/api.ts` and the new `useQuery` site in `AIChatProvider.tsx`. Live duplicate-fetch verification deferred (needs running app + vault). |
| 2026-05-20 | FE-PLAN Phase 1 viewer split: `pnpm --filter @docs-workbench/web build`; `pnpm --filter @docs-workbench/web lint`; `pnpm run smoke`; `npx vite-bundle-visualizer` (treemap + raw-data); programmatic "heavy-lib in initial chunk" check | Passed. Initial JS dropped to 672,380 B raw / 215,159 B gzip / 180,282 B brotli. Lazy chunks emitted: `PdfViewer-*.js` (462 kB raw / 137 kB gz), `SpreadsheetViewer-*.js` (336 kB / 115 kB gz), `DocxViewer-*.js` (175 kB / 51 kB gz). `pdfjs-dist`, `docx-preview`, `xlsx`, `jszip` all confirmed out of the initial chunk. Vite 500 kB warning persists on the residual main bundle (Phase 3/4 work). |
| 2026-05-20 | FE-PLAN Phase 0 baseline: `pnpm --filter @docs-workbench/web build`; `npx vite-bundle-visualizer` (treemap + raw-data); per-asset `gzip`/`brotli` via Node `zlib` | Passed (build) and captured (visualizer). Initial JS `index-*.js` = 1,651,904 B raw / 519,020 B gzip / 430,459 B brotli; pdf.worker is a separate Web Worker artifact (2,161,149 B raw). Vite still warns on the 500 kB chunk-size threshold; this baseline now quantifies the warning. Runtime metrics deferred. |
| 2026-05-18 | Search pagination: `uv run pytest apps/api/tests`; `pnpm --dir apps/web run lint`; `pnpm --dir apps/web run build` | Passed; Search now uses a paged API response and frontend page controls. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Search-3 acceptance: `pnpm --dir apps/web run lint`; `pnpm --dir apps/web run build`; targeted Search scope/handoff `rg`; `git diff --check` | Passed; scope chips cover vault/current-folder/current-doc/active compare selection set and Search-to-Reader uses lineage plus matched-heading or line scroll. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Search-2 acceptance: Search result contract grep; `uv run pytest apps/api/tests/test_vault.py -k search`; `pnpm --dir apps/web run lint`; `git diff --check` | Passed; Search results include stable fields, snippet highlights, heading context, line context, ranking metadata, and UI rendering. |
| 2026-05-18 | Search-1 acceptance: FTS5 availability check; `uv run pytest apps/api/tests/test_vault.py -k search`; `uv run pytest apps/api/tests`; 10k-file local search timing; `git diff --check` | Passed; search is indexed and fingerprint-keyed. First search after scan/index warmup returned 1 hit in 158.5 ms on a 10k-file local fixture; scan-plus-index took 2137.9 ms. |
| 2026-05-18 | Docs-1 acceptance: scaffold-placeholder grep, closeout-link grep, `git diff --check` | Passed; `NOW.md` and `CHANGELOG.md` no longer carry the stale scaffold placeholders targeted by Docs-1. |
| 2026-05-18 | Implementation Quality-3 acceptance: `pnpm --dir apps/web run lint`; `pnpm --dir apps/web run build`; effect inventory audit | Passed; component effects are now limited to browser/viewer bridges, feature state effects live under `features/`, and `AppShell.tsx` is recorded as the future orchestration split boundary. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Implementation Quality-1/2/4 acceptance: `pnpm --dir apps/web run typegen:api`; `pnpm --dir apps/web run lint`; `pnpm --dir apps/web run build`; typed-client fetch audit | Passed; Quality-1, Quality-2, and Quality-4 are complete. Quality-3 was accepted in the later effect-audit pass. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Implementation quality roadmap start: `pnpm --dir apps/web run lint`; `pnpm --dir apps/web run build`; component line-count audit | Passed; reader/view-only/compare/AI/cache files were split, component files are under 500 lines, and the web lint command now enforces the component line gate. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Ask UI refactor: `pnpm --dir apps/web run lint`; `pnpm run smoke`; HTTP checks; cached Chromium CDP browser check | Passed; Ask now uses a compact context summary, composer-owned controls, labeled chat turns, and verified expanded Details panel. Playwright MCP still lacks `chrome-for-testing`. |
| 2026-05-18 | Compare Phase 2 reducer consolidation: `pnpm --dir apps/web run lint`; `pnpm run smoke` | Passed; Compare selection writes now route through `CompareProvider` intent actions, and ADR-003 is accepted. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | Compare Phase 1 selection guards: `pnpm --dir apps/web run lint`; `pnpm run smoke` | Passed; intentional empty selection no longer auto-refills in code, and limit changes preserve the current base folder when possible. Existing Vite large chunk warning unchanged. |
| 2026-05-18 | `find ai_docs -maxdepth 1 -type d \| sort` | Passed; `discussions` exists alongside the other AI documentation buckets. |
| 2026-05-18 | `rg -c "^### Phase tracker" ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` | Passed; 10 dimension phase trackers are present. |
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

- ZenNotes-evolution plan: Phases 0–4 closed (2026-06-13). The in-app Editor
  workspace (CodeMirror 6) ships behind the `docs-workbench.editor-enabled`
  localStorage flag (off by default; toggle via the command palette). Phase 4
  added an exact/regex line-search mode (`GET /api/search?mode=exact|regex` via
  `apps/api/docs_workbench_api/rg_search.py`, FTS5 stays the ranked default,
  501 when `rg` is absent, Ranked|Exact|Regex chip in Search) and the `dw` CLI
  (`apps/cli/`, dependency-free, API-only). Phase 5 **Stage A closed
  (2026-06-13)**: Electron dev shell in `apps/desktop/` (`main.cjs` +
  `preload.cjs`) that owns the backend lifecycle (free port → `uv run uvicorn` →
  gate the window on `/api/health` → kill the child on quit, no orphan), serves
  the renderer from the Vite dev server with a preload-injected absolute API base
  URL (`window.__DOCS_WORKBENCH__`), a native folder picker (web keeps
  `folder_picker.py`), window-state persistence, a `docsworkbench://` stub, and
  registry-driven menu accelerators; `just desktop`/`desktop-build`. Browser flow
  unchanged. Status and handoff:
  `ai_docs/_ONGOING/zennotes-evolution/CHECKLIST.md` and `CLOSEOUT-HANDOFF.md`.
  Next: finish Stage A GUI verification (native pick, full read/search/compare/ask
  loop, second-launch focus, crash modal) + real renderer sandbox, then Stage B
  (electron-builder installers + PyInstaller sidecar, parked).
- Known gotcha: file `mtime_ns` is epoch-nanoseconds (~1.8e18), past JS
  `Number.MAX_SAFE_INTEGER`. The web client carries `mtime_ns` /
  `current_mtime_ns` as decimal strings (`parseJsonPreservingMtime` in
  `apps/web/src/lib/api.ts`) and sends `expected_mtime_ns` as a string; any new
  JS caller of `/api/read`, `/api/files/content`, or `/api/files/write` must do
  the same or optimistic-concurrency saves will spuriously 409.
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
- Latest implementation-quality start closeout is
  `ai_docs/closeouts/2026-05-18-implementation-quality-roadmap-start.md`.
- Latest implementation-quality acceptance closeout is
  `ai_docs/closeouts/2026-05-18-implementation-quality-effect-audit.md`.
- Latest implementation-quality audit is
  `ai_docs/refactors/2026-05-18-useeffect-audit-and-provider-migration.md`.
- Previous implementation-quality decomposition closeout is
  `ai_docs/closeouts/2026-05-18-implementation-quality-decomposition-and-typed-client.md`.
- Latest docs/process closeout is
  `ai_docs/closeouts/2026-05-18-docs-1-living-state-reset.md`.
- Latest search closeout is
  `ai_docs/closeouts/2026-05-18-search-pagination.md`.
- Previous search closeout is
  `ai_docs/closeouts/2026-05-18-search-3-scope-and-handoff.md`.
- Earlier search closeout is
  `ai_docs/closeouts/2026-05-18-search-2-result-quality.md`.
- Search foundation closeout is
  `ai_docs/closeouts/2026-05-18-search-1-index-foundation.md`.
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
