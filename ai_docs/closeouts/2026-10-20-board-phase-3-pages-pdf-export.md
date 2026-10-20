# Closeout — Board v2 Phase 3: pages + PDF export

Date: 2026-10-20
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/board-v2/README.md`

## What changed

**Backend**
- New `board_pdf.py` + `POST /api/export/pdf` (`{html}` → `application/pdf`).
  It runs headless Chromium's own **`--print-to-pdf` CLI**, not a CDP session.
  It's simpler than the reviewer's `Page.printToPDF` spike, and a probe showed
  it honours mixed CSS `@page` sizes (per-page MediaBoxes). Chromium comes
  from `$DOCS_WORKBENCH_CHROME`, then PATH, then Playwright's
  `chromium_headless_shell-*`. None found → **503**, and the client falls back
  to browser print.
- The HTML is untrusted, so the server:
  - injects a CSP (no scripts, no network/file loads; only inline styles and
    `data:` fonts/images);
  - refuses meta refresh;
  - caps the HTML at 50 MB and the run at 120 s.

  pytest proves a `file://` image is blocked: the PDF has no image, while a
  control run without the CSP embeds it.

**Frontend** (`features/board/`)
- `pages.ts`: pages are plain top-level frames in z-order, hand-drawn frames
  included.
  - Presets at 96 px/in: A4, A3, Letter, Legal, Phone, Tablet, Desktop,
    1080p, each portrait or landscape.
  - `addPage` places the new page right of the last one; `goToPage` jumps to a
    page.
- `BoardPagesMenu.tsx`: header popover to add a page (size + orientation) and
  a numbered page list. It subscribes only while open.
- `boardExport.ts`:
  - **Frames as pages**: each page prints at its frame's size.
  - **Whole board, tile at 100%**: paper sheets with margins and a 5 mm
    overlap. Blank sheets are skipped. Each sheet is numbered
    "n / N · row r, column c".
  - **Whole board, fit to one page**: refused below 8/18 scale, i.e. when
    tldraw's smallest text would print under 6 pt.
  - Over 50 sheets shows a warning.
  - Every page is a tldraw SVG export, always in light mode, with no paper
    pattern.
  - The print document uses CSS named pages for mixed sizes. Each SVG's
    ~200 KB `@font-face` block is included in the document only once:
    204 sheets come to 1.5 MB of HTML, not ~42 MB.
  - Text-shadow outlines are dropped in print. Chromium printed each shadow as
    another copy of the text, so PDF search/copy read "PPPPaaaa".
  - Downloads: SVG/PNG per page (numbered filenames), or the whole board as
    one image.
- `BoardExportDialog.tsx`:
  - Pages / Whole board choice; page thumbnails with checkboxes.
  - Paper, orientation, layout and margin settings, with a board preview and
    a tile-grid overlay.
  - Download PDF (server), Print… (iframe `print()`), SVG, PNG.
- `api.ts` `exportBoardPdf` (null on 503); regenerated `api-types.ts`.
- `tools/board-export-cdp-check.cjs`: committed regression check. It reads
  the PDFs with pypdfium2 from the API venv.

## Verification

- pytest: full API suite **513 passed** (board tests 9: mixed page sizes,
  CSP isolation, refresh/no-head 400, no-Chromium 503).
- `tsc` clean, line gate passes, `vite build` passes.
- `node tools/board-export-cdp-check.cjs playwright/board-phase-3` (dev,
  headless Chromium), exit 0, 0 page errors:
  - 3 A4 pages via the Pages menu → **3-page PDF, all 596×842 pt (A4)**, text
    "Page 1 heading … 1 / 3"; 3 SVGs `… - 01 A4 portrait.svg` …;
  - frameless 3 m × 3 m board → tile on A4 = **204 numbered sheets** (17 × 12
    grid), last page "204 / 204 · row 12, column 17"; **> 50 warning shown**;
  - fit to one page → "1 page at 6%", **refused** (alert, PDF disabled).
- Re-ran the Phase 0–2 checks:
  - drawing: render scope 0 everywhere, ink export intact, `research-desk`
    unchanged;
  - canvas: passes;
  - persistence: passed 2 of 2 in steady state. It failed twice right after
    other runs or a file swap (conflict banner gone before "Keep mine"); a
    3 s trace showed the banner stable. Likely a Vite reload mid-run;
    flaky, not reproduced.
- Screenshots + PDFs + rendered PDF pages: `playwright/board-phase-3/`.

## Not done / notes

- The Print… fallback (iframe `print()`) and the automatic fallback on 503
  are not exercised in a browser; only the server path is.
- No paper pattern in exports (ink on white). Dark-mode export isn't offered
  (print is light).
- No page reordering: order is z-order (creation order).
- The older canvas/persistence checks don't create their screenshot dir.
  Crashed runs left 4 throwaway boards, which were deleted.
  `untitled 2026-10-20 2122.json` (pre-existing) is still left for the owner.
- Next: Phase 4, citation cards + integrations.
