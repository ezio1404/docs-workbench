# FE Baseline Bundle and Entry-Path Audit

Date: 2026-05-20 (Asia/Manila)
Status: Complete for the local gate — bundle baseline plus synthetic mixed-format runtime metrics are captured. Real-user vault rerun remains recommended before making product-level performance claims.

Parent plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) Phase 0.
Policy precedence: FE-PLAN §Phase 0 names `ai_docs/closeouts/<date>-fe-baseline-bundle.md` as the artifact path; per `docs/3-dev/ai-documentation-policy.md` the routing table puts performance baselines under `ai_docs/performance/`. Policy wins. The plan path should be amended (or treated as a synonym for this file).

## Scope

- In: static bundle measurement of `apps/web` after a fresh production build, entry-path synchronous-import audit, "should be / should not be in initial chunk" classification, visualizer artifacts (treemap HTML + raw JSON), and the follow-up local runtime capture.
- Out: repeated statistics on a real user vault. The committed runtime numbers below use a generated synthetic mixed-format fixture so Phase 4 has a local baseline, but they should not be treated as real-world latency claims.

## Bundle Numbers (fresh build 2026-05-20)

Build command: `pnpm --filter @docs-workbench/web build` (vite 6.4.2, 1800 modules transformed, 5.31 s).

Initial-chunk JS (the single `<script type="module">` referenced from `dist/index.html`):

| File | Raw | Gzip (9) | Brotli (11) |
|---|---:|---:|---:|
| `dist/assets/index-CeLA6zSG.js` | 1,651,904 B (1.58 MiB) | **519,020 B (507 KiB)** | **430,459 B (420 KiB)** |
| `dist/assets/index-Bp6v7sU0.css` | 51,777 B (51 KiB) | 10,132 B | 8,723 B |
| `dist/index.html` | 399 B | 268 B | 176 B |

Lazy-by-design asset (loaded by `pdfjs-dist` at runtime as a Web Worker, only after a PDF reader opens; not in the initial-load critical path):

| File | Raw | Gzip (9) | Brotli (11) |
|---|---:|---:|---:|
| `dist/assets/pdf.worker-B1D2UnXD.mjs` | 2,161,149 B (2.06 MiB) | 458,789 B (448 KiB) | 365,159 B (357 KiB) |

Initial-load total (HTML + CSS + JS, no worker, no fonts): **529,420 B gzip / 439,358 B brotli** delivered before any code runs.

"Largest 10 chunks by gzip size" (per FE-PLAN §3 Phase 0): not meaningful in current state — there are exactly two JS artifacts (main bundle + pdf.worker), one CSS, one HTML. The build emits **no code-split chunks**. Vite warns explicitly: "Some chunks are larger than 500 kB after minification. Consider: Using dynamic import() to code-split the application." This is the dominant Phase 0 finding.

## What Is Inside The Initial Chunk

Per-module bytes from the visualizer (`2026-05-20-fe-baseline-bundle.json`, post-tree-shake source bytes per module — the per-module sum exceeds the chunk size because it counts overlapping ESM source before bundling deduplication; treat as **relative weight** within the 519 KB gzip chunk):

| Module | Gzip B | Brotli B | Raw B |
|---|---:|---:|---:|
| `xlsx@0.18.5/xlsx.mjs` | 179,657 | 145,456 | 710,306 |
| `pdfjs-dist@5.7.284/build/pdf.mjs` | 164,335 | 129,970 | 805,757 |
| `react-dom@19.2.6/cjs/react-dom-client.production.js` | 95,428 | 77,782 | 552,879 |
| `jszip@3.10.1/dist/jszip.min.js` *(transitive of docx-preview)* | 28,564 | 25,303 | 97,743 |
| `docx-preview@0.3.7/dist/docx-preview.mjs` | 26,574 | 22,991 | 150,217 |
| `src/app/AppShell.tsx` | 20,351 | 17,690 | 112,905 |
| `dompurify@3.4.3/dist/purify.es.mjs` | 19,609 | 16,998 | 72,855 |
| `entities@4.5.0/lib/esm/generated/decode-data-html.js` | 19,434 | 15,910 | 47,687 |
| `tailwind-merge@2.6.1/dist/bundle-mjs.mjs` | 12,429 | 10,564 | 72,015 |
| `@floating-ui/dom@1.7.6` + `@floating-ui/core@1.7.5` | 13,123 | 11,382 | 52,921 |
| `src/lib/markdown/index.ts` | 6,254 | 5,475 | 24,087 |
| `markdown-it@14.1.1/lib/index.mjs` + helpers | ~14,000 | ~12,000 | ~40,000 |

