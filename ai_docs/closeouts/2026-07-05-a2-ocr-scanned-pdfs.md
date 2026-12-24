# A-2 done without a new dependency: docling's bundled rapidocr OCRs scanned PDFs; citations gain confidence

- **Date:** 2026-07-05 (same day as the A-1 closeout; second session)
- **Status:** Complete

## Scope

Closed NEXT.md's A-2 ("OCR fallback for images/scanned PDFs"). The gate said
"spike on a real scanned file first" — the spike killed the planned build:

- **Spike result:** docling ≥2.95 ships `rapidocr` (torch backend, models in
  the venv) as a hard dependency, and `PdfPipelineOptions.do_ocr` defaults to
  true. An image-only PDF OCR'd perfectly through the existing A-1 parser with
  zero changes. So there is **no separate RapidOCR parser lane** and **no
  `[ocr]` install** — the planned `rapidocr-onnxruntime` extra was repointed
  to a no-op alias with a comment.
- **What was actually built:** (1) `confidence` capture — docling's doc-level
  `ocr_score` (NaN → None for born-digital docs, so the field reads strictly
  as OCR quality) flows parser → A-4 cache meta → search index (schema v4,
  `confidence REAL` on chunks) → `SearchMatch.confidence` →
  `Citation.confidence`. (2) Image suffixes (`.png .jpg .jpeg .tiff .bmp
  .webp`) added to the docling lane — images ride the same OCR pipeline.

## Changed files

- `apps/api/docs_workbench_api/extraction/docling_parser.py` — `_SUFFIXES` +
  images; `extract()` keeps the ConversionResult and sets
  `confidence=_ocr_confidence(...)` (NaN-guarded, doc-level).
- `apps/api/docs_workbench_api/search_index.py` — SCHEMA_VERSION 3 → 4
  (auto-rebuild); chunks gain `confidence`; `_index_extracted_file` stamps the
  cache meta's confidence on every chunk; select/map plumb-through.
- `apps/api/docs_workbench_api/models.py` — `SearchMatch.confidence`.
- `apps/api/docs_workbench_api/retrieve.py` — citations pass `confidence`.
- `apps/api/pyproject.toml` — `ocr = []` no-op alias + rationale comment.
- `apps/api/tests/test_extraction.py` —
  `test_docling_ocr_reads_scanned_pdf_with_confidence` (A-2 exit criterion) +
  confidence assertion in the stub-parser index test.
- `apps/api/tests/fixtures/scanned.pdf` — image-only "scanned invoice"
  fixture (Pillow-rendered text image saved as PDF).
- `apps/web/src/lib/generated/api-types.ts` — regenerated offline.
- `NEXT.md`, `DECISIONS.md` — status + decision row.

## Verification

- `pytest apps/api/tests/` — **501 passed, 0 skipped** (+1 OCR exit test;
  fast because OCR models are already cached in the venv).
- E2E over HTTP on a scratch uvicorn (real OCR through the A-5 forkserver
  worker): scan vault with `docs/scanned.pdf` → extract job `succeeded` →
  `POST /api/retrieve` `"amount due"` → citation `page 1 · engine docling ·
  confidence 0.993` with the OCR'd snippet.
- `tsc --noEmit` + line-lint green. No FE UI change (confidence is in the
  types; displaying it has no ask yet).

## Source of truth

- `NEXT.md` (A-2 closed; Phase A done except optional A-3), `DECISIONS.md`
  2026-07-05 A-2 row, `ai_docs/discussions/2026-06-28-citation-schema-decision.md` (last
  citation field now populated).

## Remaining risk

- FTS queries are phrase-matched (`_fts5_phrase`), so multi-word queries only
  hit contiguous OCR text — pre-existing behavior, more visible on OCR'd
  prose. B-7 (hybrid/semantic) is the planned answer.
- Confidence is doc-level, not per-page/per-block; per-page scores exist in
  docling's report if ranking ever needs them (noted in code).
- rapidocr's default models are Chinese+English (PP-OCRv4) — fine for Latin
  text; other scripts unverified.
