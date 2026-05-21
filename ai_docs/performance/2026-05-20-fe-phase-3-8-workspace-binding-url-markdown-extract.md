# FE Phase 3.8 - Extract Workspace Binding, URL Sync, And Markdown Clicks

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows B4, B5, B9, B10, B11, B18, and B20.
Precedent: [`./2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md`](./2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md).

Correction, 2026-05-21: the current repo does not contain a standalone
`apps/web/src/features/url-state/useAppShellUrlSync.ts` file. The AppShell URL
sync payload assembly stayed in the shell/controller layer and was later
superseded by the Phase 4.2 route-local URL ownership hooks:
`useReaderUrlOwnership.ts`, `useSearchUrlOwnership.ts`,
`useCompareUrlOwnership.ts`, and `useAskUrlOwnership.ts`. This correction fixes
documentation drift only; do not add `useAppShellUrlSync.ts` to satisfy older
wording.

## Scope

- In: extract scanned-vault derivations, source filtering derivations, tree/document maps, reader pagination, compare derivation inputs, reader-library counts, markdown render context, and changed-file cache invalidation to `apps/web/src/features/workspace/useScannedVaultDerivations.ts`.
- In: extract AI workspace assembly and Ask context sync effects to `apps/web/src/features/ai/useAiWorkspaceBinding.ts`.
- In: extract image lightbox state and keyboard controls to `apps/web/src/features/workspace/useImageLightbox.ts`.
- In: extract workspace snapshot persistence to `apps/web/src/features/persistence/useWorkspaceSnapshot.ts`.
- In: preserve URL sync state assembly in the shell/controller layer so it could be replaced cleanly by Phase 4.2 route-local URL ownership hooks.
- In: move Reader-to-Search and Reader-to-Ask handoffs into `apps/web/src/features/workspace/handoffs.ts`.
- In: extract markdown copy/image/link click handling to `apps/web/src/features/reader/markdownClick.ts`.
- Out: command-palette item construction, lazy workspace wrappers, Reader side-panel JSX extraction, header/source-column JSX extraction, and Phase 4 router work.

## Implementation

New hook surfaces:

```ts
export function useScannedVaultDerivations(bindings: {
  selectedSourceFilters: string[];
  setSelectedSourceFilters: Dispatch<SetStateAction<string[]>>;
});

export function useAiWorkspaceBinding(): {
  activeHeading: Heading | undefined;
  aiIncludedPaths: string[];
  aiReady: boolean;
  aiWorkspace: AIChatWorkspace;
};

export function useImageLightbox(): ImageLightboxControls;

export function useWorkspaceSnapshot(): {
  scheduleSave: (readerScrollOverride?: Record<string, number>) => void;
  setHydrated: (value: boolean) => void;
};

export function useReaderHandoffs(bindings: {
  runSearch: (options?: SearchRunOptions) => Promise<void>;
  setError: (message: string) => void;
});

export function useMarkdownClick(bindings: UseMarkdownClickBindings): MarkdownClickHandler;
```

