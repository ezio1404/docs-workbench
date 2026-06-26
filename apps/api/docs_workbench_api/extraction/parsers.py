"""Extraction parsers (BE Phase A).

The passthrough parser proves the extraction lane end-to-end with zero heavy
dependencies. Docling (A-1, behind ``[docling]``) and RapidOCR (A-2, behind
``[ocr]``) register here later as drop-in parsers, keyed by the same
``(name, version)`` the sidecar cache (A-4) uses, so adding them never touches
the cache or job plumbing.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol, runtime_checkable


@dataclass(frozen=True)
class ExtractionResult:
    markdown: str
    blocks: list[dict]  # structured artifact; line/page-anchored once Docling lands
    engine: str
    confidence: float | None = None


@runtime_checkable
class Parser(Protocol):
    name: str
    version: str

    def supports(self, suffix: str) -> bool: ...
    def extract(self, path: Path) -> ExtractionResult: ...


_PASSTHROUGH_EXTS = {".md", ".markdown", ".txt", ".text", ".rst", ".csv", ".log"}


class PassthroughParser:
    """Reads already-textual files verbatim. No structure inference beyond a
    single whole-file block — enough to exercise the cache + job seams."""

    name = "passthrough"
    version = "1"

    def supports(self, suffix: str) -> bool:
        return suffix.lower() in _PASSTHROUGH_EXTS

    def extract(self, path: Path) -> ExtractionResult:
        text = path.read_text(encoding="utf-8", errors="replace")
        line_count = text.count("\n") + (1 if text and not text.endswith("\n") else 0)
        blocks = [{"line_start": 1, "line_end": max(1, line_count), "text": text}]
        return ExtractionResult(markdown=text, blocks=blocks, engine="markdown")


# ponytail: list registry — swap to entry-points only if the parser count grows.
_REGISTRY: list[Parser] = [PassthroughParser()]

# A-1: append the Docling lane only when the [docling] extra is installed. The
# import below pulls no PyTorch — docling_installed() uses find_spec, and
# DoclingParser defers the heavy import to first extract() — so the dep-light
# lane keeps working unchanged when docling is absent.
from .docling_parser import DoclingParser, docling_installed  # noqa: E402

if docling_installed():
    _REGISTRY.append(DoclingParser())


def parser_for_suffix(suffix: str) -> Parser | None:
    return next((p for p in _REGISTRY if p.supports(suffix)), None)


def parser_by_name(name: str) -> Parser | None:
    return next((p for p in _REGISTRY if p.name == name), None)


if __name__ == "__main__":
    # Self-check: passthrough round-trips text and reports a sane block range.
    import tempfile

    with tempfile.TemporaryDirectory() as d:
        f = Path(d) / "note.md"
        f.write_text("# Title\n\nbody\n", encoding="utf-8")
        result = PassthroughParser().extract(f)
        assert result.markdown == "# Title\n\nbody\n"
        assert result.engine == "markdown"
        assert result.blocks[0]["line_start"] == 1
        assert parser_for_suffix(".md") is not None
        assert parser_for_suffix(".pdf") is None
        assert parser_by_name("passthrough") is not None
    print("parsers self-check ok")
