# FE Phase 3.11 - Final AppShell Compaction

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - render rows R3, R4, R5, R7, R8.
Precedent: [`./2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md`](./2026-05-20-fe-phase-3-10-workspace-lazy-wrap.md).

## Scope

- In: extract AppShell header controls and saved-path tabs:
  - `apps/web/src/components/AppShellHeader.tsx`
  - `apps/web/src/components/WorkspacePageTabs.tsx`
- In: extract the left source column:
  - `apps/web/src/components/AppShellSourceColumn.tsx`
- In: extract the reader side panel and compare side panel wrapper:
  - `apps/web/src/components/ReaderSidePanel.tsx`
  - `apps/web/src/components/CompareBottomPanel.tsx`
- In: finish AppShell compaction with a controller hook and two render routers:
  - `apps/web/src/features/workspace/useAppShellController.ts`
  - `apps/web/src/components/AppShellWorkspaceMain.tsx`
  - `apps/web/src/components/AppShellRightAside.tsx`
- In: update the reader prefetch static policy check so it scans the extracted controller and prefetch hook.
- Out: Phase 4 TanStack Router work, route outlets, runtime metrics capture, and behavior rewrites.

## Implementation

New controller surface:

```ts
export function useAppShellController(initialUrlState: CompactUrlState);
```

The controller keeps the existing provider hook order and returns grouped props for:

- `commandPalette`
- `header`
- `sourceColumn`
- `main`
- `rightAside`
- `imageLightbox`

New render surfaces:

```ts
export function AppShellHeader(props);
export function WorkspacePageTabs(props);
export function AppShellSourceColumn(props);
export function AppShellWorkspaceMain(props);
export function AppShellRightAside(props);
export function ReaderSidePanel(props);
export function CompareBottomPanel(props);
```

`AppShell.tsx` is now a composition shell that wires those groups into the existing providers. The active-page switch remains an `activePage` switch; Phase 4 can replace it with routes later.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1885 modules transformed; build passed). `pnpm run smoke` rebuilt the same asset set.

| File | Role | Raw | Gzip | Brotli |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 160 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,188 | 8,724 |
| `assets/index-C61dJQHX.js` | initial | 626,703 | **199,535** | **168,304** |
| `assets/SearchWorkspace-0llOecU9.js` | lazy workspace | 8,505 | 2,794 | 2,501 |
| `assets/ComparePage-CUrpnO6X.js` | lazy workspace | 8,679 | 2,719 | 2,408 |
| `assets/ReaderPage-CGvqWIfu.js` | lazy workspace | 22,451 | 7,251 | 6,478 |
| `assets/AskWorkspace-BYJ1neth.js` | lazy workspace | 66,278 | 23,226 | 20,788 |
| `assets/PdfViewer-H7QQdW4N.js` | lazy viewer | 462,522 | 137,489 | 114,345 |
| `assets/SpreadsheetViewer-DD99L9N-.js` | lazy viewer | 336,100 | 115,046 | 95,821 |
| `assets/DocxViewer-CdKzR4yk.js` | lazy viewer | 174,947 | 51,459 | 45,462 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | not initial | not initial |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.10 | After Phase 3.11 | Delta |
|---|---:|---:|---:|
| Raw | 674,827 | 678,879 | +4,052 B |
| Gzip | 209,140 | 209,991 | +851 B |
| Brotli | 176,413 | 177,188 | +775 B |

Initial JS gzip delta vs Phase 3.10 (`198,740 B`) is +795 B, below the +5 KB stop signal.

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 1,081 | 29 | **-1,052** |

Related line counts:

```text
apps/web/src/features/workspace/useAppShellController.ts 601
apps/web/src/components/AppShellHeader.tsx 163
apps/web/src/components/WorkspacePageTabs.tsx 186
apps/web/src/components/AppShellSourceColumn.tsx 220
apps/web/src/components/AppShellWorkspaceMain.tsx 86
apps/web/src/components/AppShellRightAside.tsx 140
apps/web/src/components/ReaderSidePanel.tsx 109
apps/web/src/components/CompareBottomPanel.tsx 9
```

All component files remain under the 500-line cap, and the controller hook remains under the 900-line `features/` cap.

## Static Call-Site Audit

Definition audit:

