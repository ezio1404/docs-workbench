"""Docling parser lane (BE Phase A-1).

PDF / DOCX / PPTX / HTML / XLSX -> Markdown + page-anchored blocks, behind the
optional ``[docling]`` extra (~2GB PyTorch transitive). Two laziness rules keep
the dep-light lane working when docling is absent:

* registration (`parsers.py`) gates on :func:`docling_installed`, which uses
  ``find_spec`` — it never imports docling, so app startup pulls no PyTorch;
* the heavy ``DocumentConverter`` import happens inside :func:`_converter`, only
  on the first real ``extract()`` — which runs in the A-5 worker process, never
  a request handler (conversion blocks the GIL).

``version`` reads the installed dist metadata (no package import), so a docling
upgrade changes the A-4 cache key and forces a re-extract instead of serving
stale text.
"""

from __future__ import annotations

from functools import lru_cache
from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as _dist_version
from importlib.util import find_spec
from pathlib import Path

# ExtractionResult is imported lazily inside extract() (annotation is a string
# under `from __future__ import annotations`) so this module has no import-time
# edge back to parsers — parsers registers DoclingParser without a cycle.

# Docling's own supported set; passthrough owns the textual extensions, so these
# never overlap with the dep-light lane. Images ride the same OCR pipeline as
# scanned PDFs (A-2) — docling ≥2.95 bundles rapidocr as a hard dep, so there
# is no separate [ocr] install.
_SUFFIXES = {
    ".pdf", ".docx", ".pptx", ".html", ".htm", ".xlsx",
    ".png", ".jpg", ".jpeg", ".tiff", ".bmp", ".webp",
}


def docling_installed() -> bool:
    """True if the docling dist is importable — checked without importing it."""
    return find_spec("docling") is not None


@lru_cache(maxsize=1)
def _converter():
    # Heavy import deferred to first use (pulls PyTorch). One converter per
    # worker process; lru_cache makes it a process-local singleton.
    from docling.document_converter import DocumentConverter

    return DocumentConverter()


def _blocks_from(document) -> list[dict]:
    """Reading-order text blocks anchored to their source page.

    ponytail: uses docling's documented ``iterate_items()`` + ``prov[0].page_no``.
    Attribute names are read defensively (getattr) because the exact provenance
    shape shifts across docling 2.x minors — confirm page numbers on the first
    real PDF run (test_docling.py). Tables/figures carry no ``.text`` and are
    left to ``export_to_markdown`` for now; A-2 adds OCR-derived blocks.
    """
    blocks: list[dict] = []
    for item, _level in document.iterate_items():
        text = getattr(item, "text", None)
        if not text or not text.strip():
            continue
        prov = getattr(item, "prov", None) or []
        page = getattr(prov[0], "page_no", None) if prov else None
        label = getattr(item, "label", None)
        blocks.append({"page": page, "label": str(label) if label else None, "text": text})
    return blocks


class DoclingParser:
    name = "docling"

    @property
    def version(self) -> str:
        try:
            return _dist_version("docling")
        except PackageNotFoundError:  # pragma: no cover - registration gates this off
            return "0"

    def supports(self, suffix: str) -> bool:
        return suffix.lower() in _SUFFIXES

    def extract(self, path: Path) -> ExtractionResult:
        from .parsers import ExtractionResult

        conversion = _converter().convert(str(path))
        document = conversion.document
        return ExtractionResult(
            markdown=document.export_to_markdown(),
            blocks=_blocks_from(document),
            engine="docling",
            confidence=_ocr_confidence(conversion),
        )


def _ocr_confidence(conversion) -> float | None:
    """Doc-level OCR score from docling's confidence report (A-2).

    NaN means no OCR ran (born-digital text) → None, so `confidence` on a
    citation reads as "OCR quality" and nothing else. ponytail: doc-level
    score; per-page scores exist in report.pages if ranking ever needs them.
    """
    import math

    score = getattr(getattr(conversion, "confidence", None), "ocr_score", None)
    return float(score) if score is not None and not math.isnan(score) else None
