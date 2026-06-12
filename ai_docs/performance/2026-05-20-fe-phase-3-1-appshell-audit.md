# FE Phase 3.1 — AppShell.tsx Audit + Sub-Slice Plan

Date: 2026-05-20 (Asia/Manila)
Status: Audit only. No code change. Output is the sub-slice carve-out that 3.2 … 3.11 follow.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 3.
Companion handoffs: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md), [`../_ONGOING/upgrade-plan/HANDOFF-CODEX.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX.md).

## File under audit

`apps/web/src/app/AppShell.tsx` — **2,737 lines** after Phase 2 (`wc -l`).
- Lines 1–255: module imports + pure helpers + constants.
- Lines 256–2022: AppShell function body (state, refs, hooks, memos, effects, handlers) — **1,767 lines of body logic**.
- Lines 2023–2737: render JSX — **715 lines**.

Target per FE-PLAN §3 Phase 3: **≤ 200 lines, ideally ≤ 150**. That's roughly a 93% reduction; ~2,540 lines must move.

## Responsibility catalog (with line ranges in current file)

Each row names a coherent chunk that can move to a single destination. Line ranges are inclusive.

### Module-level (lines 1–255)

| # | Symbol(s) | Lines | Destination | Notes |
|---|---|---:|---|---|
| M1 | `quickAccessLabel`, `absoluteVaultPath`, `uniquePaths` | 121–142 | `lib/workbench.ts` (already a shared helpers module) | Pure helpers, already imported broadly. |
| M2 | Search helpers: `compactSearchMatchKind`, `lineStartOffset`, `caseInsensitiveIndexOf`, `searchMatchHighlightText`, `readerSearchHighlightFromMatch`, `matchesSearchHitUrl`, `headingFromSearchMatch` | 144–225 | `features/search/searchHelpers.ts` (new) | Used by `openSearchMatch` and `scrollToSearchMatch`; move together. |
| M3 | `SearchRunOptions` type | 227–239 | `features/search/searchHelpers.ts` (new) | Co-located with the runner consumers. |
| M4 | `staleRequestError`, `isAbortLikeError` | 241–247 | `features/reader/readerErrors.ts` (new) | Used by the reader-open lifecycle. |
| M5 | Constants: `ACTIVE_READER_REQUEST_REFERRER`, `ACTIVE_READER_REFERRER`, `READER_TAB_REFERRER_PREFIX`, `COMPARE_PANE_REFERRER_PREFIX`, `VISIBLE_LIBRARY_PREFETCH_LIMIT`, `IDLE_PREFETCH_DELAY_MS` | 249–254 | `features/reader/readerConstants.ts` (new) or extend `features/reader-cache/` | Reader-prefetch related. |

### Body (lines 256–2022)

| # | Symbol(s) / responsibility | Lines | Destination | Notes |
|---|---|---:|---|---|
| B1 | Provider-hook consumption (useVault/useCompare/useSearch/useTheme/useReader/useMarks/useWorkspace/useReaderResourceCache/useCommandPalette) | 263–387 | **stay** in AppShell | Surface of context dependencies; cannot move out without changing component boundary. |
| B2 | Local UI state + refs (`error`, `sourceColumnMode`, `selectedSourceFilters`, `pendingReaderPath`, `activeSearchHighlight`, `imageLightbox`, `imageZoom`, scroll refs, request refs) | 257–264, 388–435 | mostly **stay**; refs related to reader scroll move to B7 | These are AppShell-scoped; only refs about reader scroll migrate. |
| B3 | Reader cache referrer scopes: `activeReaderReferrers`, `readerTabReferrers`, `comparePaneReferrers` memos + 3 effects | 436–477 | `features/reader-cache/readerReferrers.ts` (new hook `useReaderReferrers`) | Pure subscription to reader-cache; pull together. |
| B4 | Image lightbox keyboard handler effect | 479–494 | `features/workspace/useImageLightbox.ts` (new) or co-locate inside `components/ImageLightbox.tsx` | UI-local but uses `imageLightbox` state declared at top. |
| B5 | Source filtering + tree memos: `sources`, `selectedSourceSet`, `visibleSources`, `treesBySource`, source-set sync effect, `documentsBySource`, `compareDocumentsBySource`, `compareSources`, `documentsByPath`, `readerLibraryCount`, `assetsByPath`, `activeMarkdownContext`, `activeReadingOrder`, `readerPagination`, change-file invalidation effect | 506–597 | `features/workspace/useScannedVaultDerivations.ts` (new hook) | A pure derivation layer over `scanResult`. Pull out as a single hook. |
| B6 | Reader prefetch: `prefetchDocument` callback, `visibleLibraryPrefetchPaths`, `paginationPrefetchPaths`, pause effect, three prefetch effects | 599–648 | `features/reader/useReaderPrefetch.ts` (new hook) | Already feature-flagged reader concern. |
| B7 | Reader scroll lifecycle: `updateActiveHeadingFromScroll`, `scheduleActiveHeadingUpdate`, `handleReaderScroll`, `useLayoutEffect` for active document scroll, tab `scrollIntoView` effect | 848–929 | `features/reader/useReaderScroll.ts` (new hook) | Pulls `readerScrollRef`, `readerTabsRef`, `scrollFrame`, `pendingHeadingScrollRef`. |
| B8 | Compare derivations + refresh: `selectedCompareDocs`, `searchSavedSetPaths`, `compareStatus`, the refresh-on-scan effect | 650–668, 931–941 | `features/compare/useCompareDerivations.ts` (new) or extend `CompareProvider` | Pure derivations from current selection + scan. |
| B9 | AI workspace assembly + ask effects: `activeHeading`, `aiMode`, `aiBaseIncludedPaths`, `aiIncludedPaths`, `aiReady`, `aiReaderPath`, `aiContextFolder`, `aiContextLabel`, `aiWorkspace` memo, two ask-related effects | 669–754 | `features/ai/useAiWorkspaceBinding.ts` (new) | Consumed only as `aiWorkspace` prop to `<AIChatProvider>`. |
| B10 | Workspace snapshot + persistence: `treeFolderKeys`, `workspaceSnapshot`, `useWorkspacePersistence` call | 756–801 | `features/persistence/useWorkspaceSnapshot.ts` (new) | Self-contained; `useWorkspacePersistence` already exists in features. |
| B11 | URL sync: `urlSyncState` memo + `useUrlSync` | 803–846 | `features/url-state/useAppShellUrlSync.ts` (new) or extend `useUrlSync` | Keeps the same useUrlSync; just pulls the assembly out. |
| B12 | Reader-open lifecycle: `openDocument` (87 lines) + `openReaderTab`, `closeReaderTab`, `closeAllReaderTabs` | 943–1082 | `features/reader/useReaderLifecycle.ts` (new) | Largest single move. Touches reader cache, marks, AppShell state via callbacks. |
| B13 | Scan/restore: `handleScan` (193 lines, the second-largest single block) | 1083–1276 | `features/vault/useScanRestore.ts` (new) | Heavy fan-out into reader/compare/workspace/marks state. Pass collaborators as bindings. |
| B14 | Vault actions: `handleRemoveValidPath`, `handleOpenFolder`, `handleRevealDocument`, `handleOpenFile`, `handleRefreshChangedFiles`, `handlePickFolder` | 1277–1342 | `features/vault/useVaultActions.ts` (new) | Lightweight async wrappers; trivial extraction. |
| B15 | Search interactions: `handleSearch` + 5 filter handlers + `scrollToSearchMatch` + `openSearchMatch` | 1343–1464 | `features/search/useSearchInteractions.ts` (new) | `runSearch` is already in `SearchProvider`; this layer owns the UI-side options + the reader-open path. |
| B16 | Compare interactions: `handleCompare`, `updateCompareFile`, `handleCompareSameFilename`, `startCompareFromReader`, `collapseAllFolders` | 1466–1536 | `features/compare/useCompareInteractions.ts` (new) | `collapseAllFolders` is a thin tree helper — co-locate in `features/workspace/`. |
| B17 | Mark navigation: `scrollToHeading`, `focusReaderMark`, `focusReaderCard`, `scrollToAnnotation`, `scrollToBookmark`, plus the 4 URL-driven mark effects, plus `openAndScrollToAnnotation`, `openAndScrollToBookmark` | 1538–1690 | `features/marks/useMarkNavigation.ts` (new) | Reader scroll + marks coupling. |
| B18 | Workspace handoffs: `handoffReaderToSearch`, `handoffReaderToAsk` | 1692–1748 | extend `features/workspace/handoffs.ts` (already exists) | Two pure-ish functions; move as hook returning two callbacks. |
| B19 | Marks CRUD: `saveAnnotationFromSelection`, `saveBookmarkFromSelection`, `handleSaveAnnotation`, `handleSaveBookmark`, `handleToggleAnnotationResolved`, `handleDeleteAnnotation`, `handleUpdateBookmark`, `handleDeleteBookmark` | 1749–1879 | `features/marks/useMarksActions.ts` (new) | All write paths against `lib/api.ts` annotation/bookmark fetchers. |
| B20 | Misc UI helpers: `scrollSavedPathTabs`, `openMarkdownLink`, `handleMarkdownClick` | 1880–1938 | `scrollSavedPathTabs` stays inline (DOM ref only); `openMarkdownLink` + `handleMarkdownClick` move to `features/reader/markdownClick.ts` | Markdown click is reader-scoped; saved-paths scroll is shell-chrome. |
| B21 | `headerFolderTarget` + `commandItems` | 1940–2022 | `commandItems` to `features/command-palette/useCommandItems.ts` (new); `headerFolderTarget` stays | Command palette factory takes the same bindings as today. |

### Render JSX (lines 2023–2737)

| # | Block | Lines (approx) | Destination |
|---|---|---:|---|
| R1 | `<AIChatProvider workspace={aiWorkspace}>` wrap + outer grid | 2024–2025 | stay |
| R2 | `<CommandPalette>` mount | 2026–2032 | stay |
| R3 | Header chrome (scan input + buttons + theme + refresh + AI trigger) | 2033–2300 (approx) | extract `components/AppShellHeader.tsx` (new) — under the 500-line cap |
| R4 | Saved-paths tabs + workspace tabs (Reader/Compare/Search/Ask) | 2301–2430 (approx) | extract `components/WorkspacePageTabs.tsx` (new) or fold into header |
| R5 | Left aside (document tree) | 2300s–2440 (approx) | extract `components/AppShellSourceColumn.tsx` (new) |
| R6 | Main switch over `activePage` → `<ReaderPage>` / `<ComparePage>` / `<SearchWorkspace>` / `<AskWorkspace>` | 2432–2535 | stay (becomes the lazy-switch in 3.11), but the four child components get lazy shells |
| R7 | Right aside (outline / annotations / bookmarks / library) | 2538–2680 (approx) | extract `components/ReaderSidePanel.tsx` (new) |
| R8 | Compare bottom panel | 2640–2720 (approx) | move into `ComparePage` itself or extract `components/CompareBottomPanel.tsx` |
| R9 | `<AIChatDrawerHost>` + `<ImageLightbox>` | 2725–2730 | stay |

## Sub-slice plan

Each sub-slice exits when (a) `pnpm --filter @docs-workbench/web build` succeeds, (b) `pnpm --filter @docs-workbench/web lint` passes, (c) the named line-delta on AppShell.tsx lands, (d) no production runtime behavior change is intentional. Closeouts under `ai_docs/performance/2026-05-20-fe-phase-3-<N>-<short-title>.md`.

| Slice | Title | Scope (catalog rows) | Estimated lines removed from AppShell.tsx | Destination summary |
|---|---|---|---:|---|
| **3.1** | Audit + sub-slice plan (this doc) | — | 0 | This file. |
| **3.2** | Extract search helpers + interactions | M2, M3, B15 | ~200 | `features/search/searchHelpers.ts` + `features/search/useSearchInteractions.ts` |
| **3.3** | Extract compare derivations + interactions | B8, B16 | ~120 | `features/compare/useCompareDerivations.ts` + `features/compare/useCompareInteractions.ts` |
| **3.4** | Extract reader-cache referrers + reader prefetch + reader scroll | M5, B3, B6, B7 | ~300 | `features/reader-cache/useReaderReferrers.ts`, `features/reader/useReaderPrefetch.ts`, `features/reader/useReaderScroll.ts`, `features/reader/readerConstants.ts` |
| **3.5** | Extract reader-open lifecycle (`openDocument` + tab open/close) | M4, B12 | ~280 | `features/reader/useReaderLifecycle.ts`, `features/reader/readerErrors.ts` |
| **3.6** | Extract scan/restore + vault actions | B13, B14 | ~270 | `features/vault/useScanRestore.ts` + `features/vault/useVaultActions.ts` |
| **3.7** | Extract marks (navigation + CRUD + URL-driven mark effects) | B17, B19 | ~280 | `features/marks/useMarkNavigation.ts` + `features/marks/useMarksActions.ts` |
| **3.8** | Extract workspace handoffs + AI workspace binding + image lightbox + workspace derivations + persistence + URL sync assembly | B4, B5, B9, B10, B11, B18, B20 | ~280 | `features/workspace/useScannedVaultDerivations.ts`, `features/ai/useAiWorkspaceBinding.ts`, `features/workspace/useImageLightbox.ts`, `features/persistence/useWorkspaceSnapshot.ts`, `features/url-state/useAppShellUrlSync.ts`, extension of `features/workspace/handoffs.ts`, `features/reader/markdownClick.ts` |
| **3.9** | Extract command-palette items factory | B21 | ~70 | `features/command-palette/useCommandItems.ts` |
| **3.10** | Lazy-wrap the four workspaces | R6 (consumer change) | ~0 lines in AppShell, but bundle-byte gate target: four new chunks emitted by the build | `components/{ReaderWorkspace,CompareWorkspace,SearchWorkspace,AskWorkspace}.lazy.tsx` (new), mirroring Phase 1 viewer pattern |
| **3.11** | Extract header / source column / right aside / final compaction | R3, R4, R5, R7, R8 | ~600 | `components/AppShellHeader.tsx`, `components/AppShellSourceColumn.tsx`, `components/WorkspacePageTabs.tsx`, `components/ReaderSidePanel.tsx`, `components/CompareBottomPanel.tsx`. AppShell becomes ≤ 200 lines. |

**Estimated cumulative line delta:** −2,400 lines from AppShell across 3.2–3.11. Target final state ≤ 200 lines is reachable; the precise number depends on how much glue (prop wiring) the hooks need.

**Order rationale:**
- 3.2–3.9 are pure body-extractions; each is independent and lands without changing render JSX.
- 3.10 changes consumer wiring (lazy shells) but no logic.
- 3.11 attacks the 715-line render JSX last, after the body is small enough that the file's natural structure shows.

## Plan amendments to surface to the user

Two items in FE-PLAN §3 Phase 3 don't fit the current state and need a decision before code lands:

### Amendment A — `features/` line cap

FE-PLAN §3 Phase 3 step 5 says "the new AppShell.tsx should be under 200 lines, ideally under 150." That stays. But `tools/check-web-file-lines.cjs` enforces the 500-line cap only on `apps/web/src/components/`. Phase 2 already left `apps/web/src/features/ai/AIChatProvider.tsx` at 510 lines (provider grew when sessions migrated to Query). Phase 3 extractions will land more body in `features/` providers and hooks. Some of those will plausibly exceed 500 lines too (the reader-open lifecycle alone is ~280 lines, plus prefetch + scroll + referrers gives ~580 if combined).

Options:
- **A1 — Extend the cap to `features/` at 500 lines.** Forces every extraction to split into multiple files. More files, more imports, more aggressive separation. Pushes the architecture toward "one concern per hook file."
- **A2 — Extend the cap to `features/` at 800 lines.** Keeps the line-budget discipline while accepting that providers + lifecycle hooks naturally cluster. Easier landing for 3.4 and 3.5.
- **A3 — Keep the cap as-is (components/ only).** Phase 3 lands with `features/` untouched by the cap. Lower friction, but no line budget on the new files; review-only.

Recommended: **A2 (800 lines on `features/`)** — keeps a real budget without forcing artificial splits during a structural refactor.

### Amendment B — `<Outlet />` vs lazy-switch

FE-PLAN §3 Phase 3 step 2 says "reduce to: top chrome, providers (Theme, Vault, AIChat, ReaderResourceCache, QueryClient), `<Outlet />` placeholder for routes (Phase 4), and global modals/drawers." But Phase 4 (TanStack Router) is blocked on the deferred runtime metrics. Without the router, there is no `<Outlet />` to mount; the four workspaces are switched by `activePage` today.

Options:
- **B1 — Use `<Outlet />` placeholder anyway.** Pull in TanStack Router for layout only without route definitions. Doesn't match Phase 4's intent and adds a router dep without the router work; reject.
- **B2 — Lazy-switch over `activePage` (Phase 1 pattern).** Workspaces become `React.lazy()` shells; AppShell renders `{activePage === "reader" ? <ReaderWorkspaceLazy /> : ...}`. This is what 3.10 does. When Phase 4 lands, the switch is replaced by `<Outlet />` and the lazy shells become route components.
- **B3 — Inline workspaces, no lazy.** Smallest change but doesn't split workspace code out of the initial chunk; loses one of Phase 3's two benefits.

Recommended: **B2 (lazy-switch)** — gives the bundle-byte benefit now, and the migration to `<Outlet />` in Phase 4 is mechanical.

## Acceptance gates per sub-slice

For each 3.X (X ≥ 2):

1. `pnpm --filter @docs-workbench/web build` succeeds.
2. `pnpm --filter @docs-workbench/web lint` passes (line cap + tsc).
3. `pnpm run smoke` passes.
4. AppShell.tsx line count drops by approximately the estimated amount (±20%).
5. No runtime behavior change is intentional. If a refactor changes effect ordering, the closeout calls it out.
6. Closeout written under `ai_docs/performance/2026-05-20-fe-phase-3-<N>-<short-title>.md`.

The Phase 3 overall gate (FE-PLAN §3 Phase 3):
- ✓ AppShell.tsx ≤ 200 lines — cleared by 3.11.
- ✓ Bundle visualizer shows AppShell's chunk no longer contains the four workspaces transitively — cleared by 3.10.
- ⚠ Manual smoke: open `/reader`, switch to compare, search, ask — runtime check; deferred along with the Phase 0 runtime metrics (no representative vault).

## Delegation plan

This audit (3.1) is by the main advisor (this session). Each subsequent sub-slice is delegated to a Codex spawn through `codex:codex-rescue`. Per Codex's prompt conventions and the advisor's guidance:

- Each spawn is fresh; no shared context with prior spawns. Brief each with:
  - Pointer to this audit and to `HANDOFF-CODEX.md`.
  - The exact catalog rows in scope for that sub-slice.
  - The exact destination files.
  - The acceptance gate for that sub-slice.
  - The "do not" constraints from `HANDOFF-CODEX.md`.
- The main advisor reviews each Codex result before queuing the next sub-slice. Failed acceptance gate → diagnose + re-brief.
- Sub-slices 3.2–3.9 can land in any order in principle, but the recommended order is the table above (search/compare/reader-cache/reader-open/scan/marks/misc/command palette) because earlier slices reduce noise for later reviews.
- 3.10 and 3.11 land last in that order.

## Files referenced (no edits in this slice)

- `apps/web/src/app/AppShell.tsx` — the file under audit.
- `apps/web/src/features/{ai,command-palette,compare,marks,persistence,reader,reader-cache,search,theme,url-state,vault,workspace}/` — destination feature folders. Each already exists.
- `apps/web/src/components/{ReaderWorkspace,CompareWorkspace,SearchWorkspace,AskWorkspace}.tsx` — current workspace components. Will get `.lazy.tsx` shells in 3.10.
- `tools/check-web-file-lines.cjs` — line cap tool; subject to Amendment A.

## Source of truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 3.
- Prior phases: [`./2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md), [`./2026-05-20-fe-phase-1-viewer-lazy.md`](./2026-05-20-fe-phase-1-viewer-lazy.md), [`./2026-05-20-fe-phase-2-tanstack-agents-slice.md`](./2026-05-20-fe-phase-2-tanstack-agents-slice.md), [`./2026-05-20-fe-phase-2-ai-sessions-slice.md`](./2026-05-20-fe-phase-2-ai-sessions-slice.md), [`./2026-05-20-fe-phase-2-search-slice.md`](./2026-05-20-fe-phase-2-search-slice.md), [`./2026-05-20-fe-phase-2-scan-slice.md`](./2026-05-20-fe-phase-2-scan-slice.md).

## Remaining risk

- **Reader-open lifecycle (B12) is the most-coupled extraction.** It depends on reader-cache, marks state, workspace state, and the local `readDocumentRequestRef` ref. Bind these explicitly through the hook signature rather than reaching across closures. Sub-slice 3.5 must call it out.
- **Effect ordering across providers.** Several useEffects today fire in declaration order inside AppShell. After extraction, the order is determined by which hook is invoked first. Each sub-slice should diff the effect order vs the original and document any change.
- **Hook re-renders.** Each new hook introduces a new render-input dependency surface; an over-broad memo key can cause cascading re-renders. Each sub-slice should preserve the existing memo dependency arrays unless explicitly amending them.
- **Cannot runtime-verify** without a representative vault. Each sub-slice's gate is build + lint + bundle bytes, not user-level behavior. The Phase 3 overall runtime gate remains deferred along with Phase 0/1.
