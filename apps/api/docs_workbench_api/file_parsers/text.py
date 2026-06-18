from __future__ import annotations

from pathlib import Path

from .base import FileParseResult


class TextParser:
    extension = ".txt"

    def parse(self, path: Path) -> FileParseResult:
        # utf-8-sig strips a leading BOM so it does not render as a stray
        # zero-width character at the start of the document.
        content = path.read_text(encoding="utf-8-sig", errors="replace")
        return FileParseResult(
            renderer="text",
            content=content,
            raw_content=content,
            line_count=len(content.splitlines()),
        )
