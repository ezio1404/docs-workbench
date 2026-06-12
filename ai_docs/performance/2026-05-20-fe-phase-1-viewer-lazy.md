# FE Phase 1 — Lazy-Load Heavy View-Only Viewers

Date: 2026-05-20 (Asia/Manila)
Status: Complete. Bundle-byte gate is cleared and the follow-up synthetic runtime smoke captured cold PDF/DOCX/XLSX viewer timings.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) Phase 1.
Baseline this builds against: [`2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md).

## Scope

- In: Move `pdfjs-dist`, `docx-preview` (and its `jszip` transitive), and `xlsx` out of the initial JS chunk via React.lazy + Suspense shells. Keep `HtmlViewer` and `UnsupportedViewOnlyViewer` eager (no heavy deps). Re-route the `components/view-only/index.ts` barrel through the lazy shells so consumers do not change.
- Out: `markdown-it` plugin audit (no plugins exist; verified in baseline). `dompurify` (already small, used by every surface; stays eager). Hover-prefetch of viewer chunks from the document tree (FE-PLAN Phase 6 item). AppShell decomposition (Phase 3). Route-level splitting of workspaces (Phase 4).

## Bundle Numbers (fresh build 2026-05-20, after the split)

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1804 modules, 4.98 s; +4 modules vs baseline).

| File | Role | Raw | Gzip (9) | Brotli (11) |
|---|---|---:|---:|---:|
| `index.html` | initial | 399 | 268 | 170 |
| `assets/index-Bp6v7sU0.css` | initial | 51,777 | 10,132 | 8,723 |
| `assets/index-CNAJSAiw.js` | initial | 672,380 | **215,159** | **180,282** |
| `assets/PdfViewer-u5UqrrvG.js` | lazy chunk | 462,482 | 137,069 | 114,452 |
| `assets/SpreadsheetViewer-Lj63jnoy.js` | lazy chunk | 336,061 | 114,797 | 95,819 |
| `assets/DocxViewer-5txKmJjS.js` | lazy chunk | 174,908 | 51,280 | 45,584 |
| `assets/pdf.worker-B1D2UnXD.mjs` | Web Worker | 2,161,149 | 458,789 | 365,159 |

Initial-load total (HTML + CSS + main JS, no lazy chunks, no Web Worker):

| Metric | Baseline (2026-05-20 fe-baseline-bundle) | After Phase 1 | Delta |
|---|---:|---:|---:|
| Raw | 1,704,080 B | 724,556 B | **−979,524 B (−57.5%)** |
| Gzip | 529,420 B | 225,559 B | **−303,861 B (−57.4%)** |
| Brotli | 439,358 B | 189,175 B | **−250,183 B (−56.9%)** |

The vite warning `Some chunks are larger than 500 kB after minification` persists but is now about the main bundle (672 kB raw / 215 kB gzip), driven by AppShell + workspaces + react-dom. Phase 3 (AppShell decomposition) and Phase 4 (route-level lazy workspaces) address the residual.

## Acceptance-Gate Evidence

FE-PLAN §3 Phase 1 acceptance gate:

- ✓ "Bundle visualizer shows none of `pdfjs-dist`, `docx-preview`, `xlsx` in the initial chunk."
  - Programmatic check against `2026-05-20-fe-phase-1-viewer-lazy.json`:
    - `pdfjs-dist` in initial: no
    - `docx-preview` in initial: no
    - `xlsx` in initial: no
    - `jszip` (docx-preview transitive) in initial: no
- ✓ Lazy chunks contain the heavy lib + its viewer + a small lazy-shell stub:
  - `PdfViewer-*.js`: `pdfjs-dist/build/pdf.mjs` (164 kB pre-bundle gzip per-module) + `PdfViewer.tsx` (2.3 kB)
  - `SpreadsheetViewer-*.js`: `xlsx.mjs` (180 kB pre-bundle gzip per-module) + `SpreadsheetViewer.tsx` (1.7 kB)
  - `DocxViewer-*.js`: `jszip.min.js` (29 kB) + `docx-preview.mjs` (27 kB) + `DocxViewer.tsx` (0.8 kB)
- Runtime smoke captured after the Phase 0 synthetic fixture was added:
  - Warm reader cache document paint: 22.2-23.4 ms.
  - Cold PDF first page rendered: 624.6 ms.
  - DOCX viewer ready: 378.5 ms.
  - XLSX viewer ready: 396.1 ms.
  - Source: `ai_docs/performance/2026-05-20-fe-baseline-bundle.md` "Runtime Numbers" section.
- Caveat: no pre-split PDF runtime baseline exists because Phase 0 runtime metrics were originally deferred before Phase 1 shipped. The post-split smoke proves the lazy viewer path opens and records a local baseline; it does not prove a before/after cold-PDF regression delta.

## Implementation Pattern

Lazy shells live next to their impl files in `apps/web/src/components/view-only/`:

```tsx
// apps/web/src/components/view-only/PdfViewer.lazy.tsx
import { Suspense, lazy } from "react";

import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ReadResult } from "@/lib/api";

const PdfViewerImpl = lazy(() =>
  import("@/components/view-only/PdfViewer").then((m) => ({ default: m.PdfViewer })),
);

