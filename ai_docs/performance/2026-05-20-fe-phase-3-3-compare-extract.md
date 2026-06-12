# FE Phase 3.3 - Extract Compare Derivations + Interactions

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows B8 and B16.
Precedent: [`./2026-05-20-fe-phase-3-2-search-extract.md`](./2026-05-20-fe-phase-3-2-search-extract.md).

## Scope

- In: extract compare derivations (`selectedCompareDocs`, `searchSavedSetPaths`, `compareStatus`) and the compare refresh-on-scan effect to `apps/web/src/features/compare/useCompareDerivations.ts`.
- In: extract compare interactions (`handleCompare`, `updateCompareFile`, `handleCompareSameFilename`, `startCompareFromReader`) to `apps/web/src/features/compare/useCompareInteractions.ts`.
- In: rewrite AppShell call sites to use `compareInteractions.<method>`.
- Out: `collapseAllFolders`, scan/restore compare work, compare provider internals, and every other AppShell extraction slice.

## Implementation

Derivations hook surface:

```ts
export type UseCompareDerivationsBindings = {
  compareDocumentsBySource: Record<string, DocumentSummary[]>;
  compareSources: string[];
  documentsByPath: Record<string, DocumentSummary>;
  scanResult: ScanResult | null;
};

export function useCompareDerivations(bindings: UseCompareDerivationsBindings): CompareDerivations;
```

Interactions hook surface:

```ts
export type UseCompareInteractionsBindings = {
  setError: (message: string) => void;
  selectedCompareDocs: DocumentSummary[];
  compareStatus: ReturnType<typeof compareReadiness>;
  compareDocumentsBySource: Record<string, DocumentSummary[]>;
  compareSources: string[];
  documentsByPath: Record<string, DocumentSummary>;
};

export function useCompareInteractions(bindings: UseCompareInteractionsBindings): CompareInteractions;
```

Bindings count: 6, at the stop-signal limit but not beyond it. `CompareProvider.tsx` was not modified.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1856 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-Cj6KKLvW.js` | initial | 718,880 | **229,126** | **192,286** |
| `assets/PdfViewer-aRmaa-Lu.js` | lazy | 462,482 | 137,070 | 114,522 |
| `assets/SpreadsheetViewer-BpQzoEDT.js` | lazy | 336,061 | 114,799 | 95,675 |
| `assets/DocxViewer-rAWfQWTp.js` | lazy | 174,908 | 51,278 | 45,518 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.2 | After Phase 3.3 | Delta |
|---|---:|---:|---:|
| Raw | 769,917 | 771,056 | +1,139 B |
| Gzip | 239,148 | 239,525 | **+377 B** |
| Brotli | 200,924 | 201,172 | +248 B |

Initial JS gzip delta vs Phase 3.2 baseline (`228,751 B`) is +375 B, below the +5 KB stop-signal threshold.

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 2,524 | 2,439 | **-85** |

The line drop is inside the acceptance range for this sub-slice (~80-120 lines from the 2,524-line Phase 3.2 state).

## Static Call-Site Audit

- `grep -rEn '\b(selectedCompareDocs|searchSavedSetPaths|compareStatus)\b' apps/web/src` - definitions now live in `useCompareDerivations.ts`; consumers are AppShell, `useCompareInteractions.ts`, and the existing Phase 3.2 `useSearchInteractions.ts` binding for `searchSavedSetPaths`. No stale AppShell definitions remain.
- `grep -rEn '\b(handleCompare|updateCompareFile|handleCompareSameFilename|startCompareFromReader)\b' apps/web/src` - definitions live in `useCompareInteractions.ts`; AppShell call sites are qualified as `compareInteractions.<name>`. No bare AppShell handler references remain.
- `collapseAllFolders` remains in `apps/web/src/app/AppShell.tsx` (definition + button call site only).

## Verification

- `pnpm --filter @docs-workbench/web build` - passed. Main JS chunk `index-Cj6KKLvW.js`: 718,880 raw / 229,126 gzip / 192,286 brotli by Node zlib.
- `pnpm --filter @docs-workbench/web lint` - passed. `tools/check-web-file-lines.cjs` passed for `components/` <= 500 lines and `features/` <= 900 lines; `tsc --noEmit` passed.
- `pnpm run smoke` - passed. `smoke:prefetch` passed; Turbo reported 4 successful tasks.
- `wc -l apps/web/src/app/AppShell.tsx` - `2439`.
- Node zlib bundle measurement - passed; numbers recorded above.
- Static call-site greps - passed; results summarized above.

Not run:

- Live browser/runtime regression check - still deferred to the representative-vault runtime metrics work from Phase 0/1.

## Changed Files

- `apps/web/src/features/compare/useCompareDerivations.ts` - **new**. Owns compare selection derivations and the refresh-on-scan effect.
- `apps/web/src/features/compare/useCompareInteractions.ts` - **new**. Owns the four compare interaction handlers with six AppShell-local bindings.
- `apps/web/src/app/AppShell.tsx` - removed the inline compare derivations/effect/handlers; added hook imports and `compareInteractions.<method>` call sites.
- `ai_docs/performance/2026-05-20-fe-phase-3-3-compare-extract.md` - this closeout.
- `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` - Phase 3 status row updated to include 3.3 completion.

## Effect Ordering

Specific change: the compare refresh-on-scan effect now registers at the `useCompareDerivations(...)` call site immediately after `documentsByPath`, instead of later after the reader-tab scroll effect. The effect body and dependency array are unchanged:

```ts
[activeDocument, compareDocumentsBySource, compareSources, refreshCompareSelection, resetCompare, scanResult]
```

No new effects were added by `useCompareInteractions`.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md).
- Prior slice: [`./2026-05-20-fe-phase-3-2-search-extract.md`](./2026-05-20-fe-phase-3-2-search-extract.md).
- Handoffs: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md), [`../_ONGOING/upgrade-plan/HANDOFF-CODEX.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX.md).

## Remaining Risk

- The compare refresh effect's registration point moved with the derivation hook, while its dependency array and body stayed identical. Watch for unexpected compare-selection timing issues in the next browser runtime pass.
- `compareSelected` and `compareSiblings` still have imperative call sites in AppShell's scan/restore flow. That belongs to catalog B13 and was intentionally left for a later sub-slice.
- No live browser runtime regression check ran in this slice; the deferred Phase 0/1 runtime-metrics work still covers that gap.