**The four heavy view-only viewer libraries — `xlsx`, `pdfjs-dist` (loader, not worker), `docx-preview`, `jszip` — account for ~399 KB gzip out of the 519 KB gzip initial chunk (~77%).** Users who never open a PDF, DOCX, or XLSX still pay this on cold load today.

## Entry-Path Synchronous-Import Audit

```
src/main.tsx
  └── installReaderPerfCollector  (src/features/reader-cache/readerPerfCollector)
  └── src/App.tsx  (52 lines, eager imports only)
        └── providers: Theme, CommandPalette, Vault, Workspace, Reader, Compare,
            Search, ReaderResourceCache, Marks
        └── src/app/AppShell.tsx  (2,729 lines, eager imports for ALL of:)
              ├── AIChatProvider/AIChatDrawerHost                (features/ai/*)
              ├── CommandPalette
              ├── ComparePage, ComparePanel                       (CompareWorkspace.tsx)
              ├── DocumentTree
              ├── FirstRunState
              ├── ImageLightbox
              ├── LineageNotice
              ├── AskWorkspace
              ├── ReaderPage, AnnotationsPanel, BookmarksPanel,
              │   Outline                                          (ReaderWorkspace barrel)
              ├── ReaderLibraryPanel, ReaderSectionSummary,
              │   ReaderTabs
              ├── SearchWorkspace
              ├── ui/button, ui/input
              └── lib/api (server client, eager — OK)

Transitive heavy lib eager-imports (verified):
  components/view-only/PdfViewer.tsx       :3 import * as pdfjsLib from "pdfjs-dist"
  components/view-only/PdfViewer.tsx       :4 import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.mjs?url"
  components/view-only/DocxViewer.tsx      :2 import { renderAsync } from "docx-preview"
  components/view-only/SpreadsheetViewer.tsx :3 import * as XLSX from "xlsx"

ViewOnlyReaders.tsx (and components/view-only/index.ts barrel) re-export ALL
four viewers, and AppShell imports `ReaderPage` etc. from
@/components/ReaderWorkspace, which transitively pulls the view-only barrel
through the reader surface — so the heavy libs are in the initial chunk via
this chain even though they are only needed when a PDF/DOCX/XLSX is opened.

markdown-it plugin sites: NONE. `lib/markdown/index.ts` is the sole import
site for `markdown-it` and `dompurify`; no `markdown-it-*` plugin imports
exist in the tree. (Markdown rendering is on every primary surface, so the
base lib staying in the initial chunk is appropriate.)
```

## "Should Be In Initial Chunk" (target post-Phase 1)

Justified because every primary route needs them:

