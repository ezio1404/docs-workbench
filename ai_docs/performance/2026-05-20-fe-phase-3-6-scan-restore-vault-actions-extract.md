# FE Phase 3.6 - Extract Scan Restore And Vault Actions

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows B13 and B14.
Precedent: [`./2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md`](./2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md).

## Scope

- In: extract scan, restore, URL restore, restored compare/search replay, workspace hydration, and scan failure handling to `apps/web/src/features/vault/useScanRestore.ts`.
- In: extract saved-path removal, folder/file open, reveal, changed-file refresh, and folder picker actions to `apps/web/src/features/vault/useVaultActions.ts`.
- In: keep the restored document path on the Phase 3.5 reader lifecycle hook by calling `readerLifecycle.openDocument()`.
- Out: marks navigation/CRUD, workspace derivations, URL sync assembly, render JSX extraction, and provider public-surface changes.

## Implementation

Scan restore hook surface:

```ts
export type ScanRestoreOptions = {
  preserveSavedPathOrder?: boolean;
  preferAiDocs?: boolean;
};

export type HandleScan = (
  requestedPath?: string,
  options?: ScanRestoreOptions,
) => Promise<void>;

export type UseScanRestoreBindings = {
  readerLifecycle: Pick<ReaderLifecycle, "cancelReaderRequest" | "openDocument">;
  searchRestore: {
    scrollToSearchMatch: (document: ReadResult, match: SearchMatch) => void;
  };
  shellState: {
    setActiveSearchHighlight: (next: ReturnType<typeof readerSearchHighlightFromMatch> | null) => void;
    setError: (message: string) => void;
    setPendingReaderPath: Dispatch<SetStateAction<string | null>>;
    setWorkspaceHydrated: (value: boolean) => void;
  };
  urlRefs: {
    pendingInitialUrlStateRef: MutableRefObject<CompactUrlState | null>;
    pendingUrlAnnotationRef: MutableRefObject<string | null>;
    pendingUrlBookmarkRef: MutableRefObject<string | null>;
    pendingUrlHeadingRef: MutableRefObject<string | null>;
  };
  urlSync: {
    setUrlSyncReady: (value: boolean) => void;
  };
};

export function useScanRestore(bindings: UseScanRestoreBindings): { handleScan: HandleScan };
```

Vault actions hook surface:

```ts
export type UseVaultActionsBindings = {
  handleScan: HandleScan;
  setError: (message: string) => void;
};

export type VaultActions = {
  handleOpenFile: (path: string) => Promise<void>;
  handleOpenFolder: (path: string) => Promise<void>;
  handlePickFolder: () => Promise<void>;
  handleRefreshChangedFiles: () => void;
  handleRemoveValidPath: (entry: PathEntry) => Promise<void>;
  handleRevealDocument: (path: string) => void;
};

export function useVaultActions(bindings: UseVaultActionsBindings): VaultActions;
```

`useScanRestore()` groups its AppShell bindings by semantic owner (`readerLifecycle`, `searchRestore`, `shellState`, `urlRefs`, `urlSync`) and consumes the existing Vault, Search, Compare, Reader, Marks, Theme, Workspace, and ReaderResourceCache providers directly. No provider exports changed.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1864 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 161 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-dR2jJ5Bn.js` | initial | 721,418 | **229,901** | **192,879** |
| `assets/PdfViewer-Bjnlb73I.js` | lazy | 462,482 | 137,069 | 114,443 |
| `assets/SpreadsheetViewer-CqQQx8kH.js` | lazy | 336,061 | 114,797 | 95,742 |
| `assets/DocxViewer-C-t_Cp9-.js` | lazy | 174,908 | 51,281 | 45,500 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.5 | After Phase 3.6 | Delta |
|---|---:|---:|---:|
| Raw | 772,231 | 773,594 | +1,363 B |
| Gzip | 239,951 | 240,301 | **+350 B** |
| Brotli | 201,384 | 201,763 | +379 B |

Initial JS gzip delta vs Phase 3.5 baseline (`229,552 B`) is +349 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
assets/DocxViewer-C-t_Cp9-.js raw=174908 gz=51281 br=45500
assets/PdfViewer-Bjnlb73I.js raw=462482 gz=137069 br=114443
assets/SpreadsheetViewer-CqQQx8kH.js raw=336061 gz=114797 br=95742
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-dR2jJ5Bn.js raw=721418 gz=229901 br=192879
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=268 br=161
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 2,090 | 1,829 | **-261** |

The line drop is inside the acceptance range for this sub-slice (~216-324 lines from the 2,090-line Phase 3.5 state).

## Static Call-Site Audit results

Command:

```bash
grep -rEn 'const (handleScan|handleRemoveValidPath|handleOpenFolder|handleRevealDocument|handleOpenFile|handleRefreshChangedFiles|handlePickFolder)\b' apps/web/src/app/AppShell.tsx apps/web/src/features/vault/useScanRestore.ts apps/web/src/features/vault/useVaultActions.ts
```

Output:

```text
apps/web/src/features/vault/useScanRestore.ts:137:  const handleScan: HandleScan = async (
apps/web/src/features/vault/useVaultActions.ts:46:  const handleRemoveValidPath = async (entry: PathEntry) => {
apps/web/src/features/vault/useVaultActions.ts:57:  const handleOpenFolder = async (path: string) => {
apps/web/src/features/vault/useVaultActions.ts:71:  const handleRevealDocument = (path: string) => {
apps/web/src/features/vault/useVaultActions.ts:76:  const handleOpenFile = async (path: string) => {
apps/web/src/features/vault/useVaultActions.ts:90:  const handleRefreshChangedFiles = () => {
apps/web/src/features/vault/useVaultActions.ts:95:  const handlePickFolder = async () => {
```

Command:

```bash
grep -rEn '\b(beginScan|runScan|finishScan|failScan|restoreReader|resetReader|resetMarks|compareSelected|compareSiblings|getVaultFingerprint|getValidPaths|deleteValidPath|openFolder|openFile|pickFolder|clearLastWorkspaceVault)\b' apps/web/src/app/AppShell.tsx apps/web/src/features/vault/useScanRestore.ts apps/web/src/features/vault/useVaultActions.ts
```

Output confirms these scan/restore and vault-action dependencies moved out of AppShell and are now owned by `useScanRestore.ts` or `useVaultActions.ts`.

## Verification commands run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx apps/web/src/features/vault/useScanRestore.ts apps/web/src/features/vault/useVaultActions.ts` - AppShell is 1,829 lines; new hooks are 326 and 120 lines.
- Static grep commands above - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - imports and wires `useScanRestore()` and `useVaultActions()`; removes inline scan/restore and vault action bodies.
- `apps/web/src/features/vault/useScanRestore.ts` - new scan/restore hook.
- `apps/web/src/features/vault/useVaultActions.ts` - new vault action hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md` - this closeout.

## Effect Ordering

No new effects were introduced. `useAutoRestoreVault()` remains in its existing AppShell position and still calls the current `handleScan` callback after its async valid-path lookup resolves. The scan reset sequence is preserved inside `useScanRestore()`: begin scan, clear hydration/error/search/compare/reader state, cancel active reader request, clear reader cache, reset workspace/reader/marks, then run scan and restore workspace state.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) rows B13 and B14.

## Remaining Risk

- Runtime scan/restore behavior was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- `useScanRestore()` remains intentionally broad because it owns a restore workflow across Vault, Reader, Search, Compare, Marks, Workspace, Theme, and URL state. Later slices should avoid adding unrelated behavior to it.
