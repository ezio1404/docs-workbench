# FE Phase 3.9 - Extract Command Palette Items Factory

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog row B21.
Precedent: [`./2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md`](./2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md).

## Scope

- In: extract AppShell command-palette item construction to `apps/web/src/features/command-palette/useCommandItems.ts`.
- In: keep command item labels, disabled states, pinned/recent/headings item generation, and command `run` handlers equivalent to the inline AppShell array.
- In: keep `headerFolderTarget` in `AppShell.tsx` for header chrome, while the command-items hook computes its own folder target from Vault state.
- Out: command-palette UI component changes, header JSX extraction, source-column JSX extraction, right-aside JSX extraction, lazy workspace wrappers, and Phase 4 router work.

## Implementation

New hook surface:

```ts
export function useCommandItems(bindings: {
  ai: {
    aiIncludedPaths: string[];
    aiReady: boolean;
  };
  compare: Pick<CompareInteractions, "startCompareFromReader">;
  documentsByPath: Record<string, DocumentSummary>;
  reader: Pick<ReaderLifecycle, "openReaderTab"> & Pick<MarkNavigation, "scrollToHeading">;
  search: Pick<SearchInteractions, "handleSearch">;
  vault: Pick<VaultActions, "handleOpenFile" | "handleOpenFolder"> & {
    handleScan: HandleScan;
  };
}): CommandPaletteItem[];
```

The hook consumes existing Vault, Search, Theme, Workspace, and Reader providers directly for command state. AppShell still passes action callbacks owned by extracted hooks, plus `documentsByPath` from the scanned-vault derivation layer.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1873 modules transformed; build passed). `pnpm run smoke` rebuilt the same asset set.

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 265 | 175 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-DMVhocvt.js` | initial | 725,698 | **230,890** | **193,665** |
| `assets/PdfViewer-Ce2LX-oE.js` | lazy | 462,482 | 137,069 | 114,491 |
| `assets/SpreadsheetViewer-BDkrVJWc.js` | lazy | 336,061 | 114,797 | 95,723 |
| `assets/DocxViewer-B_Ima3Jh.js` | lazy | 174,908 | 51,277 | 45,490 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.8 | After Phase 3.9 | Delta |
|---|---:|---:|---:|
| Raw | 777,236 | 777,874 | +638 B |
| Gzip | 241,122 | 241,287 | **+165 B** |
| Brotli | 202,345 | 202,563 | +218 B |

Initial JS gzip delta vs Phase 3.8 baseline (`230,723 B`) is +167 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
assets/DocxViewer-B_Ima3Jh.js raw=174908 gz=51277 br=45490
assets/PdfViewer-Ce2LX-oE.js raw=462482 gz=137069 br=114491
assets/SpreadsheetViewer-BDkrVJWc.js raw=336061 gz=114797 br=95723
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-DMVhocvt.js raw=725698 gz=230890 br=193665
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=265 br=175
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 1,150 | 1,084 | **-66** |

This lands within the Phase 3.9 estimate of roughly -70 lines.

## Static Call-Site Audit Results

Command:

```bash
rg -n "const commandItems|useCommandItems|CommandPaletteItem|scan-folder|search-vault|compare-current|ask-ai|open-current-editor|reveal-folder|toggle-theme" apps/web/src/app/AppShell.tsx apps/web/src/features/command-palette/useCommandItems.ts apps/web/src/components/CommandPalette.tsx
```

Output confirms `AppShell.tsx` now has only the `useCommandItems(...)` call site. The command item ids and `CommandPaletteItem` return type live in `features/command-palette/useCommandItems.ts`; the UI component still owns only display and run-on-click behavior.

Command:

```bash
rg -n "use[A-Za-z]+\(\{[^}]*,[^}]*,[^}]*,[^}]*,[^}]*,[^}]*," apps/web/src/app/AppShell.tsx apps/web/src/features/command-palette/useCommandItems.ts
```

Output was empty. The new hook does not trip the six-binding stop-signal pattern.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx apps/web/src/features/command-palette/useCommandItems.ts` - AppShell is 1,084 lines; the new hook is 122 lines.
- Static grep commands above - passed.
- `git diff --check -- apps/web/src/app/AppShell.tsx apps/web/src/features/command-palette/useCommandItems.ts` - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - wires `useCommandItems()` and removes inline command item construction.
- `apps/web/src/features/command-palette/useCommandItems.ts` - new command-palette items factory hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-9-command-items-extract.md` - this closeout.

## Effect Ordering

No effects moved in this slice. The command palette remains mounted in the same AppShell render position, and the new hook only computes the item array.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) row B21.

## Remaining Risk

- Runtime command-palette behavior was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- AppShell still owns lazy workspace wrapping and render JSX extraction. Those are intentionally left to Phase 3.10 and Phase 3.11.
