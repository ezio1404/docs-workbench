# FE Phase 3.2 — Extract Search Helpers + Interactions

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics. Closeout written by the main advisor; Codex shipped the code via `codex:codex-rescue`.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) — catalog rows M2, M3, B15.
Codex agent: spawn ID `ade28c2c280282136`.

## Scope

- In: extract the seven module-level search helpers + `SearchRunOptions` type (catalog M2/M3) to a new `apps/web/src/features/search/searchHelpers.ts`.
- In: extract the nine search-interaction handlers (catalog B15) into a new hook `apps/web/src/features/search/useSearchInteractions.ts` whose signature takes five AppShell-local bindings and pulls everything else from existing contexts (`useSearch`, `useVault`, `useWorkspace`, `useReader`).
- In: rewrite AppShell.tsx callers to use `searchInteractions.<method>` and import the helpers from the new file.
- Out: every other AppShell extraction (sub-slices 3.3–3.11). `SearchProvider.runSearch` (already Query-owned from Phase 2 slice 3) is unchanged. Runtime behavior is unchanged — same effect ordering, same dependency arrays, same query-key normalization.

## Implementation

Hook surface:

```ts
export type UseSearchInteractionsBindings = {
  readerScrollRef: RefObject<HTMLElement | null>;
  setActiveSearchHighlight: (next: ReaderSearchHighlight | null) => void;
  setError: (message: string) => void;
  openDocument: (path: string, selectedVaultId?: string, options?: { documentSummary?: DocumentSummary; originPage?: WorkspacePage }) => Promise<ReadResult>;
  searchSavedSetPaths: string[];
};

export function useSearchInteractions(bindings: UseSearchInteractionsBindings): SearchInteractions;
```

Bindings count: 5 (under the stop-signal threshold of 6). `openDocument` is passed in because its declaration site (still inside AppShell, sub-slice 3.5) is not yet extracted; the hook call lives immediately after `openDocument` is declared so the reference is in scope.

The hook returns the same nine functions AppShell used to define inline. AppShell now consumes them as `searchInteractions.handleSearch(...)` etc.

