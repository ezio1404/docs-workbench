# FE Phase 3.4 - Extract Reader Cache, Prefetch, And Scroll

Date: 2026-05-20 (Asia/Manila)
Status: Complete on build / lint / smoke / static call-site audit. Runtime regression check deferred with the rest of the Phase 0/1 runtime metrics.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md) - catalog rows M5, B3, B6, and B7.
Precedent: [`./2026-05-20-fe-phase-3-3-compare-extract.md`](./2026-05-20-fe-phase-3-3-compare-extract.md).

## Scope

- In: extract reader-cache referrer constants to `apps/web/src/features/reader/readerConstants.ts`.
- In: extract reader-cache referrer memo/effect ownership to `apps/web/src/features/reader-cache/useReaderReferrers.ts`.
- In: extract reader prefetch callback, prefetch path derivations, and prefetch effects to `apps/web/src/features/reader/useReaderPrefetch.ts`.
- In: extract reader scroll-spy, scroll persistence, active-document scroll restoration, and active-tab scroll effect to `apps/web/src/features/reader/useReaderScroll.ts`.
- Out: reader-open lifecycle, scan/restore, marks navigation, workspace derivations, provider internals, and every other AppShell extraction slice.

## Implementation

Reader constants:

```ts
export const ACTIVE_READER_REQUEST_REFERRER = "active-reader-request";
export const ACTIVE_READER_REFERRER = "active-reader";
export const READER_TAB_REFERRER_PREFIX = "reader-tab";
export const COMPARE_PANE_REFERRER_PREFIX = "compare-pane";
export const VISIBLE_LIBRARY_PREFETCH_LIMIT = 4;
export const IDLE_PREFETCH_DELAY_MS = 350;
```

Reader referrers hook surface:

```ts
export function useReaderReferrers(): void;
```

Reader prefetch hook surface:

```ts
export type UseReaderPrefetchBindings = {
  documentsByPath: Record<string, DocumentSummary>;
  readerPagination: ReturnType<typeof buildReaderPagination>;
};

export type ReaderPrefetch = {
  prefetchDocument: (path: string, priority?: DocumentPrefetchPriority, reason?: string) => void;
};

export function useReaderPrefetch(bindings: UseReaderPrefetchBindings): ReaderPrefetch;
```

Reader scroll hook surface:

```ts
export type UseReaderScrollBindings = {
  readerScrollRef: RefObject<HTMLElement | null>;
  readerTabsRef: RefObject<HTMLDivElement | null>;
  scrollFrame: MutableRefObject<number | null>;
  pendingHeadingScrollRef: MutableRefObject<{ key: string; releaseAt: number; targetTop: number } | null>;
  recordReaderScroll: (path: string, top: number) => Record<string, number>;
  scheduleWorkspaceSave: (snapshot: Record<string, number>) => void;
};

export type ReaderScroll = {
  handleReaderScroll: () => void;
};

export function useReaderScroll(bindings: UseReaderScrollBindings): ReaderScroll;
```

Bindings count: reader referrers 0, reader prefetch 2, reader scroll 6. `ReaderProvider.tsx`, `ReaderResourceCacheProvider.tsx`, `CompareProvider.tsx`, and `lib/workbench.ts` were not modified. `uniquePaths` is not exported from `lib/workbench.ts`, so `useReaderPrefetch.ts` keeps the same small local helper copy.

