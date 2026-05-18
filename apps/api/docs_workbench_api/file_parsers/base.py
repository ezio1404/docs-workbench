from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from ..models import Heading


@dataclass(frozen=True)
class FileParseResult:
    renderer: str
    content: str
    raw_content: str
    line_count: int
    has_obsidian: bool = False
    frontmatter: str = ""
    headings: list[Heading] = field(default_factory=list)


class FileParser(Protocol):
    extension: str

    def parse(self, path: Path) -> FileParseResult:
        ...