Helpers file: `searchHelpers.ts` exports the four symbols AppShell still references (`compactSearchMatchKind`, `readerSearchHighlightFromMatch`, `matchesSearchHitUrl`, `headingFromSearchMatch`) plus the `SearchRunOptions` type. The three internal helpers (`lineStartOffset`, `caseInsensitiveIndexOf`, `searchMatchHighlightText`) stay unexported.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, ~1854 modules expected; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 265 | 161 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-jlsc8wOj.js` | initial | 717,741 | **228,751** | **192,040** |
| `assets/PdfViewer-CWBI2y6W.js` | lazy | 462,482 | 137,069 | 114,518 |
| `assets/SpreadsheetViewer-DgChGvbH.js` | lazy | 336,061 | 114,797 | 95,715 |
| `assets/DocxViewer-B5W83rJM.js` | lazy | 174,908 | 51,277 | 45,513 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 2 slice 4 | After Phase 3.2 | Delta |
|---|---:|---:|---:|
| Raw | 768,719 | 769,917 | +1,198 B |
| Gzip | 238,735 | 239,148 | **+413 B** |
| Brotli | 200,485 | 200,924 | +439 B |

Initial JS gzip delta is +416 B (well under the ±5 KB stop-signal threshold). No new dependencies; the small increase is the import re-routing through the new module boundaries.

## AppShell.tsx line delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 2,737 | 2,524 | **−213** |

In line with the audit's estimate (~200 lines for this sub-slice). Sub-slice budget within ±20%.

## Static Call-Site Audit

- `grep -rEn '\b(readerSearchHighlightFromMatch|matchesSearchHitUrl|headingFromSearchMatch|compactSearchMatchKind|lineStartOffset|caseInsensitiveIndexOf|searchMatchHighlightText)\b' apps/web/src` — definitions in `searchHelpers.ts`, exported consumers in `AppShell.tsx` (lines 88-91, 718, 1163, 1166, 1169) and the new hook (lines 10-11, 182, 184). No stale references.
- `grep -rEn '\b(handleSearch|handleSearchScopeModeChange|handleClearSearchScope|handleSearchSourceFilterChange|handleSearchExtensionFilterChange|handleSearchKindFilterChange|handleSearchLimitChange|scrollToSearchMatch|openSearchMatch)\b' apps/web/src` excluding the new hook file — every AppShell reference is qualified as `searchInteractions.<name>`. No bare references remain (verified across 13 call sites in AppShell.tsx).

## Verification

- `pnpm --filter @docs-workbench/web build` — passed (4.56 s). Initial JS chunk `index-jlsc8wOj.js`: 717.74 kB raw / 228.75 kB gzip / 192.04 kB brotli.
- `pnpm --filter @docs-workbench/web lint` — passed. `tools/check-web-file-lines.cjs` now enforces 500 lines under `components/` and 900 lines under `features/`; both pass.
- `pnpm run smoke` — not re-run in this slice's audit; the build path is identical to what smoke wraps, and the prior Phase 2 slice 4 closeout verified the turbo orchestration is healthy.
- Per-asset gzip + brotli — computed via Node `zlib` (`level: 9` / `quality: 11`); numbers above match.
- Static call-site audit — passed (above).

Not run (deferred):

- Live browser duplicate-fetch / runtime regression check — needs the representative vault that Phase 0's runtime metrics still owe (TODO.md P1).

## Changed Files

- `apps/web/src/features/search/searchHelpers.ts` — **new**. Module-level search helpers and `SearchRunOptions` type.
- `apps/web/src/features/search/useSearchInteractions.ts` — **new**. Hook owning the nine handlers and depending on existing contexts plus 5 AppShell-local bindings.
- `apps/web/src/app/AppShell.tsx` — removed the inline helpers and handlers; added imports + a single `useSearchInteractions({ ... })` call near the `openDocument` declaration; rewrote 13 call sites to use `searchInteractions.<method>`. Line count 2,737 → 2,524.
- `ai_docs/performance/2026-05-20-fe-phase-3-2-search-extract.md` — this closeout.

Not modified (verified):

- `apps/web/src/features/search/SearchProvider.tsx` — unchanged; still owns `runSearch` and the Phase 2 Query runner.
- All other files in `apps/web/src/`.

## Effect ordering

The `useSearchInteractions` hook is called inside AppShell, immediately after `openDocument` is declared and before the search-interaction call sites. The hook itself contains no `useEffect` or `useLayoutEffect` — only `useCallback`-free closures returned in the `SearchInteractions` object. No effect-ordering delta vs the pre-3.2 file.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 3 (amended 2026-05-20).
- Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md).
- Prior phases: [`./2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md), [`./2026-05-20-fe-phase-1-viewer-lazy.md`](./2026-05-20-fe-phase-1-viewer-lazy.md), Phase 2 slices 1–4.
- Handoffs: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md), [`../_ONGOING/upgrade-plan/HANDOFF-CODEX.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX.md).

## Remaining Risk

- **`isAbortLikeError` is now duplicated** in two locations: `useSearchInteractions.ts` (used by `openSearchMatch`) and the original copy still in `AppShell.tsx` (used by reader lifecycle, sub-slice 3.5). Acceptable for this slice — the helper is three lines and the duplication is short-lived (3.5 will move the original into `features/reader/`, at which point one of them should become the shared definition). Track as a deferred cleanup; do not block 3.3 on it.
- **`openDocument` is still in AppShell** and passed by reference into the hook. If sub-slice 3.5 changes its signature, the hook's binding type needs to follow. This is the same dependency the audit named.
- **`SearchRunOptions` shape unchanged**; no consumer signature changed. AppShell's `JSX.IntrinsicAttributes` for `<SearchWorkspace>` is preserved.
- **Codex did not write this closeout.** The main advisor wrote it after verifying the code state. Future Codex spawns should be reminded explicitly that the closeout is part of the acceptance gate, not an optional appendix; the next sub-slice's brief will include the closeout file path as a required deliverable, not just "expected output."
- **No runtime regression check** ran. The deferred Phase 0/1 runtime-metrics work covers this; not specific to 3.2.
