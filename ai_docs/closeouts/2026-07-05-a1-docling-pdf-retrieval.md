# A-1 finished: Docling installed + PDFs enter search/retrieve from the extraction cache

- **Date:** 2026-07-05
- **Status:** Complete

## Scope

Closed NEXT.md order-of-operations item 2 ("Finish A-1 — Docling install →
extend retrieval to PDFs"):

1. **A-1 install + exit criterion.** `uv sync --extra docling --extra dev`
   (docling 2.95.0); dropped a real 2-page PDF fixture at
   `apps/api/tests/fixtures/sample.pdf` (generated via headless Chromium
   print-to-pdf). Both previously-skipped docling tests now run for real —
   `test_docling_pdf_blocks_carry_pages` (the BE-PLAN A-1 exit criterion:
   page-anchored blocks from a real PDF) passes.
2. **Retrieval extension (the visible payoff).** View-only docs (PDF/DOCX/…)
   now enter the FTS index **from their fresh A-4 extraction cache** —
   job-driven, never eager: a PDF becomes searchable/citable only after
   `POST /api/extract` has cached it, and drops out when the file changes
   (stale key). Citations from extracted docs carry `page` + `engine`
   ("docling"), filling the Citation fields that were nullable-by-design since
   ai_docs/discussions/2026-06-28-citation-schema-decision.md.

## Changed files

- `apps/api/docs_workbench_api/extraction/cache.py` — `fresh_cache_metas()`:
  rel_path → newest cache sidecar whose (mtime_ns, size) matches the current
  scan; lets the indexer ingest extractions without knowing/loading the parser.
- `apps/api/docs_workbench_api/search_index.py` — SCHEMA_VERSION 2 → 3
  (auto-rebuild): chunks gain `page` + `engine`; `_current_indexable_docs()`
  = text docs ∪ fresh-cached extracted docs; `_index_extracted_file()` indexes
  the extractor's page-anchored blocks (block ordinal as `line`; title chunk
  from the filename stem); `search_page` selects + maps the new columns.
- `apps/api/docs_workbench_api/models.py` — `SearchMatch.page/engine`
  (nullable, extracted docs only).
- `apps/api/docs_workbench_api/retrieve.py` — citations pass through
  `page` and `engine` (markdown stays `"fts"`).
- `apps/api/tests/test_extraction.py` — stub-parser tests:
  extracted PDF is searchable + cited with page/engine; editing the PDF drops
  the stale extraction from the index.
- `apps/api/tests/fixtures/sample.pdf` — new 2-page text fixture.
- `apps/web/src/lib/generated/api-types.ts` — regenerated offline
  (`app.openapi()` → `openapi-typescript`); picks up extraction endpoints +
  new fields.
- `apps/web/src/components/AskSourcesPanel.tsx` — citation meta shows
  `p. N` instead of the meaningless block-ordinal `line N` when `page` is set.
- `NEXT.md`, `DECISIONS.md` — status + decision row.

## Verification

- `pytest apps/api/tests/` — **500 passed, 0 skipped** (was 496 + 2 docling
  skips; +2 new index tests, docling pair now real).
- End-to-end over HTTP on a scratch uvicorn (:8799, real docling): scan a
  vault containing `docs/sample.pdf` → `POST /api/extract` job `succeeded` →
  `POST /api/retrieve` returns `{path: docs/sample.pdf, page: 1,
  engine: "docling", rank: 1}`; a page-2 query cites `page: 2`. Stale-cache
  drop covered by test.
- `tsc --noEmit` + line-lint green.
- Not verified in-browser: the FE change is a one-line meta string; the live
  dev stack was not running. First real-vault use needs the live API
  restarted (it predates this code).

## Source of truth

- `NEXT.md` (item 2 closed), `ai_docs/discussions/2026-06-28-citation-schema-decision.md`
  (schema fields now populated), `DECISIONS.md` 2026-07-05 row.

## Remaining risk

- Docling provenance shape (`prov[0].page_no`) is read defensively; a docling
  2.x minor could shift it — the fixture test catches this on upgrade
  (version-keyed cache forces re-extract).
- Extracted chunks are FTS'd per block (paragraph-sized), so bm25 scores are
  not strictly comparable to markdown's per-line chunks; fine in practice,
  revisit only if PDF hits systematically over/under-rank.
- Clicking a PDF citation opens the view-only PDF viewer with no page jump
  (viewer has no page-anchor API today); the citation displays the page
  number instead. A-2 (OCR for scanned PDFs) still open — scanned PDFs yield
  no text blocks and stay title-only in the index.