```text
apps/web/src/features/workspace/useAppShellController.ts:35:export function useAppShellController(...)
apps/web/src/components/AppShellHeader.tsx:18:export function AppShellHeader(...)
apps/web/src/components/WorkspacePageTabs.tsx:30:export function WorkspacePageTabs(...)
apps/web/src/components/AppShellSourceColumn.tsx:21:export function AppShellSourceColumn(...)
apps/web/src/components/AppShellWorkspaceMain.tsx:38:export function AppShellWorkspaceMain(...)
apps/web/src/components/AppShellRightAside.tsx:11:export function AppShellRightAside(...)
apps/web/src/components/ReaderSidePanel.tsx:26:export function ReaderSidePanel(...)
apps/web/src/components/CompareBottomPanel.tsx:7:export function CompareBottomPanel(...)
```

AppShell composition audit:

```text
apps/web/src/app/AppShell.tsx:12:  const shell = useAppShellController(initialUrlState);
apps/web/src/app/AppShell.tsx:18:        <AppShellHeader {...shell.header} />
apps/web/src/app/AppShell.tsx:20:          <AppShellSourceColumn {...shell.sourceColumn} />
apps/web/src/app/AppShell.tsx:21:          <AppShellWorkspaceMain {...shell.main} />
apps/web/src/app/AppShell.tsx:22:          <AppShellRightAside {...shell.rightAside} />
```

Reader prefetch policy audit:

```text
apps/web/src/features/reader/useReaderPrefetch.ts:82:"reader-pagination"
apps/web/src/features/reader/useReaderPrefetch.ts:91:"adjacent-reader-tab"
apps/web/src/features/reader/useReaderPrefetch.ts:97:"visible-reader-library"
apps/web/src/features/workspace/useAppShellController.ts:415:"reader-tab-intent"
apps/web/src/features/workspace/useAppShellController.ts:448:"reader-pagination-intent"
apps/web/src/features/workspace/useAppShellController.ts:558:"reader-library-intent"
apps/web/src/features/workspace/useAppShellController.ts:583:"document-tree-intent"
```

`tools/reader-prefetch-policy-check.cjs` now scans `AppShell.tsx`, `useReaderPrefetch.ts`, and `useAppShellController.ts`.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps plus `tsc --noEmit`.
- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `git diff --check -- ...` for the Phase 3.11 code paths - passed.
- `wc -l ...` for AppShell, the controller hook, and extracted components - passed against the phase line-count target.
- Static definition/composition/prefetch greps above - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - reduced to provider/composition shell.
- `apps/web/src/features/workspace/useAppShellController.ts` - new controller hook holding AppShell orchestration and grouped props.
- `apps/web/src/components/AppShellHeader.tsx` - extracted top scan/header controls.
- `apps/web/src/components/WorkspacePageTabs.tsx` - extracted workspace tabs and saved folder strip.
- `apps/web/src/components/AppShellSourceColumn.tsx` - extracted source/tree column.
- `apps/web/src/components/AppShellWorkspaceMain.tsx` - extracted active workspace body switch.
- `apps/web/src/components/AppShellRightAside.tsx` - extracted right-side panel routing.
- `apps/web/src/components/ReaderSidePanel.tsx` - extracted reader outline/annotations/bookmarks/library side panel.
- `apps/web/src/components/CompareBottomPanel.tsx` - extracted compare panel wrapper.
- `tools/reader-prefetch-policy-check.cjs` - updated static scan paths after extraction.
- `ai_docs/performance/2026-05-20-fe-phase-3-11-final-appshell-compaction.md` - this closeout.

## Effect Ordering

Provider hook order was preserved inside `useAppShellController()` by lifting the existing AppShell setup code into the hook before render props are assembled. No provider public surface was renamed, and no route behavior was introduced. The only static-test behavior change is that the reader prefetch policy check now scans the extracted controller/prehook sources instead of assuming all policy tokens remain in `AppShell.tsx`.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Codex handoff: [`../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX-2026-05-20.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) rows R3, R4, R5, R7, R8.

## Remaining Risk

- Runtime workspace switching was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- Phase 4 remains blocked until runtime metrics are captured.
- `useAppShellController.ts` is intentionally orchestration-heavy at 601 lines. It is under the `features/` cap and keeps Phase 3 scoped, but later Phase 4 route work should distribute these grouped props into route-level loaders/outlets where appropriate.
