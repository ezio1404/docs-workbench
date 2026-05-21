# FE Phase 3.7 - Extract Marks Navigation And CRUD

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows B17 and B19.
Precedent: [`./2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md`](./2026-05-20-fe-phase-3-6-scan-restore-vault-actions-extract.md).

## Scope

- In: extract heading scroll, annotation/bookmark focus, card focus, URL-driven heading/annotation/bookmark effects, and cross-document mark opening to `apps/web/src/features/marks/useMarkNavigation.ts`.
- In: extract annotation/bookmark creation, side-panel save handlers, annotation resolve/delete, and bookmark update/delete to `apps/web/src/features/marks/useMarksActions.ts`.
- In: keep reader scroll refs passed explicitly from AppShell so mark navigation does not take ownership of reader layout.
- Out: markdown-link click handling, Reader side-panel JSX extraction, workspace handoffs, URL sync assembly, optimistic UI, and provider public-surface changes.

## Implementation

Marks navigation hook surface:

```ts
export type UseMarkNavigationBindings = {
  readerLifecycle: Pick<ReaderLifecycle, "openDocument">;
  readerRefs: {
    pendingHeadingScrollRef: MutableRefObject<PendingHeadingScroll | null>;
    readerScrollRef: RefObject<HTMLElement | null>;
  };
  shellState: {
    setError: (message: string) => void;
  };
  urlRefs: {
    pendingUrlAnnotationRef: MutableRefObject<string | null>;
    pendingUrlBookmarkRef: MutableRefObject<string | null>;
    pendingUrlHeadingRef: MutableRefObject<string | null>;
  };
};

export type MarkNavigation = {
  focusReaderMark: FocusReaderMark;
  openAndScrollToAnnotation: (annotation: Annotation) => Promise<void>;
  openAndScrollToBookmark: (bookmark: Bookmark) => Promise<void>;
  scrollToAnnotation: (annotationId: string, options?: { focusMark?: boolean; focusCard?: boolean }) => void;
  scrollToBookmark: (bookmarkId: string, options?: { focusMark?: boolean; focusCard?: boolean }) => void;
  scrollToHeading: (heading: Heading) => void;
};

export function useMarkNavigation(bindings: UseMarkNavigationBindings): MarkNavigation;
```

Marks actions hook surface:

```ts
export type UseMarksActionsBindings = {
  focusReaderMark: FocusReaderMark;
};

export type MarksActions = {
  handleDeleteAnnotation: (annotation: Annotation) => Promise<void>;
  handleDeleteBookmark: (bookmark: Bookmark) => Promise<void>;
  handleSaveAnnotation: () => Promise<void>;
  handleSaveBookmark: () => Promise<void>;
  handleToggleAnnotationResolved: (annotation: Annotation) => Promise<void>;
  handleUpdateBookmark: (bookmark: Bookmark, message: string, color: BookmarkColor) => Promise<void>;
  saveAnnotationFromSelection: (selection: ReaderSelection, comment: string) => Promise<ReaderMarkSaveResult>;
  saveBookmarkFromSelection: (
    selection: ReaderSelection,
    message: string,
    color: BookmarkColor,
  ) => Promise<ReaderMarkSaveResult>;
};

export function useMarksActions(bindings: UseMarksActionsBindings): MarksActions;
```

