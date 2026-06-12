# ADR-004: Extraction Lane for View-Only Formats

**Date:** 2026-05-22
**Status:** Accepted

---

## Context

Docs Workbench can render PDF, DOCX, XLSX, CSV, and HTML files in the reader, but returns empty extracted text for them. This means those formats cannot be searched, annotated, cited, or included in AI context. They are the largest single gap between the read-only viewer and a useful knowledge-work tool.

Three libraries cover the gap: Docling (PDF/DOCX/PPTX/HTML/XLSX via deep structural extraction), RapidOCR (scanned PDFs and images), and MarkItDown (EPUB, ZIP archives, audio transcripts). All three are large optional dependencies. Docling alone carries ~2 GB of transitive PyTorch weight.

The existing parser registry (`file_parsers/__init__.py`) already has a `ViewOnlyParser` stub that returns empty text. The sidecar directory `.airead/` is already used for annotations, bookmarks, and memory. The `ProcessPoolExecutor` is the correct isolation boundary because Docling and OCR are GIL-bound CPU work that cannot run in threads or FastAPI `BackgroundTasks` without blocking the event loop.

The existing PRD marks "Search, compare, annotations, or AI context for view-only formats" as a Won't Have. This ADR retires that constraint.

---

## Decision

Add an extraction lane behind three optional `[project.optional-dependencies]` extras:

1. **`[docling]`** — `DoclingParser` for PDF, DOCX, PPTX, HTML, XLSX. Falls back to `ViewOnlyParser` if the extra is not installed.
2. **`[ocr]`** — `RapidOcrParser` for scanned PDFs and images (`.png`, `.jpg`, `.jpeg`, `.tiff`). Also activated when Docling confidence per page falls below a threshold.
3. **`[markitdown]`** — `MarkitdownParser` for EPUB, archives, transcripts. LLM features are disabled by default.

All three parsers write to a **sidecar cache** at `.airead/cache/<rel_path>.extracted.md` and `.airead/cache/<rel_path>.{docling,ocr,markitdown}.json`, keyed by `(rel_path, mtime_ns, size, parser_name, parser_version)`. The cache key includes parser version so an upgrade invalidates stale entries.

All extraction runs in a **process-isolated `ProcessPoolExecutor`** (default tier). A job ledger at `.airead/jobs/jobs.sqlite3` tracks `created → queued → running → succeeded / failed / retrying / dead / cancelled` per job. The SSE event envelope is `{type, payload, ts}`, shared with the existing AI streaming surface.

Every search result and citation from extracted content carries `engine: Literal['markdown', 'docling', 'rapidocr', 'markitdown']` and `confidence: float | None` to distinguish trusted full-text from OCR-inferred text.

---

## Reasons

- **Local-first invariant.** Default install stays small (FastAPI + uvicorn + pydantic). Heavy deps are opt-in; a vault without `[docling]` installed keeps working exactly as before.
- **View-only formats are the largest product gap.** Annotating and searching a PDF corpus is the primary use case the tool cannot serve today.
- **Process isolation is required.** Docling and OCR block the GIL. FastAPI `BackgroundTasks` and threads both share the uvicorn process and will cause request stalls under load.
- **Sidecar cache amortizes cost.** Extraction is expensive (seconds to minutes per file). The cache key ensures re-extraction only on content or parser change; AI context queries hit the cache, not the parser.
- **Engine + confidence on citations is non-negotiable.** Users must be able to distinguish "markdown verbatim" from "OCR 0.7 confidence." Without this field, the citation API cannot be trusted for legal or compliance workflows.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| FastAPI `BackgroundTasks` for extraction | Blocks the uvicorn event loop under GIL-bound work; explicitly forbidden in cgp_7 §A-5 |
| Threads for extraction | Same problem — GIL contention blocks async handlers |
| Make Docling a mandatory dependency | ~2 GB transitive; breaks the local-first "small default install" invariant; most users never process PDFs |
| LLM-assisted OCR by default | Requires API key or local model; incompatible with Auth-None/localhost mode |
| Elasticsearch for extracted-text search | Adds a mandatory server; incompatible with local-first invariant |
| One monolithic `ExtractionParser` class | Breaks the opt-in extra model; can't install one without the others |

---

## Consequences

**Positive:**
- PDF, DOCX, PPTX, HTML, XLSX, scanned images become searchable, annotatable, and includable in AI context.
- The citation API gains `engine` and `confidence` fields that make retrieval provenance auditable.
- The job ledger enables progress reporting ("12 PDFs queued, 3 done, 1 failed") instead of opaque latency.

**Negative / Trade-offs:**
- Each extra adds a CI matrix slot (test suite must skip the extra's tests when the extra is not installed).
- `[docling]` pulls ~2 GB of PyTorch transitive dependencies into the optional install surface.
- Parser version drift silently serves stale extracted text if the cache key is not correctly pinned to `parser_version`.

**Risks:**
- Docling page model and pdfjs-dist page model may disagree on page boundaries; citations may point to the wrong page until validated against the rendered viewer.
- OCR error rates on low-quality scans may produce misleading search results; `confidence < 0.5` rows should be ranked lower or excluded by default.
- ProcessPoolExecutor memory pressure on large PDFs; mitigated by per-worker memory cap and `max_attempts=2` with backoff.

---

## Supersedes

PRD §4 "Won't Have" item: *"Search, compare, annotations, or AI context for view-only formats."* That constraint is retired as of this ADR. The extraction lane makes it available behind opt-in extras; the default tier behavior is unchanged.
