# FE Phase 3.5 - Extract Reader Open Lifecycle

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows M4 and B12.
Precedent: [`./2026-05-20-fe-phase-3-4-reader-cache-prefetch-scroll-extract.md`](./2026-05-20-fe-phase-3-4-reader-cache-prefetch-scroll-extract.md).

## Scope

- In: extract reader-open error helpers to `apps/web/src/features/reader/readerErrors.ts`.
- In: extract `openDocument`, `openReaderTab`, `closeReaderTab`, `closeAllReaderTabs`, and reader request refs to `apps/web/src/features/reader/useReaderLifecycle.ts`.
- In: keep scan reset cancellation behavior by exposing `cancelReaderRequest()` from the lifecycle hook.
- Out: scan/restore extraction, vault actions, mark navigation/CRUD, workspace derivations, render JSX extraction, and provider public-surface changes.

## Implementation

Reader error helper surface:

```ts
export function staleRequestError(): DOMException;
export function isAbortLikeError(error: unknown): boolean;
```

Reader lifecycle hook surface:

```ts
export type UseReaderLifecycleBindings = {
  setActiveSearchHighlight: (next: null) => void;
  setError: (message: string) => void;
  setPendingReaderPath: Dispatch<SetStateAction<string | null>>;
};

export type ReaderLifecycle = {
  cancelReaderRequest: (options?: { clearPending?: boolean }) => void;
  closeAllReaderTabs: () => void;
  closeReaderTab: (path: string) => void;
  openDocument: (
    path: string,
    selectedVaultId?: string,
    options?: { documentSummary?: DocumentSummary; originPage?: WorkspacePage },
  ) => Promise<ReadResult>;
  openReaderTab: (path: string) => void;
};

export function useReaderLifecycle(bindings: UseReaderLifecycleBindings): ReaderLifecycle;
```

