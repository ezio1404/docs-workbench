from __future__ import annotations

from pathlib import Path

from .base import FileParseResult


class ViewOnlyParser:
    def __init__(self, extension: str, renderer: str) -> None:
        self.extension = extension
        self.renderer = renderer

    def parse(self, path: Path) -> FileParseResult:
        return FileParseResult(
            renderer=self.renderer,
            content="",
            raw_content="",
            line_count=0,
        )