- `react`, `react-dom`
- `src/main.tsx`, `src/App.tsx`, the providers tree
- `src/app/AppShell.tsx` (after Phase 3 reduces it to ≤200 lines)
- `src/lib/api`, `src/lib/urlState` (during Phase 4 transition), `src/lib/markdown` + `markdown-it` + `dompurify` (used on every surface)
- `src/lib/utils`, `tailwind-merge`, `clsx`, `class-variance-authority`
- `lucide-react` icons used by the shell chrome (this needs a follow-up to confirm only-shell icons load eagerly; many icons today come in through AppShell's single import)
- `@radix-ui/react-popover`, `@floating-ui/*` if the popover is shell-level
- `src/features/reader-cache/*` (cache scheduler is shell-level)
- `src/features/ai/AIChatProvider` reducer + types (per FE-PLAN §1.2: reducer/SSE stays as-is)

## "Should NOT Be In Initial Chunk" (Phase 1 + Phase 4 targets)

Each item below is in the bundle today and should move out:

| Module | Move target | Phase |
|---|---|---|
| `pdfjs-dist` (`pdf.mjs` loader) | dynamic `import()` from `components/view-only/PdfViewer.tsx`; wrap with `PdfReader.lazy.tsx` shell + `<Suspense>` | 1 |
| `docx-preview` (+ `jszip` transitive) | dynamic `import()` from `components/view-only/DocxViewer.tsx`; wrap with `DocxReader.lazy.tsx` | 1 |
| `xlsx` | dynamic `import()` from `components/view-only/SpreadsheetViewer.tsx`; wrap with `XlsxReader.lazy.tsx` | 1 |
| `components/AskWorkspace.tsx` | route component for `/ask`, `lazyRouteComponent(() => import(...))` | 4 |
| `components/CompareWorkspace.tsx` (ComparePage, ComparePanel) | route component for `/compare` | 4 |
| `components/SearchWorkspace.tsx` | route component for `/search` | 4 |
| `components/ReaderWorkspace` barrel (ReaderPage, marks panels, Outline, view-only re-exports) | route component for `/reader`; the view-only re-exports stop being a barrel and route to lazy shells | 1 + 4 |

The `pdf.worker.mjs` Web Worker artifact does not need to move — it is already a separate file loaded only when pdfjs initializes.

## Initial-Chunk Floor (estimate after Phase 1 only)

If we removed `xlsx` + `pdfjs-dist` loader + `docx-preview` + `jszip` from the initial chunk (Phase 1 alone, no router):

- Eager-import per-module gzip removed: ~399 KB (of 519 KB).
- Post-Phase 1 initial JS gzip estimate: **~120–160 KB** (range covers compression-recovery non-linearity — sum-of-parts is not an exact bundle prediction; the visualizer JSON is the source for the post-Phase 1 actual).

This is the measurable Phase 1 win. The exact post-Phase 1 number is a Phase 1 acceptance-gate output, not a Phase 0 prediction; recorded here only to size the prize.

## Runtime Numbers (synthetic mixed-format fixture, 2026-05-20)

Status: captured on a generated local fixture, not a real user vault.

Fixture generator: `tools/create-runtime-metrics-fixture.py`
Fixture path: `/tmp/docs-workbench-runtime-vault`
Measurement harness: `tools/runtime-metrics-cdp-measure.cjs`
Command:

```bash
node tools/runtime-metrics-cdp-measure.cjs \
  --fixture /tmp/docs-workbench-runtime-vault \
  --url http://127.0.0.1:5173 \
  --cdp http://127.0.0.1:9333
```

Fixture contents scanned by the UI:

- `README.md`
- `base/review.md`
- `codex/review.md`
- `guides/markdown-with-image.md`
- `view-only/sample-10-page.pdf`
- `view-only/sample-word.docx`
- `view-only/sample-workbook.xlsx`
- `.airead/sessions/runtime-fixture-session.json` exists as the saved Ask-session sidecar.

Single-run local timings:

| Surface | Timing |
|---|---:|
| Cold `/reader` app shell ready | 194.4 ms |
| DOMContentLoaded | 130.1 ms |
| First contentful paint | 212.0 ms |
| Load event end | 131.8 ms |
| Total blocking time approximation | 0.0 ms |
| Cold reader document first paint | 39.6 ms |
| Warm reader cache document paint | 22.2-23.4 ms |
| Marks hydration | 22.5-27.1 ms |
| Search time to first hit (`runtime-marker`) | 14.7 ms, 3 ranked matches |
| Compare time to first result (`base/review.md` vs `codex/review.md`) | 16.0 ms |
| Cold PDF first page rendered | 624.6 ms |
| DOCX viewer ready | 378.5 ms |
| XLSX viewer ready | 396.1 ms |

Reader perf summary:

- `click_to_document_paint_ms`: count 3, max 39.6 ms, p50 23.4 ms, p95 39.6 ms.
- `coldDocumentFirstPaint`: count 1, p95 39.6 ms.
- `warmCacheDocumentPaint`: count 2, p50 22.2 ms, p95 23.4 ms.
- `marksHydration`: count 2, p50 22.5 ms, p95 27.1 ms.
- Prefetch: 1 adjacent-reader-tab hit, 0 waste, 0 cancellations.
- SWR: 4 `notModified`, 0 revalidated.

Gate interpretation: FE-PLAN Phase 0 now has committed runtime numbers for the local synthetic format mix, so Phase 4 may begin. These numbers are a development gate, not a product benchmark. Before publishing or relying on user-facing performance claims, rerun this harness against a real representative vault and record the second dataset.

## Real-Vault Rerun Procedure

1. Stage a real representative vault containing at least: one PDF (≥10 pages), one DOCX, one XLSX with multiple sheets, one Markdown document with images, and one previously saved Ask session.
2. Start the local stack if it is not already running: `./docs-workbench-run`.
3. Launch cached Chromium with CDP on `127.0.0.1:9333`.
4. Run `tools/runtime-metrics-cdp-measure.cjs` with `--fixture <real-vault-path>`.
5. Record the real-vault numbers next to the synthetic dataset above. Keep both; they answer different questions.

## Changed Files

- `ai_docs/performance/2026-05-20-fe-baseline-bundle.md` — this file.
- `ai_docs/performance/2026-05-20-fe-baseline-bundle.html` — treemap visualizer report.
- `ai_docs/performance/2026-05-20-fe-baseline-bundle.json` — raw bundle data (chunk + per-module sizes).
- `tools/create-runtime-metrics-fixture.py` — synthetic mixed-format vault generator.
- `tools/runtime-metrics-cdp-measure.cjs` — local CDP runtime measurement harness.
- `apps/web/src/features/performance/runtimeMarks.ts` — small wrapper for browser performance marks/measures.
- `apps/web/src/features/search/SearchProvider.tsx` — marks request and first search result.
- `apps/web/src/features/compare/useCompareInteractions.ts` — marks request and first compare result.
- `apps/web/dist/**` — fresh build output (build artifact; not for commit).

## Verification

- `pnpm --filter @docs-workbench/web build` — passed (5.31 s, 1800 modules, vite 6.4.2). Build warning recorded: "Some chunks are larger than 500 kB after minification."
- `npx --yes vite-bundle-visualizer -o ... --template treemap` — passed; HTML artifact written.
- `npx --yes vite-bundle-visualizer -o ... --template raw-data` — passed; JSON artifact written.
- Per-asset gzip / brotli computed via `node -e "zlib.gzipSync(..., {level:9}); zlib.brotliCompressSync(..., {quality:11})"` on the dist files. Matches vite's own reported gzip within ±0.2%.
- Entry-path import audit: verified by `grep -rE '^import .* from "(markdown-it|dompurify|pdfjs-dist|docx-preview|xlsx)"'` and direct reads of `main.tsx`, `App.tsx`, `app/AppShell.tsx` (header), `components/view-only/*.tsx`.
- Runtime metrics: `node tools/runtime-metrics-cdp-measure.cjs --fixture /tmp/docs-workbench-runtime-vault --url http://127.0.0.1:5173 --cdp http://127.0.0.1:9333` — passed against running local stack and cached Chromium CDP.
- `pnpm --filter @docs-workbench/web lint` — passed after instrumentation/tooling changes.
- `pnpm --filter @docs-workbench/web build` — passed after instrumentation/tooling changes.
- `pnpm run smoke` — passed after instrumentation/tooling changes.
- `git diff --check` — passed.

## Source Of Truth

- Plan: [`../_ONGOING/upgrade-plan/FE-PLAN.md`](../_ONGOING/upgrade-plan/FE-PLAN.md) — Phase 0.
- Policy: [`../../docs/3-dev/ai-documentation-policy.md`](../../docs/3-dev/ai-documentation-policy.md) — placement of this file under `ai_docs/performance/` rather than the plan's named `ai_docs/closeouts/` path.
- Prior reader-perf instrumentation: [`2026-05-16-reader-performance-phase-7-live-measurement.md`](./2026-05-16-reader-performance-phase-7-live-measurement.md).

## Remaining Risk

- Phase 0 acceptance gate is cleared for the local synthetic fixture. It is not a real-user benchmark; rerun on a real representative vault before making user-facing latency claims.
- The visualizer's per-module byte sum (818 KB gzip across all leaves) exceeds the actual built chunk gzip (519 KB) because the visualizer measures pre-bundle ESM source per module; the actual chunk is the bundled+deduplicated result. Reported per-module numbers should be read as **relative weight**, not as additive bytes. The bundled chunk gzip (519 KB) is the number to compare against in Phase 1.
- `lucide-react` icon import strategy was not deeply audited. AppShell pulls many icons; if `lucide-react` is tree-shaken correctly, that's fine, but a Phase 3 deliverable should re-confirm this once AppShell is decomposed.
- `dist/` regeneration may shift the chunk hash on the next build; treat the filenames `index-CeLA6zSG.js`, `index-Bp6v7sU0.css`, `pdf.worker-B1D2UnXD.mjs` as snapshot-only.