Bindings count: 3. The hook consumes `ReaderProvider`, `ReaderResourceCacheProvider`, `CompareProvider`, `VaultProvider`, and `WorkspaceProvider` directly. No provider export names or public provider surfaces changed.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1862 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-eAfQdhkO.js` | initial | 720,055 | **229,552** | **192,498** |
| `assets/PdfViewer-DIMtd6fl.js` | lazy | 462,482 | 137,069 | 114,440 |
| `assets/SpreadsheetViewer-YcCLHdP_.js` | lazy | 336,061 | 114,797 | 95,795 |
| `assets/DocxViewer-BnecUtO8.js` | lazy | 174,908 | 51,277 | 45,443 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.4 | After Phase 3.5 | Delta |
|---|---:|---:|---:|
| Raw | 771,835 | 772,231 | +396 B |
| Gzip | 239,833 | 239,951 | **+118 B** |
| Brotli | 201,183 | 201,384 | +201 B |

Initial JS gzip delta vs Phase 3.4 baseline (`229,433 B`) is +119 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
assets/DocxViewer-BnecUtO8.js raw=174908 gz=51277 br=45443
assets/PdfViewer-DIMtd6fl.js raw=462482 gz=137069 br=114440
assets/SpreadsheetViewer-YcCLHdP_.js raw=336061 gz=114797 br=95795
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-eAfQdhkO.js raw=720055 gz=229552 br=192498
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=267 br=163
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 2,247 | 2,090 | **-157** |

The line drop is lower than the original ~280 estimate because prior sub-slices had already removed adjacent reader-scroll and reader-cache code, and the extracted hook keeps a small AppShell-facing API for existing callers.

## Static Call-Site Audit results

Command:

```bash
grep -rEn 'const (openDocument|openReaderTab|closeReaderTab|closeAllReaderTabs|cancelReaderRequest)\b|function (staleRequestError|isAbortLikeError)\b' apps/web/src/app/AppShell.tsx apps/web/src/features/reader/useReaderLifecycle.ts apps/web/src/features/reader/readerErrors.ts apps/web/src/features/search/useSearchInteractions.ts
```

Output:

```text
apps/web/src/features/reader/useReaderLifecycle.ts:80:  const cancelReaderRequest = useCallback(
apps/web/src/features/reader/useReaderLifecycle.ts:98:  const openDocument = useCallback(
apps/web/src/features/reader/useReaderLifecycle.ts:200:  const openReaderTab = useCallback(
apps/web/src/features/reader/useReaderLifecycle.ts:225:  const closeReaderTab = useCallback(
apps/web/src/features/reader/useReaderLifecycle.ts:259:  const closeAllReaderTabs = useCallback(() => {
apps/web/src/features/reader/readerErrors.ts:1:export function staleRequestError() {
apps/web/src/features/reader/readerErrors.ts:5:export function isAbortLikeError(error: unknown) {
```

Command:

```bash
grep -rEn '\b(readDocumentRequestRef|readDocumentRequestIdRef|ACTIVE_READER_REQUEST_REFERRER|readerResourceKey|emitReaderPerf)\b' apps/web/src/app/AppShell.tsx apps/web/src/features/reader/useReaderLifecycle.ts apps/web/src/features/reader/readerErrors.ts
```

Output:

```text
apps/web/src/features/reader/useReaderLifecycle.ts:11:  readerResourceKey,
apps/web/src/features/reader/useReaderLifecycle.ts:14:import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
apps/web/src/features/reader/useReaderLifecycle.ts:16:import { ACTIVE_READER_REQUEST_REFERRER } from "@/features/reader/readerConstants";
apps/web/src/features/reader/useReaderLifecycle.ts:73:  const readDocumentRequestRef = useRef<ReadDocumentRequest | null>(null);
apps/web/src/features/reader/useReaderLifecycle.ts:74:  const readDocumentRequestIdRef = useRef(0);
apps/web/src/features/reader/useReaderLifecycle.ts:85:      const request = readDocumentRequestRef.current;
apps/web/src/features/reader/useReaderLifecycle.ts:91:        ACTIVE_READER_REQUEST_REFERRER,
apps/web/src/features/reader/useReaderLifecycle.ts:93:      readDocumentRequestRef.current = null;
apps/web/src/features/reader/useReaderLifecycle.ts:109:          emitReaderPerf({
apps/web/src/features/reader/useReaderLifecycle.ts:132:      const cacheKey = readerResourceKey(selectedVaultId, path);
apps/web/src/features/reader/useReaderLifecycle.ts:133:      const previousRequest = readDocumentRequestRef.current;
apps/web/src/features/reader/useReaderLifecycle.ts:159:      const requestId = readDocumentRequestIdRef.current + 1;
apps/web/src/features/reader/useReaderLifecycle.ts:160:      readDocumentRequestIdRef.current = requestId;
apps/web/src/features/reader/useReaderLifecycle.ts:161:      readDocumentRequestRef.current = { cacheKey, id: requestId, path, vaultId: selectedVaultId };
apps/web/src/features/reader/useReaderLifecycle.ts:165:          referrer: ACTIVE_READER_REQUEST_REFERRER,
apps/web/src/features/reader/useReaderLifecycle.ts:167:        if (readDocumentRequestRef.current?.id !== requestId) {
apps/web/src/features/reader/useReaderLifecycle.ts:168:          emitReaderPerf({
apps/web/src/features/reader/useReaderLifecycle.ts:179:        if (readDocumentRequestRef.current?.id === requestId) {
```

## Verification commands run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx apps/web/src/features/reader/useReaderLifecycle.ts apps/web/src/features/reader/readerErrors.ts` - AppShell is 2,090 lines; new hook is 280 lines.
- Static grep commands above - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - imports and wires `useReaderLifecycle()`; scan reset now calls `cancelReaderRequest()` before clearing the reader cache.
- `apps/web/src/features/reader/readerErrors.ts` - new reader abort/stale-request helper module.
- `apps/web/src/features/reader/useReaderLifecycle.ts` - new reader-open lifecycle hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-5-reader-lifecycle-extract.md` - this closeout.

## Effect Ordering

The `activeDocumentRef` synchronization effect moved into `useReaderLifecycle()`. AppShell calls the lifecycle hook immediately after `useReader()` and before the active-search-highlight cleanup effect, preserving the original relative order for this reader-open concern. No other lifecycle effect was introduced. Scan reset still clears pending reader state, releases the active reader request, clears the reader cache, resets workspace/reader/marks state, and only then runs the scan.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) rows M4 and B12.

## Remaining Risk

- Runtime reader-open behavior was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- Phase 3.6 will touch `handleScan`, which still calls `openDocument` during restore; keep that call on the lifecycle hook instead of reintroducing reader request refs into AppShell.
