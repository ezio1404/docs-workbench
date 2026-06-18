from __future__ import annotations

from pathlib import Path
import re

from ..models import Heading
from .base import FileParseResult


HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
FENCE_RE = re.compile(r"^[ \t]*(?P<fence>`{3,}|~{3,})")
WIKILINK_RE = re.compile(r"(!)?\[\[([^\]]+)\]\]")
MARKDOWN_LINK_RE = re.compile(r"(!)?\[([^\]\n]+)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
REFERENCE_DEFINITION_RE = re.compile(r"^(\s{0,3}\[[^\]\n]+\]:\s*)(\S.*)$")
OBSIDIAN_CALLOUT_RE = re.compile(r"^>\s*\[![A-Za-z0-9_-]+\]")
OBSIDIAN_TAG_RE = re.compile(r"(^|[\s(])#[A-Za-z][A-Za-z0-9/_-]*")


def slugify(title: str) -> str:
    value = title.strip().lower()
    value = re.sub(r"^\d+(?:\.\d+)*\.?\s*", "", value)
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")


def split_frontmatter(content: str) -> tuple[str, str, int]:
    lines = content.splitlines()
    # A leading UTF-8 BOM (﻿) is not stripped by str.strip(), so guard
    # against it here in case content reaches this helper without BOM handling.
    if not lines or lines[0].lstrip("﻿").strip() != "---":
        return "", content, 1

    for index in range(1, len(lines)):
        if lines[index].strip() in {"---", "..."}:
            frontmatter = "\n".join(lines[1:index])
            body = "\n".join(lines[index + 1 :])
            return frontmatter, body, index + 2

    return "", content, 1


def iter_unfenced_lines(content: str, start_line: int = 1) -> list[tuple[int, str]]:
    lines: list[tuple[int, str]] = []
    active_fence: tuple[str, int] | None = None
    for line_number, line in enumerate(content.splitlines(), start=start_line):
        match = FENCE_RE.match(line)
        if match:
            fence = match.group("fence")
            marker = fence[0]
            width = len(fence)
            if active_fence is None:
                active_fence = (marker, width)
                continue
            active_marker, active_width = active_fence
            if marker == active_marker and width >= active_width:
                active_fence = None
                continue
        if active_fence is None:
            lines.append((line_number, line))
    return lines


def strip_inline_code(content: str) -> str:
    return re.sub(r"`+[^`]*`+", "", content)


def strip_markdown_link_destinations(content: str) -> str:
    reference_match = REFERENCE_DEFINITION_RE.match(content)
    if reference_match:
        return reference_match.group(1)

    output: list[str] = []
    index = 0
    while index < len(content):
        label_open = content.find("[", index)
        if label_open < 0:
            output.append(content[index:])
            break

        output.append(content[index:label_open])
        label_close = content.find("]", label_open + 1)
        if label_close < 0 or label_close + 1 >= len(content) or content[label_close + 1] != "(":
            output.append(content[label_open])
            index = label_open + 1
            continue

        destination_open = label_close + 1
        destination_close = content.find(")", destination_open + 1)
        if destination_close < 0:
            output.append(content[label_open])
            index = label_open + 1
            continue

        output.append(content[label_open : destination_open + 1])
        output.append(")")
        index = destination_close + 1

    return "".join(output)


def extract_wikilink_targets(content: str) -> list[str]:
    """Return unique wiki-link targets from content (excluding embedded images).

    `[[Target]]` → "Target"
    `[[Target|Alias]]` → "Target"  (alias stripped)
    `[[Target#Heading]]` → "Target"  (heading anchor stripped)
    `![[image.png]]` → skipped  (embedded file)
    """
    seen: set[str] = set()
    result: list[str] = []
    for _line_number, line in iter_unfenced_lines(content):
        for is_embed, raw_target in WIKILINK_RE.findall(line):
            if is_embed:
                continue
            target = raw_target.split("|")[0].split("#")[0].strip()
            if target and target not in seen:
                seen.add(target)
                result.append(target)
    return result


def has_obsidian_syntax(content: str) -> bool:
    return any(
        WIKILINK_RE.search(line)
        or OBSIDIAN_CALLOUT_RE.search(line)
        or OBSIDIAN_TAG_RE.search(strip_markdown_link_destinations(strip_inline_code(line)))
        for _line_number, line in iter_unfenced_lines(content)
    )


def parse_headings(content: str, start_line: int = 1) -> list[Heading]:
    headings: list[Heading] = []
    for line_number, line in iter_unfenced_lines(content, start_line=start_line):
        match = HEADING_RE.match(line)
        if not match:
            continue
        title = match.group(2).strip().strip("#").strip()
        headings.append(
            Heading(
                level=len(match.group(1)),
                title=title,
                line=line_number,
                slug=slugify(title),
            )
        )
    return headings


def detect_renderer(path: Path, content: str) -> tuple[str, bool]:
    if path.suffix.lower() == ".txt":
        return "text", False
    _frontmatter, body, _body_start_line = split_frontmatter(content)
    has_obsidian = has_obsidian_syntax(body)
    return ("obsidian" if has_obsidian else "markdown"), has_obsidian


class MarkdownParser:
    extension = ".md"

    def parse(self, path: Path) -> FileParseResult:
        # utf-8-sig transparently strips a leading BOM (and decodes plain
        # utf-8 unchanged) so frontmatter detection and the rendered body
        # are not broken by editors that prepend one.
        raw_content = path.read_text(encoding="utf-8-sig", errors="replace")
        frontmatter, body, body_start_line = split_frontmatter(raw_content)
        renderer, has_obsidian = detect_renderer(path, raw_content)
        return FileParseResult(
            renderer=renderer,
            content=body,
            raw_content=raw_content,
            line_count=len(raw_content.splitlines()),
            has_obsidian=has_obsidian,
            frontmatter=frontmatter,
            headings=parse_headings(body, start_line=body_start_line),
        )