export function PdfViewer(props: { document: ReadResult; fileUrl: string }) {
  return (
    <Suspense fallback={<PdfViewerFallback document={props.document} />}>
      <PdfViewerImpl {...props} />
    </Suspense>
  );
}
```

Fallback uses the same `<ViewerShell>` shell with `state={{ status: "loading", message: "Loading <kind> viewer..." }}`, matching the loading affordance the impl renders inside its own `useEffect`-driven loading state. The transition from "shell + 'Loading viewer...'" → "shell + 'Loading PDF...'" → "shell + first page" is visually continuous.

The barrel rewires once:

```ts
// apps/web/src/components/view-only/index.ts
export { DocxViewer } from "@/components/view-only/DocxViewer.lazy";
export { HtmlViewer } from "@/components/view-only/HtmlViewer";
export { PdfViewer } from "@/components/view-only/PdfViewer.lazy";
export { SpreadsheetViewer } from "@/components/view-only/SpreadsheetViewer.lazy";
export { UnsupportedViewOnlyViewer } from "@/components/view-only/UnsupportedViewOnlyViewer";
```

The single external consumer site (`apps/web/src/components/reader/ReaderDocumentSurface.tsx` lines 411–413, 416, 425) is untouched. `ViewOnlyReaders.tsx` re-exports are untouched. `AppShell.tsx` is untouched.

## Changed Files

- `apps/web/src/components/view-only/PdfViewer.lazy.tsx` — new (lazy boundary + Suspense fallback).
- `apps/web/src/components/view-only/DocxViewer.lazy.tsx` — new.
- `apps/web/src/components/view-only/SpreadsheetViewer.lazy.tsx` — new.
- `apps/web/src/components/view-only/index.ts` — barrel rewired to export from the three lazy shells; `HtmlViewer` and `UnsupportedViewOnlyViewer` still export from their impl files.
- `ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.md` — this file.
- `ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.html` — visualizer treemap.
- `ai_docs/performance/2026-05-20-fe-phase-1-viewer-lazy.json` — visualizer raw data.

Untouched:

- `apps/web/src/components/view-only/PdfViewer.tsx`, `DocxViewer.tsx`, `SpreadsheetViewer.tsx`, `HtmlViewer.tsx`, `UnsupportedViewOnlyViewer.tsx`, `ViewerShell.tsx`, `htmlPreview.ts`, `types.ts` — viewer implementations unchanged.
- `apps/web/src/components/ViewOnlyReaders.tsx` — re-export module unchanged.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` — only consumer site; unchanged.
- `apps/web/src/app/AppShell.tsx` — unchanged.

## Verification

- `pnpm --filter @docs-workbench/web build` — passed (4.98 s, 1804 modules; +4 modules vs baseline; expected for three new lazy-shell files and the unwrapping module-record for each `React.lazy`).
- `pnpm --filter @docs-workbench/web lint` — passed. Runs `tools/check-web-file-lines.cjs` (component-file 500-line cap) and `tsc --noEmit`. "Component file line limit passed (500 lines)."
- `pnpm run smoke` (turbo, workspace root) — passed; 4 tasks successful, build output matches the standalone build above.
- `npx vite-bundle-visualizer -o ... --template raw-data` — passed; JSON written.
- `npx vite-bundle-visualizer -o ... --template treemap` — passed; HTML written.
- Programmatic check on the JSON for "heavy lib in initial chunk" — all four (pdfjs-dist, docx-preview, xlsx, jszip) report `no`.
- Per-asset gzip / brotli — computed via Node `zlib` at `level: 9` / `quality: 11` (matches baseline methodology).

Runtime verification added after the initial Phase 1 closeout:

- `python tools/create-runtime-metrics-fixture.py /tmp/docs-workbench-runtime-vault` — passed.
- `node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` — passed.
- Captured cold PDF first-page render, DOCX ready, XLSX ready, warm reader cache, search, and compare timings in the Phase 0 baseline note.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) §3 Phase 1.
- Baseline: [`./2026-05-20-fe-baseline-bundle.md`](./2026-05-20-fe-baseline-bundle.md).
- Policy: [`../../docs/3-dev/ai-documentation-policy.md`](../../docs/3-dev/ai-documentation-policy.md) — performance-baseline placement.

## Remaining Risk

- **PDF/DOCX/XLSX cold open is now one network round-trip slower** (the lazy chunk download + parse) versus the inline path. The synthetic post-split smoke recorded PDF first page at 624.6 ms, DOCX ready at 378.5 ms, and XLSX ready at 396.1 ms. The plan's mitigation (hover/intent prefetch of the viewer chunk from the document tree) is Phase 6 work and not in this PR. For markdown/text users this is irrelevant; for users who only ever read PDFs, this turns a 0-RTT chunk into a 1-RTT chunk on first PDF open per session. Acceptable given the 304 kB-gzip win on initial load for everyone.
- **Suspense fallback re-mount on `fileUrl` change**: each lazy-loaded viewer's outer `Suspense` boundary will only display the fallback during the *initial* chunk fetch. Subsequent navigations between two PDFs reuse the same loaded component, and the inner `state={{ status: "loading" }}` flow from the impl drives the visual loading state. No additional risk vs the inline version once the chunk is cached.
- **No before/after cold-PDF delta exists** because the pre-split Phase 0 runtime baseline was not captured before Phase 1 shipped. The new runtime harness gives a post-split local baseline for future regression checks.
- **Vite still warns at the 500 kB chunk-size threshold** for the main bundle. This is the AppShell + workspaces + react-dom residual, addressed by Phase 3 (AppShell decomposition) and Phase 4 (route-level lazy workspaces). Not a regression; the threshold has been continuously warning since before this session.