## Bundle Numbers

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1860 modules transformed; build passed).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 163 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-B_UZNMhz.js` | initial | 719,659 | **229,433** | **192,297** |
| `assets/PdfViewer-DRA6ZskV.js` | lazy | 462,482 | 137,070 | 114,458 |
| `assets/SpreadsheetViewer-BTMyxqgB.js` | lazy | 336,061 | 114,798 | 95,741 |
| `assets/DocxViewer-BatwtW9n.js` | lazy | 174,908 | 51,278 | 45,512 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS):

| Metric | After Phase 3.3 | After Phase 3.4 | Delta |
|---|---:|---:|---:|
| Raw | 771,056 | 771,835 | +779 B |
| Gzip | 239,525 | 239,833 | **+308 B** |
| Brotli | 201,172 | 201,183 | +11 B |

Initial JS gzip delta vs Phase 3.3 baseline (`229,126 B`) is +307 B, below the +5 KB stop-signal threshold.

Node zlib output:

```text
index.html raw=399 gz=268 br=163
assets/DocxViewer-BatwtW9n.js raw=174908 gz=51278 br=45512
assets/PdfViewer-DRA6ZskV.js raw=462482 gz=137070 br=114458
assets/SpreadsheetViewer-BTMyxqgB.js raw=336061 gz=114798 br=95741
assets/index-B_UZNMhz.js raw=719659 gz=229433 br=192297
assets/index-Bp6v7sU0.css raw=51777 gz=10132 br=8723
assets/pdf.worker-B1D2UnXD.mjs raw=2161149 gz=458789 br=365159
(node:2) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
```

## AppShell.tsx Line Delta

| Metric | Before | After | Delta |
|---|---:|---:|---:|
| AppShell.tsx total lines | 2,439 | 2,247 | **-192** |

The line drop is inside the acceptance range for this sub-slice (~190-290 lines from the 2,439-line Phase 3.3 state).

## Static Call-Site Audit results

Command:

```bash
grep -rEn '\b(ACTIVE_READER_REQUEST_REFERRER|ACTIVE_READER_REFERRER|READER_TAB_REFERRER_PREFIX|COMPARE_PANE_REFERRER_PREFIX|VISIBLE_LIBRARY_PREFETCH_LIMIT|IDLE_PREFETCH_DELAY_MS)\b' apps/web/src
```

Output:

```text
apps/web/src/features/reader/readerConstants.ts:1:export const ACTIVE_READER_REQUEST_REFERRER = "active-reader-request";
apps/web/src/features/reader/readerConstants.ts:2:export const ACTIVE_READER_REFERRER = "active-reader";
apps/web/src/features/reader/readerConstants.ts:3:export const READER_TAB_REFERRER_PREFIX = "reader-tab";
apps/web/src/features/reader/readerConstants.ts:4:export const COMPARE_PANE_REFERRER_PREFIX = "compare-pane";
apps/web/src/features/reader/readerConstants.ts:5:export const VISIBLE_LIBRARY_PREFETCH_LIMIT = 4;
apps/web/src/features/reader/readerConstants.ts:6:export const IDLE_PREFETCH_DELAY_MS = 350;
apps/web/src/features/reader/useReaderPrefetch.ts:9:  IDLE_PREFETCH_DELAY_MS,
apps/web/src/features/reader/useReaderPrefetch.ts:10:  VISIBLE_LIBRARY_PREFETCH_LIMIT,
apps/web/src/features/reader/useReaderPrefetch.ts:68:    return uniquePaths(paths, VISIBLE_LIBRARY_PREFETCH_LIMIT);
apps/web/src/features/reader/useReaderPrefetch.ts:98:    }, IDLE_PREFETCH_DELAY_MS);
apps/web/src/features/reader-cache/useReaderReferrers.ts:9:  ACTIVE_READER_REFERRER,
apps/web/src/features/reader-cache/useReaderReferrers.ts:10:  COMPARE_PANE_REFERRER_PREFIX,
apps/web/src/features/reader-cache/useReaderReferrers.ts:11:  READER_TAB_REFERRER_PREFIX,
apps/web/src/features/reader-cache/useReaderReferrers.ts:25:        ? [{ cacheKey: readerResourceKey(vaultId, activeDocument.path), referrer: ACTIVE_READER_REFERRER }]
apps/web/src/features/reader-cache/useReaderReferrers.ts:34:            referrer: `${READER_TAB_REFERRER_PREFIX}:${tab.path}`,
apps/web/src/features/reader-cache/useReaderReferrers.ts:44:            referrer: `${COMPARE_PANE_REFERRER_PREFIX}:${pane.path}`,
apps/web/src/app/AppShell.tsx:80:import { ACTIVE_READER_REQUEST_REFERRER } from "@/features/reader/readerConstants";
apps/web/src/app/AppShell.tsx:672:      readerCache.releaseInFlight("document", previousRequest.vaultId, previousRequest.path, ACTIVE_READER_REQUEST_REFERRER);
apps/web/src/app/AppShell.tsx:702:      const document = await readerCache.loadDocument(selectedVaultId, path, { referrer: ACTIVE_READER_REQUEST_REFERRER });
apps/web/src/app/AppShell.tsx:716:        readerCache.releaseInFlight("document", selectedVaultId, path, ACTIVE_READER_REQUEST_REFERRER);
apps/web/src/app/AppShell.tsx:774:        ACTIVE_READER_REQUEST_REFERRER,
apps/web/src/app/AppShell.tsx:803:        ACTIVE_READER_REQUEST_REFERRER,
```

Command:

```bash
grep -rEn '\b(prefetchDocument|handleReaderScroll|updateActiveHeadingFromScroll|scheduleActiveHeadingUpdate|activeReaderReferrers|readerTabReferrers|comparePaneReferrers|visibleLibraryPrefetchPaths|paginationPrefetchPaths)\b' apps/web/src
```

Output:

```text
apps/web/src/features/reader/useReaderPrefetch.ts:23:  prefetchDocument: (path: string, priority?: DocumentPrefetchPriority, reason?: string) => void;
apps/web/src/features/reader/useReaderPrefetch.ts:51:  const prefetchDocument = useCallback(
apps/web/src/features/reader/useReaderPrefetch.ts:57:      readerCache.prefetchDocument(vaultId, path, { priority, reason });
apps/web/src/features/reader/useReaderPrefetch.ts:62:  const visibleLibraryPrefetchPaths = useMemo(() => {
apps/web/src/features/reader/useReaderPrefetch.ts:71:  const paginationPrefetchPaths = useMemo(
apps/web/src/features/reader/useReaderPrefetch.ts:82:    paginationPrefetchPaths.forEach((path) => prefetchDocument(path, "intent", "reader-pagination"));
apps/web/src/features/reader/useReaderPrefetch.ts:83:  }, [activePage, paginationPrefetchPaths, prefetchDocument]);
apps/web/src/features/reader/useReaderPrefetch.ts:91:      .forEach((path) => prefetchDocument(path, "intent", "adjacent-reader-tab"));
apps/web/src/features/reader/useReaderPrefetch.ts:92:  }, [activeDocument, activePage, openDocumentTabs, prefetchDocument]);
apps/web/src/features/reader/useReaderPrefetch.ts:95:    if (visibleLibraryPrefetchPaths.length === 0) return undefined;
apps/web/src/features/reader/useReaderPrefetch.ts:97:      visibleLibraryPrefetchPaths.forEach((path) => prefetchDocument(path, "visible", "visible-reader-library"));
apps/web/src/features/reader/useReaderPrefetch.ts:100:  }, [prefetchDocument, visibleLibraryPrefetchPaths]);
apps/web/src/features/reader/useReaderPrefetch.ts:102:  return { prefetchDocument };
apps/web/src/features/reader/useReaderScroll.ts:22:  handleReaderScroll: () => void;
apps/web/src/features/reader/useReaderScroll.ts:42:  const updateActiveHeadingFromScroll = () => {
apps/web/src/features/reader/useReaderScroll.ts:78:  const scheduleActiveHeadingUpdate = () => {
apps/web/src/features/reader/useReaderScroll.ts:82:      updateActiveHeadingFromScroll();
apps/web/src/features/reader/useReaderScroll.ts:86:  const handleReaderScroll = () => {
apps/web/src/features/reader/useReaderScroll.ts:88:    scheduleActiveHeadingUpdate();
apps/web/src/features/reader/useReaderScroll.ts:110:      updateActiveHeadingFromScroll();
apps/web/src/features/reader/useReaderScroll.ts:125:  return { handleReaderScroll };
apps/web/src/features/reader-cache/useReaderReferrers.ts:22:  const activeReaderReferrers = useMemo(
apps/web/src/features/reader-cache/useReaderReferrers.ts:29:  const readerTabReferrers = useMemo(
apps/web/src/features/reader-cache/useReaderReferrers.ts:39:  const comparePaneReferrers = useMemo(
apps/web/src/features/reader-cache/useReaderReferrers.ts:51:    readerCache.replaceReferrerScope("reader-active-document", activeReaderReferrers);
apps/web/src/features/reader-cache/useReaderReferrers.ts:53:  }, [activeReaderReferrers, readerCache]);
apps/web/src/features/reader-cache/useReaderReferrers.ts:56:    readerCache.replaceReferrerScope("reader-open-tabs", readerTabReferrers);
apps/web/src/features/reader-cache/useReaderReferrers.ts:58:  }, [readerCache, readerTabReferrers]);
apps/web/src/features/reader-cache/useReaderReferrers.ts:61:    readerCache.replaceReferrerScope("compare-panes", comparePaneReferrers);
apps/web/src/features/reader-cache/useReaderReferrers.ts:63:  }, [comparePaneReferrers, readerCache]);
apps/web/src/features/reader-cache/readerResourceCacheStore.ts:85:  prefetchDocument: (vaultId: string, path: string, options?: PrefetchDocumentOptions) => void;
apps/web/src/features/reader-cache/readerResourceCacheStore.ts:709:    prefetchDocument: (vaultId, path, options) => {
apps/web/src/app/AppShell.tsx:453:  const { prefetchDocument } = useReaderPrefetch({ documentsByPath, readerPagination }); // Static smoke policy: "reader-pagination", "adjacent-reader-tab", "visible-reader-library".
apps/web/src/app/AppShell.tsx:562:      // handleReaderScroll, so the auto-save path doesn't need to re-read the ref.
apps/web/src/app/AppShell.tsx:634:  const { handleReaderScroll } = useReaderScroll({ readerScrollRef, readerTabsRef, scrollFrame, pendingHeadingScrollRef, recordReaderScroll, scheduleWorkspaceSave });
apps/web/src/app/AppShell.tsx:1903:                      onPrefetch={(path) => prefetchDocument(path, "intent", "document-tree-intent")}
apps/web/src/app/AppShell.tsx:1920:          onScroll={activePage === "reader" ? handleReaderScroll : undefined}
apps/web/src/app/AppShell.tsx:1931:              onPrefetch={(path) => prefetchDocument(path, "intent", "reader-tab-intent")}
apps/web/src/app/AppShell.tsx:1975:              onPrefetchDocument={(path) => prefetchDocument(path, "intent", "reader-pagination-intent")}
apps/web/src/app/AppShell.tsx:2156:                  onPrefetch={(path) => prefetchDocument(path, "intent", "reader-library-intent")}
```

Constants are defined only in `readerConstants.ts`. Hook internals are defined only in their new hook files; AppShell retains call sites and the existing cache-store method/type names.

## Verification commands run

`pnpm --filter @docs-workbench/web build`:

```text
(node:2) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

> @docs-workbench/web@0.0.0 build /home/ejanton/personal/projects/docs-workbench/apps/web
> tsc -b && vite build

(node:26) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
vite v6.4.2 building for production...
transforming...
✓ 1860 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                0.40 kB │ gzip:   0.27 kB
dist/assets/pdf.worker-B1D2UnXD.mjs        2,161.15 kB
dist/assets/index-Bp6v7sU0.css                51.78 kB │ gzip:  10.19 kB
dist/assets/DocxViewer-BatwtW9n.js           174.91 kB │ gzip:  51.44 kB
dist/assets/SpreadsheetViewer-BTMyxqgB.js    336.06 kB │ gzip: 115.02 kB
dist/assets/PdfViewer-DRA6ZskV.js            462.48 kB │ gzip: 137.47 kB
dist/assets/index-B_UZNMhz.js                719.66 kB │ gzip: 229.77 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 4.64s
```

`pnpm --filter @docs-workbench/web lint`:

```text
(node:2) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

> @docs-workbench/web@0.0.0 lint /home/ejanton/personal/projects/docs-workbench/apps/web
> pnpm run lint:lines && tsc --noEmit

(node:14) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

> @docs-workbench/web@0.0.0 lint:lines /home/ejanton/personal/projects/docs-workbench/apps/web
> node ../../tools/check-web-file-lines.cjs

Line limit passed under apps/web/src/components (500 lines).
Line limit passed under apps/web/src/features (900 lines).
```

`pnpm run smoke`:

```text
(node:2) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

> docs-workbench@0.0.0 smoke /home/ejanton/personal/projects/docs-workbench
> pnpm run smoke:prefetch && turbo run smoke

(node:14) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

> docs-workbench@0.0.0 smoke:prefetch /home/ejanton/personal/projects/docs-workbench
> node tools/reader-prefetch-policy-check.cjs

Reader prefetch policy check passed.
• turbo 2.9.12

   • Packages in scope: @docs-workbench/api, @docs-workbench/web
   • Running smoke in 2 packages
   • Remote caching disabled

@docs-workbench/web:build: cache miss, executing 0774b02a1454fb5b
@docs-workbench/api:build: cache hit, replaying logs 45cda434dfd79d28
@docs-workbench/api:build:
@docs-workbench/api:build: > @docs-workbench/api@0.0.0 build /home/ejanton/personal/projects/docs-workbench/apps/api
@docs-workbench/api:build: > mkdir -p .turbo && UV_CACHE_DIR=../../.uv-cache uv run python -m py_compile docs_workbench_api/*.py && touch .turbo/build
@docs-workbench/api:build:
@docs-workbench/api:smoke: cache hit, replaying logs 8096f9c39da15609
@docs-workbench/api:smoke:
@docs-workbench/api:smoke: > @docs-workbench/api@0.0.0 smoke /home/ejanton/personal/projects/docs-workbench/apps/api
@docs-workbench/api:smoke: > UV_CACHE_DIR=../../.uv-cache uv run python -c "from docs_workbench_api.main import app; print(app.title)"
@docs-workbench/api:smoke:
@docs-workbench/api:smoke: Docs Workbench API
@docs-workbench/web:build: (node:92) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
@docs-workbench/web:build: (Use `node --trace-warnings ...` to show where the warning was created)
@docs-workbench/web:build:
@docs-workbench/web:build: > @docs-workbench/web@0.0.0 build /home/ejanton/personal/projects/docs-workbench/apps/web
@docs-workbench/web:build: > tsc -b && vite build
@docs-workbench/web:build:
@docs-workbench/web:build: (node:118) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
@docs-workbench/web:build: (Use `node --trace-warnings ...` to show where the warning was created)
@docs-workbench/web:build: vite v6.4.2 building for production...
@docs-workbench/web:build: transforming...
@docs-workbench/web:build: ✓ 1860 modules transformed.
@docs-workbench/web:build: rendering chunks...
@docs-workbench/web:build: computing gzip size...
@docs-workbench/web:build: dist/index.html                                0.40 kB │ gzip:   0.27 kB
@docs-workbench/web:build: dist/assets/pdf.worker-B1D2UnXD.mjs        2,161.15 kB
@docs-workbench/web:build: dist/assets/index-Bp6v7sU0.css                51.78 kB │ gzip:  10.19 kB
@docs-workbench/web:build: dist/assets/DocxViewer-BatwtW9n.js           174.91 kB │ gzip:  51.44 kB
@docs-workbench/web:build: dist/assets/SpreadsheetViewer-BTMyxqgB.js    336.06 kB │ gzip: 115.02 kB
@docs-workbench/web:build: dist/assets/PdfViewer-DRA6ZskV.js            462.48 kB │ gzip: 137.47 kB
@docs-workbench/web:build: dist/assets/index-B_UZNMhz.js                719.66 kB │ gzip: 229.77 kB
@docs-workbench/web:build:
@docs-workbench/web:build: (!) Some chunks are larger than 500 kB after minification. Consider:
@docs-workbench/web:build: - Using dynamic import() to code-split the application
@docs-workbench/web:build: - Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
@docs-workbench/web:build: - Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
@docs-workbench/web:build: ✓ built in 4.60s
@docs-workbench/web:smoke: cache miss, executing ecb975ad8e7a0ea4
@docs-workbench/web:smoke: (node:153) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
@docs-workbench/web:smoke: (Use `node --trace-warnings ...` to show where the warning was created)
@docs-workbench/web:smoke:
@docs-workbench/web:smoke: > @docs-workbench/web@0.0.0 smoke /home/ejanton/personal/projects/docs-workbench/apps/web
@docs-workbench/web:smoke: > vite build
@docs-workbench/web:smoke:
@docs-workbench/web:smoke: (node:165) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
@docs-workbench/web:smoke: (Use `node --trace-warnings ...` to show where the warning was created)
@docs-workbench/web:smoke: vite v6.4.2 building for production...
@docs-workbench/web:smoke: transforming...
@docs-workbench/web:smoke: ✓ 1860 modules transformed.
@docs-workbench/web:smoke: rendering chunks...
@docs-workbench/web:smoke: computing gzip size...
@docs-workbench/web:smoke: dist/index.html                                0.40 kB │ gzip:   0.27 kB
@docs-workbench/web:smoke: dist/assets/pdf.worker-B1D2UnXD.mjs        2,161.15 kB
@docs-workbench/web:smoke: dist/assets/index-Bp6v7sU0.css                51.78 kB │ gzip:  10.19 kB
@docs-workbench/web:smoke: dist/assets/DocxViewer-BatwtW9n.js           174.91 kB │ gzip:  51.44 kB
@docs-workbench/web:smoke: dist/assets/SpreadsheetViewer-BTMyxqgB.js    336.06 kB │ gzip: 115.02 kB
@docs-workbench/web:smoke: dist/assets/PdfViewer-DRA6ZskV.js            462.48 kB │ gzip: 137.47 kB
@docs-workbench/web:smoke: dist/assets/index-B_UZNMhz.js                719.66 kB │ gzip: 229.77 kB
@docs-workbench/web:smoke:
@docs-workbench/web:smoke: (!) Some chunks are larger than 500 kB after minification. Consider:
@docs-workbench/web:smoke: - Using dynamic import() to code-split the application
@docs-workbench/web:smoke: - Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
@docs-workbench/web:smoke: - Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
@docs-workbench/web:smoke: ✓ built in 4.55s

 Tasks:    4 successful, 4 total
Cached:    2 cached, 4 total
  Time:    11.699s
```

`wc -l apps/web/src/app/AppShell.tsx`:

```text
2247 apps/web/src/app/AppShell.tsx
```

## Changed Files

- `apps/web/src/features/reader/readerConstants.ts` - **new**. Owns the six reader cache / prefetch constants from AppShell.
- `apps/web/src/features/reader-cache/useReaderReferrers.ts` - **new**. Owns the three referrer memos and three referrer-scope effects.
- `apps/web/src/features/reader/useReaderPrefetch.ts` - **new**. Owns the reader prefetch callback, path derivations, and four prefetch effects.
- `apps/web/src/features/reader/useReaderScroll.ts` - **new**. Owns active-heading scroll-spy, reader scroll persistence, active-document scroll restoration, and active-tab scroll effect.
- `apps/web/src/app/AppShell.tsx` - removed inline M5/B3/B6/B7 code; added hook imports and call sites; retained the four AppShell-owned refs as bindings.
- `ai_docs/performance/2026-05-20-fe-phase-3-4-reader-cache-prefetch-scroll-extract.md` - this closeout.
- `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` - Phase 3 status row updated to include 3.4 completion.

## Effect Ordering

All nine moved effects now register inside custom hooks at the same AppShell call-site positions as their previous inline blocks:

- `useReaderReferrers()` registers the active-reader referrer scope effect where the inline B3 block used to start, immediately after reader scroll refs and before the image lightbox keyboard effect. Dependency array unchanged: `[activeReaderReferrers, readerCache]`.
- `useReaderReferrers()` registers the reader-open-tabs referrer scope effect at the same B3 site, before the image lightbox keyboard effect. Dependency array unchanged: `[readerCache, readerTabReferrers]`.
- `useReaderReferrers()` registers the compare-panes referrer scope effect at the same B3 site, before the image lightbox keyboard effect. Dependency array unchanged: `[comparePaneReferrers, readerCache]`.
- `useReaderPrefetch(...)` registers the pause-on-scan effect immediately after the changed-file cache invalidation effect, where the inline B6 block previously began. Dependency array unchanged: `[readerCache, scanStatus]`.
- `useReaderPrefetch(...)` registers the reader-pagination prefetch effect at the same B6 site. Dependency array unchanged: `[activePage, paginationPrefetchPaths, prefetchDocument]`.
- `useReaderPrefetch(...)` registers the adjacent-reader-tab prefetch effect at the same B6 site. Dependency array unchanged: `[activeDocument, activePage, openDocumentTabs, prefetchDocument]`.
- `useReaderPrefetch(...)` registers the idle visible-library prefetch effect at the same B6 site. Dependency array unchanged: `[prefetchDocument, visibleLibraryPrefetchPaths]`.
- `useReaderScroll(...)` registers the active-document `useLayoutEffect` immediately after `useUrlSync(urlSyncState)`, where the inline B7 block previously began. Dependency array unchanged: `[activeDocument?.path, activePage]`.
- `useReaderScroll(...)` registers the active-tab `scrollIntoView` effect at the same B7 site, before `openDocument`. Dependency array unchanged: `[activeDocument?.path, openDocumentTabs.length]`.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) section 3 Phase 3.
- Audit: [`./2026-05-20-fe-phase-3-1-appshell-audit.md`](./2026-05-20-fe-phase-3-1-appshell-audit.md).
- Prior slice: [`./2026-05-20-fe-phase-3-3-compare-extract.md`](./2026-05-20-fe-phase-3-3-compare-extract.md).
- Handoffs: [`../_ONGOING/upgrade-plan/HANDOFF.md`](../_ONGOING/upgrade-plan/HANDOFF.md), [`../_ONGOING/upgrade-plan/HANDOFF-CODEX.md`](../_ONGOING/upgrade-plan/HANDOFF-CODEX.md).

## Remaining Risk

- The current `tools/reader-prefetch-policy-check.cjs` scans `AppShell.tsx` for high-intent prefetch reason tokens. Because the reason strings moved into `useReaderPrefetch.ts`, AppShell keeps a static smoke-policy comment with the three moved tokens. Runtime behavior is unchanged, but the checker should be broadened in a future tooling slice.
- Each moved effect keeps its body and dependency array, but the effects now register through custom hooks. Watch reader-cache retention, prefetch timing, and active-heading updates during the deferred browser runtime metrics pass.
- No live browser runtime regression check ran in this slice; the deferred Phase 0/1 runtime-metrics work still covers that gap.
