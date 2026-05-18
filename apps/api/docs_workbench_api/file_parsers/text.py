from __future__ import annotations

from pathlib import Path

from .base import FileParseResult


class TextParser:
    extension = ".txt"

    def parse(self, path: Path) -> FileParseResult:
        content = path.read_text(encoding="utf-8", errors="replace")
        return FileParseResult(
            renderer="text",
            content=content,
            raw_content=content,
            line_count=len(content.splitlines()),
        )