Each hook consumes existing providers directly where the state already belongs to that provider. AppShell-local DOM refs and shell errors stay explicit bindings.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1872 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 164 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-GtX73zrg.js` | initial | 725,060 | **230,723** | **193,458** |
| `assets/PdfViewer-rAULTCm8.js` | lazy | 462,482 | 137,069 | 114,387 |
| `assets/SpreadsheetViewer-CAEpFb2Z.js` | lazy | 336,061 | 114,797 | 95,841 |
| `assets/DocxViewer-Bu_wpQwm.js` | lazy | 174,908 | 51,278 | 45,486 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.7 | After Phase 3.8 | Delta |
|---|---:|---:|---:|
| Raw | 774,954 | 777,236 | +2,282 B |
| Gzip | 240,682 | 241,122 | **+440 B** |
| Brotli | 201,891 | 202,345 | +454 B |

Initial JS gzip delta vs Phase 3.7 baseline (`230,283 B`) is +440 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
assets/DocxViewer-Bu_wpQwm.js raw=174908 gz=51278 br=45486
assets/PdfViewer-rAULTCm8.js raw=462482 gz=137069 br=114387
assets/SpreadsheetViewer-CAEpFb2Z.js raw=336061 gz=114797 br=95841
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-GtX73zrg.js raw=725060 gz=230723 br=193458
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=267 br=164
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 1,554 | 1,150 | **-404** |

The line drop is larger than the original estimate because this slice owned seven catalog rows, including the pure derivation layer and URL/workspace persistence assembly.

## Static Call-Site Audit Results

Command:

```bash
rg -n "const (sources|selectedSourceSet|visibleSources|treesBySource|documentsBySource|compareDocumentsBySource|compareSources|documentsByPath|readerLibraryCount|assetsByPath|activeMarkdownContext|activeReadingOrder|readerPagination|treeFolderKeys|workspaceSnapshot|handoffReaderToSearch|handoffReaderToAsk|openMarkdownLink|handleMarkdownClick)\b|const \[imageLightbox|const \[imageZoom" apps/web/src/app/AppShell.tsx apps/web/src/features/workspace/useScannedVaultDerivations.ts apps/web/src/features/ai/useAiWorkspaceBinding.ts apps/web/src/features/workspace/useImageLightbox.ts apps/web/src/features/persistence/useWorkspaceSnapshot.ts apps/web/src/features/reader/markdownClick.ts apps/web/src/features/workspace/handoffs.ts
```

Output confirms the extracted definitions now live in the new feature files. AppShell only keeps hook call sites and JSX consumers.

Command:

```bash
rg -n "use[A-Za-z]+\(\{[^}]*,[^}]*,[^}]*,[^}]*,[^}]*,[^}]*," apps/web/src/app/AppShell.tsx apps/web/src/features/workspace/useScannedVaultDerivations.ts apps/web/src/features/ai/useAiWorkspaceBinding.ts apps/web/src/features/workspace/useImageLightbox.ts apps/web/src/features/persistence/useWorkspaceSnapshot.ts apps/web/src/features/reader/markdownClick.ts apps/web/src/features/workspace/handoffs.ts
```

Output was empty. No new 3.8 hook call violates the six-binding stop-signal rule.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx ...` - AppShell is 1,150 lines; new hooks are below the 900-line feature cap.
- Static grep commands above - passed.
- `git diff --check -- ...` - passed for the touched Phase 3.8 files.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - wires the new 3.8 hooks and removes inline derivation, AI workspace, persistence, URL sync, handoff, lightbox, and markdown-click bodies.
- `apps/web/src/features/workspace/useScannedVaultDerivations.ts` - new scanned-vault derivation hook.
- `apps/web/src/features/ai/useAiWorkspaceBinding.ts` - new AI workspace binding hook.
- `apps/web/src/features/workspace/useImageLightbox.ts` - new image lightbox state/keyboard hook.
- `apps/web/src/features/persistence/useWorkspaceSnapshot.ts` - new workspace snapshot persistence hook.
- `apps/web/src/features/workspace/useAppShellController.ts` - later shell/controller home for URL sync payload assembly before Phase 4.2 route-local URL ownership superseded it.
- `apps/web/src/features/reader/markdownClick.ts` - new markdown click hook.
- `apps/web/src/features/workspace/handoffs.ts` - extended with Reader-to-Search and Reader-to-Ask handoff hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-8-workspace-binding-url-markdown-extract.md` - this closeout.

## Effect Ordering

The image lightbox keyboard effect moved into `useImageLightbox()` and remains before scan auto-restore work. Scanned-vault derivation effects, changed-file invalidation, AI subject sync, workspace persistence, AppShell-level URL sync assembly, and markdown-click behavior preserve their original sequence relative to reader prefetch/search/scan wiring. Phase 4.2 later replaced the AppShell-level URL writer with route-local URL ownership hooks. `scrollSavedPathTabs()` intentionally stays inline because it is shell chrome and only depends on `savedPathsRef`.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) rows B4, B5, B9, B10, B11, B18, and B20.

## Remaining Risk

- Runtime handoff, markdown link, image lightbox, URL sync, and persistence behavior was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- AppShell still owns command-palette item construction and render JSX extraction. Those are intentionally left to Phase 3.9 and Phase 3.11.
