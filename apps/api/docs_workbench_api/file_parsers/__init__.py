from __future__ import annotations

from pathlib import Path

from .base import FileParseResult, FileParser
from .markdown import MarkdownParser, detect_renderer, extract_wikilink_targets, has_obsidian_syntax, parse_headings, slugify
from .text import TextParser
from .view_only import ViewOnlyParser


PARSERS: dict[str, FileParser] = {
    ".md": MarkdownParser(),
    ".txt": TextParser(),
    ".pdf": ViewOnlyParser(".pdf", "pdf"),
    ".docx": ViewOnlyParser(".docx", "docx"),
    ".xlsx": ViewOnlyParser(".xlsx", "spreadsheet"),
    ".csv": ViewOnlyParser(".csv", "spreadsheet"),
    ".html": ViewOnlyParser(".html", "html"),
    ".htm": ViewOnlyParser(".htm", "html"),
}

TEXT_DOC_EXTENSIONS = {".md", ".txt"}
VIEW_ONLY_DOC_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".csv", ".html", ".htm"}
TEXT_RENDERERS = {"markdown", "obsidian", "text"}
VIEW_ONLY_RENDERERS = {"pdf", "docx", "spreadsheet", "html"}
SUPPORTED_DOC_EXTENSIONS = set(PARSERS)


def parser_for(path: Path) -> FileParser:
    return PARSERS[path.suffix.lower()]


__all__ = [
    "FileParseResult",
    "FileParser",
    "MarkdownParser",
    "PARSERS",
    "SUPPORTED_DOC_EXTENSIONS",
    "TEXT_DOC_EXTENSIONS",
    "TEXT_RENDERERS",
    "TextParser",
    "VIEW_ONLY_DOC_EXTENSIONS",
    "VIEW_ONLY_RENDERERS",
    "ViewOnlyParser",
    "detect_renderer",
    "extract_wikilink_targets",
    "has_obsidian_syntax",
    "parse_headings",
    "parser_for",
    "slugify",
]