`useMarkNavigation()` groups AppShell-owned DOM refs and URL refs while consuming Reader, Marks, and Workspace providers directly. `useMarksActions()` consumes Reader, Vault, Marks, and Workspace providers directly and receives only `focusReaderMark` from the navigation hook so saved marks preserve the existing post-save focus behavior.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1866 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 267 | 159 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-CSKTws3D.js` | initial | 722,778 | **230,283** | **193,009** |
| `assets/PdfViewer-DOEvZPA5.js` | lazy | 462,482 | 137,069 | 114,503 |
| `assets/SpreadsheetViewer-CLC2ju7K.js` | lazy | 336,061 | 114,797 | 95,807 |
| `assets/DocxViewer-TDSuvrL1.js` | lazy | 174,908 | 51,277 | 45,497 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.6 | After Phase 3.7 | Delta |
|---|---:|---:|---:|
| Raw | 773,594 | 774,954 | +1,360 B |
| Gzip | 240,301 | 240,682 | **+381 B** |
| Brotli | 201,763 | 201,891 | +128 B |

Initial JS gzip delta vs Phase 3.6 baseline (`229,901 B`) is +382 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
assets/DocxViewer-TDSuvrL1.js raw=174908 gz=51277 br=45497
assets/PdfViewer-DOEvZPA5.js raw=462482 gz=137069 br=114503
assets/SpreadsheetViewer-CLC2ju7K.js raw=336061 gz=114797 br=95807
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/index-CSKTws3D.js raw=722778 gz=230283 br=193009
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
index.html raw=399 gz=267 br=159
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 1,829 | 1,554 | **-275** |

The line drop is inside the acceptance range for this sub-slice (~224-336 lines from the 1,829-line Phase 3.6 state).

## Static Call-Site Audit Results

Command:

```bash
rg -n "const scrollToHeading|const focusReaderMark|const focusReaderCard|const scrollToAnnotation|const scrollToBookmark|const openAndScrollToAnnotation|const openAndScrollToBookmark|const saveAnnotationFromSelection|const saveBookmarkFromSelection|const handleSaveAnnotation|const handleSaveBookmark|const handleToggleAnnotationResolved|const handleDeleteAnnotation|const handleUpdateBookmark|const handleDeleteBookmark" apps/web/src/app/AppShell.tsx apps/web/src/features/marks/useMarkNavigation.ts apps/web/src/features/marks/useMarksActions.ts
```

Output:

```text
apps/web/src/features/marks/useMarksActions.ts:59:  const saveAnnotationFromSelection = async (selection: ReaderSelection, comment: string): Promise<ReaderMarkSaveResult> => {
apps/web/src/features/marks/useMarksActions.ts:91:  const saveBookmarkFromSelection = async (
apps/web/src/features/marks/useMarksActions.ts:128:  const handleSaveAnnotation = async () => {
apps/web/src/features/marks/useMarksActions.ts:136:  const handleSaveBookmark = async () => {
apps/web/src/features/marks/useMarksActions.ts:144:  const handleToggleAnnotationResolved = async (annotation: Annotation) => {
apps/web/src/features/marks/useMarksActions.ts:155:  const handleDeleteAnnotation = async (annotation: Annotation) => {
apps/web/src/features/marks/useMarksActions.ts:166:  const handleUpdateBookmark = async (bookmark: Bookmark, message: string, color: BookmarkColor) => {
apps/web/src/features/marks/useMarksActions.ts:178:  const handleDeleteBookmark = async (bookmark: Bookmark) => {
apps/web/src/features/marks/useMarkNavigation.ts:79:  const scrollToHeading = (heading: Heading) => {
apps/web/src/features/marks/useMarkNavigation.ts:105:  const focusReaderMark: FocusReaderMark = (kind, id) => {
apps/web/src/features/marks/useMarkNavigation.ts:118:  const focusReaderCard = (kind: MarkFocusKind, id: string) => {
apps/web/src/features/marks/useMarkNavigation.ts:135:  const scrollToAnnotation = (annotationId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
apps/web/src/features/marks/useMarkNavigation.ts:145:  const scrollToBookmark = (bookmarkId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
apps/web/src/features/marks/useMarkNavigation.ts:207:  const openAndScrollToAnnotation = async (annotation: Annotation) => {
apps/web/src/features/marks/useMarkNavigation.ts:220:  const openAndScrollToBookmark = async (bookmark: Bookmark) => {
```

Command:

```bash
rg -n "createAnnotation|createBookmark|deleteAnnotation|deleteBookmark|updateAnnotation|updateBookmark" apps/web/src/app/AppShell.tsx apps/web/src/features/marks/useMarksActions.ts
```

Output confirms these annotation/bookmark API calls now live only in `useMarksActions.ts`.

## Verification Commands Run

- `pnpm --filter @docs-workbench/web build` - passed.
- `pnpm --filter @docs-workbench/web lint` - passed, including component and feature line caps.
- `pnpm run smoke` - passed; `smoke:prefetch`, API build/smoke, web build, and web smoke all succeeded.
- `wc -l apps/web/src/app/AppShell.tsx apps/web/src/features/marks/useMarkNavigation.ts apps/web/src/features/marks/useMarksActions.ts` - AppShell is 1,554 lines; new hooks are 241 and 200 lines.
- Static grep commands above - passed.

## Changed Files

- `apps/web/src/app/AppShell.tsx` - imports and wires `useMarkNavigation()` and `useMarksActions()`; removes inline mark navigation effects and annotation/bookmark write handlers.
- `apps/web/src/features/marks/useMarkNavigation.ts` - new mark navigation and URL-driven mark effect hook.
- `apps/web/src/features/marks/useMarksActions.ts` - new annotation/bookmark CRUD hook.
- `ai_docs/performance/2026-05-20-fe-phase-3-7-marks-navigation-crud-extract.md` - this closeout.

## Effect Ordering

The five mark-navigation effects moved together into `useMarkNavigation()` and the hook is called in the same AppShell region where the original inline mark-navigation block lived, after scan/vault action setup and before reader handoff helpers. No new effects were introduced for mark CRUD. The URL restore handoff remains split as before: `useScanRestore()` sets the pending URL refs during scan restore, and `useMarkNavigation()` consumes those refs after the reader document is active.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Handoff: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md).
- Audit carve: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) rows B17 and B19.

## Remaining Risk

- Runtime annotation/bookmark navigation and CRUD behavior was not browser-verified because the Phase 0/1 representative vault fixture is still missing.
- `useMarkNavigation()` intentionally still depends on AppShell reader DOM refs. Later JSX extraction should keep those refs owned by the reader shell surface instead of burying DOM lookup in provider state.
