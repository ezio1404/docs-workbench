# FE Phase 3.10 - Lazy-Wrap Workspace Pages

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static chunk audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - render row R6.
Precedent: [`./2026-05-20-fe-phase-3-9-command-items-extract.md`](./2026-05-20-fe-phase-3-9-command-items-extract.md).

## Scope

- In: add lazy shells for Reader, Compare, Search, and Ask workspace pages:
  - `apps/web/src/components/ReaderWorkspace.lazy.tsx`
  - `apps/web/src/components/CompareWorkspace.lazy.tsx`
  - `apps/web/src/components/SearchWorkspace.lazy.tsx`
  - `apps/web/src/components/AskWorkspace.lazy.tsx`
- In: switch AppShell's main workspace switch to import the lazy shells.
- In: split `ComparePage` into `apps/web/src/components/compare/ComparePage.tsx` so the eager `ComparePanel` import does not pull the compare workspace page into the initial chunk.
- Out: header JSX extraction, source-column JSX extraction, right-aside JSX extraction, Reader side-panel extraction, Compare bottom-panel extraction, and Phase 4 router work.

## Implementation

New lazy shell surfaces:

```ts
export function ReaderPage(props: ComponentProps<typeof ReaderPageComponent>);
export function ComparePage(props: ComponentProps<typeof ComparePageComponent>);
export function SearchWorkspace(props: ComponentProps<typeof SearchWorkspaceComponent>);
export function AskWorkspace();
```

Each shell wraps a named export in `React.lazy()` plus a small `Suspense` fallback. AppShell still switches on `activePage`; Phase 4 can later replace that switch with route outlets.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1877 modules transformed; build passed). `pnpm run smoke` rebuilt the same asset set.

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 160 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-CBvDYSJg.js` | initial | 622,651 | **198,740** | **167,530** |
| `assets/SearchWorkspace-BgMyOyYH.js` | lazy workspace | 8,505 | 2,791 | 2,501 |
| `assets/ComparePage-1UW4i7U8.js` | lazy workspace | 8,679 | 2,714 | 2,411 |
| `assets/ReaderPage-CWKtVb5f.js` | lazy workspace | 22,451 | 7,243 | 6,471 |
| `assets/AskWorkspace-49aaKgr8.js` | lazy workspace | 66,278 | 23,203 | 20,802 |
| `assets/PdfViewer-DuMclMD8.js` | lazy viewer | 462,522 | 137,091 | 114,376 |
| `assets/SpreadsheetViewer-3VvmfHou.js` | lazy viewer | 336,100 | 114,820 | 95,793 |
| `assets/DocxViewer-oRTcz6Ek.js` | lazy viewer | 174,947 | 51,304 | 45,546 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.9 | After Phase 3.10 | Delta |
|---|---:|---:|---:|
| Raw | 777,874 | 674,827 | **-103,047 B** |
| Gzip | 241,287 | 209,140 | **-32,147 B** |
| Brotli | 202,563 | 176,413 | **-26,150 B** |

Initial JS gzip delta vs Phase 3.9 baseline (`230,890 B`) is -32,150 B.

Node zlib output:

```text
assets/AskWorkspace-49aaKgr8.js raw=66278 gz=23203 br=20802
assets/ComparePage-1UW4i7U8.js raw=8679 gz=2714 br=2411
assets/DocxViewer-oRTcz6Ek.js raw=174947 gz=51304 br=45546
assets/PdfViewer-DuMclMD8.js raw=462522 gz=137091 br=114376
assets/ReaderPage-CWKtVb5f.js raw=22451 gz=7243 br=6471
assets/SearchWorkspace-BgMyOyYH.js raw=8505 gz=2791 br=2501
assets/SpreadsheetViewer-3VvmfHou.js raw=336100 gz=114820 br=95793
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-CBvDYSJg.js raw=622651 gz=198740 br=167530
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=268 br=160
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 1,084 | 1,081 | **-3** |

Phase 3.10 was expected to be near-zero AppShell line delta; the value is from import reshaping only.

## Static Chunk Audit Results

Command:

```bash
find apps/web/dist/assets -maxdepth 1 -type f \( -name '*ReaderPage*.js' -o -name '*ComparePage*.js' -o -name '*SearchWorkspace*.js' -o -name '*AskWorkspace*.js' \) -printf '%f\n' | sort
```

Output:

```text
AskWorkspace-49aaKgr8.js
ComparePage-1UW4i7U8.js
ReaderPage-CWKtVb5f.js
SearchWorkspace-BgMyOyYH.js
```

Command:

```bash
rg -n "from \"@/components/(ReaderWorkspace|CompareWorkspace|SearchWorkspace|AskWorkspace)\"|from \"@/components/(ReaderWorkspace|CompareWorkspace|SearchWorkspace|AskWorkspace)\.lazy\"" apps/web/src/app/AppShell.tsx apps/web/src/components/*.lazy.tsx
```

Output confirms AppShell imports the four lazy workspace shells. The remaining eager `CompareWorkspace` import is `ComparePanel` only; `ComparePage` now lives in `components/compare/ComparePage.tsx`.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx apps/web/src/components/AskWorkspace.lazy.tsx apps/web/src/components/CompareWorkspace.lazy.tsx apps/web/src/components/ReaderWorkspace.lazy.tsx apps/web/src/components/SearchWorkspace.lazy.tsx apps/web/src/components/compare/ComparePage.tsx apps/web/src/components/CompareWorkspace.tsx` - AppShell is 1,081 lines; new files remain under caps.
- Static chunk audit commands above - passed.
- `git diff --check -- ...` for the Phase 3.10 code files - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - imports lazy workspace shells and direct Reader side-panel modules.
- `apps/web/src/components/ReaderWorkspace.lazy.tsx` - new lazy shell for `ReaderPage`.
- `apps/web/src/components/CompareWorkspace.lazy.tsx` - new lazy shell for `ComparePage`.
- `apps/web/src/components/SearchWorkspace.lazy.tsx` - new lazy shell for `SearchWorkspace`.
- `apps/web/src/components/AskWorkspace.lazy.tsx` - new lazy shell for `AskWorkspace`.
- `apps/web/src/components/compare/ComparePage.tsx` - extracted compare workspace page for a real lazy chunk.
- `apps/web/src/components/CompareWorkspace.tsx` - now keeps the eager `ComparePanel` side-panel component only.
- `ai_docs/performance/2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md` - this closeout.

## Effect Ordering

No effects moved in this slice. The active-page switch order is unchanged, and each lazy shell only defers component loading behind `React.Suspense`.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) row R6.

## Remaining Risk

- Runtime workspace switching was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- AppShell still owns header, source-column, right-aside, and compare bottom-panel JSX. Those are intentionally left to Phase 3.11 final compaction.
