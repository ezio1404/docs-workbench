from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import threading
import time
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote, urlparse

from .file_parsers import (
    SUPPORTED_DOC_EXTENSIONS,
    TEXT_DOC_EXTENSIONS,
    VIEW_ONLY_DOC_EXTENSIONS,
    FileParseResult,
    detect_renderer,
    extract_wikilink_targets,
    has_obsidian_syntax,
    parse_headings,
    parser_for,
    slugify,
)
from .metadata import build_frontmatter_metadata, build_path_metadata
from .models import (
    AssetSummary,
    ComparePane,
    CompareResult,
    DocumentPagination,
    DocumentSummary,
    Heading,
    MetadataField,
    MissingSibling,
    ReadResult,
    ScanResult,
    SearchHighlight,
    SearchMatch,
    SearchResultPage,
)
from .versions import discover_versions, versions_enabled


ASSET_EXTENSIONS = {".avif", ".css", ".gif", ".jpeg", ".jpg", ".png", ".svg", ".webp"}
AIREAD_DIR = ".airead"
IGNORED_SCAN_DIR_NAMES = {
    ".cache",
    ".git",
    ".hg",
    ".mypy_cache",
    ".next",
    ".nox",
    ".nuxt",
    ".parcel-cache",
    ".pytest_cache",
    ".ruff_cache",
    ".svn",
    ".tox",
    ".turbo",
    ".venv",
    ".vite",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "env",
    "htmlcov",
    "node_modules",
    "out",
    "site-packages",
    "target",
    "venv",
}
COMPARE_MODES = {"side-by-side", "diff", "headings", "tables"}
TABLE_SEPARATOR_RE = re.compile(r"^\s*\|?[\s:\-|]+\|[\s:\-|]*$")
FRONTMATTER_SCALAR_RE = re.compile(r"^([A-Za-z0-9_-]+):\s*(.*)$")
WINDOWS_DRIVE_PATH_RE = re.compile(r"^([A-Za-z]):(?:/|$)(.*)$")
LEADING_TITLE_PREFIX_RE = re.compile(r"^(?:\d{4}[-_]\d{2}[-_]\d{2}[-_]+|\d+[-_]+)")
CAMEL_BOUNDARY_RE = re.compile(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])")
SEARCH_SNIPPET_RADIUS = 72
TITLE_ACRONYMS = ("AI", "API", "OCR", "RAG", "PDF", "CSV", "JSON", "UI", "UX", "LLM", "VLM", "IDP")


class VaultError(ValueError):
    """Raised when a requested local path cannot be resolved safely."""


class VaultConflictError(Exception):
    def __init__(self, current_version_token: str, current_etag: str, conflict_kind: str) -> None:
        super().__init__(f"Version conflict: {conflict_kind}")
        self.current_version_token = current_version_token
        self.current_etag = current_etag
        self.conflict_kind = conflict_kind


def version_token_from_stat(suffix: str, mtime_ns: int, size: int) -> str:
    suffix = suffix.lower()
    if suffix == ".md":
        parser_name = "markdown"
    elif suffix == ".txt":
        parser_name = "text"
    else:
        parser_name = "default"
    raw = f"{mtime_ns}:{size}:{parser_name}:1"
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def compute_version_token(path: Path) -> str:
    stat = path.stat()
    return version_token_from_stat(path.suffix, stat.st_mtime_ns, stat.st_size)


def source_for(rel_path: str) -> str:
    parts = rel_path.split("/")
    return parts[0] if len(parts) > 1 else "."


def is_airead_path(rel_path: str) -> bool:
    return str(rel_path).strip().replace("\\", "/").lstrip("/").split("/", 1)[0] == AIREAD_DIR


def is_ignored_scan_dir(path: str | Path) -> bool:
    name = Path(path).name.lower()
    return name == AIREAD_DIR or name in IGNORED_SCAN_DIR_NAMES or name.endswith(".egg-info")


def iter_scan_files(root: Path):
    if is_ignored_scan_dir(root):
        return
    for dir_path, dir_names, file_names in os.walk(root):
        dir_names[:] = sorted(name for name in dir_names if not is_ignored_scan_dir(name))
        base = Path(dir_path)
        for file_name in sorted(file_names):
            yield base / file_name


def iter_scan_empty_dirs(root: Path) -> list[str]:
    """Relative paths of directories whose whole subtree holds no files.

    Top-down walk that prunes ignored dirs (.airead, .git, node_modules, …) the
    same way ``iter_scan_files`` does, so they never leak into the tree. A dir is
    "empty" when no file exists anywhere beneath it; this lets freshly created or
    genuinely empty folders surface even before they hold any documents."""
    if is_ignored_scan_dir(root):
        return []
    all_dirs: list[str] = []
    dirs_with_files: set[str] = set()
    for dir_path, dir_names, file_names in os.walk(root):
        dir_names[:] = sorted(name for name in dir_names if not is_ignored_scan_dir(name))
        base = Path(dir_path)
        if base != root:
            all_dirs.append(base.relative_to(root).as_posix())
        if file_names:
            cursor = base
            while True:
                dirs_with_files.add("" if cursor == root else cursor.relative_to(root).as_posix())
                if cursor == root:
                    break
                cursor = cursor.parent
    return sorted(rel for rel in all_dirs if rel not in dirs_with_files)


def is_same_named_file_in_sibling_folder(base_path: str, candidate_path: str) -> bool:
    base = Path(base_path)
    candidate = Path(candidate_path)
    if base.parent == Path("."):
        return candidate == base
    if candidate == base:
        return True
    if candidate.name != base.name:
        return False
    if candidate.parent == Path("."):
        return False
    return candidate.parent != base.parent and candidate.parent.parent == base.parent.parent


def validate_sibling_selection(rel_paths: list[str]) -> None:
    if len(rel_paths) < 2:
        raise VaultError("Choose at least two files to compare")
    parents = [Path(rel_path).parent for rel_path in rel_paths]
    names = {Path(rel_path).name for rel_path in rel_paths}
    if len(names) != 1:
        raise VaultError("Selected compare files must have the same file name")
    if any(parent == Path(".") for parent in parents):
        raise VaultError("Selected compare files must be inside sibling folders")
    if len(set(parents)) != len(parents):
        raise VaultError("Choose one file per sibling folder")
    if len({parent.parent for parent in parents}) != 1:
        raise VaultError("Selected compare folders must be siblings")


def normalize_title(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", value.lower())).strip()


def markdown_cell(value: str) -> str:
    return value.replace("|", "\\|").replace("\n", " ").strip()


def clean_frontmatter_scalar(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in {"'", '"'}:
        return cleaned[1:-1].strip()
    return cleaned


def titlecase_token(value: str) -> str:
    lowered = value.lower()
    for acronym in TITLE_ACRONYMS:
        acronym_lower = acronym.lower()
        if lowered == acronym_lower:
            return acronym
        if lowered.endswith(acronym_lower) and len(lowered) > len(acronym_lower):
            return f"{titlecase_token(value[: -len(acronym)])}{acronym}"
        if lowered.startswith(acronym_lower) and len(lowered) > len(acronym_lower):
            return f"{acronym}{titlecase_token(value[len(acronym):])}"
    return value[:1].upper() + value[1:].lower()


def formatted_filename_title(name: str) -> str:
    stem = Path(name).stem
    clean = LEADING_TITLE_PREFIX_RE.sub("", stem)
    spaced = re.sub(r"[-_]+", " ", clean)
    tokens: list[str] = []
    for token in spaced.split():
        tokens.extend(part for part in CAMEL_BOUNDARY_RE.split(token) if part)
    title = " ".join(titlecase_token(token) for token in tokens)
    return re.sub(r"\s+", " ", title).strip() or stem or name


def document_display_title(name: str, parsed: FileParseResult) -> tuple[str, str]:
    fields = frontmatter_scalars(parsed.frontmatter)
    for key in ("sidebar_label", "title", "pagination_label"):
        value = fields.get(key, "").strip()
        if value:
            return value, f"frontmatter.{key}"
    if parsed.headings:
        return parsed.headings[0].title, "heading"
    return formatted_filename_title(name), "filename"


def search_title_for(summary: DocumentSummary, parsed: FileParseResult) -> str:
    fields = frontmatter_scalars(parsed.frontmatter)
    if fields.get("title"):
        return fields["title"]
    if summary.pagination and summary.pagination.label:
        return summary.pagination.label
    return summary.name


def nearest_heading(headings: list[Heading], line_number: int) -> Heading | None:
    current = None
    for heading in headings:
        if heading.line <= line_number:
            current = heading
        else:
            break
    return current


def snippet_for_match(text: str, needle: str) -> tuple[str, list[SearchHighlight]]:
    haystack = text.strip()
    if not haystack:
        return "", []
    haystack_lower = haystack.lower()
    needle_lower = needle.lower()
    first = haystack_lower.find(needle_lower)
    if first < 0:
        return haystack, []

    start = max(0, first - SEARCH_SNIPPET_RADIUS)
    end = min(len(haystack), first + len(needle) + SEARCH_SNIPPET_RADIUS)
    while start > 0 and start < first and not haystack[start - 1].isspace():
        start += 1
    while end < len(haystack) and end > first + len(needle) and not haystack[end:end + 1].isspace():
        end -= 1
    snippet = haystack[start:end].strip()
    trimmed_start = haystack[start:end].find(snippet) if snippet else 0
    absolute_snippet_start = start + max(0, trimmed_start)
    highlights: list[SearchHighlight] = []
    search_from = 0
    snippet_lower = snippet.lower()
    while True:
        index = snippet_lower.find(needle_lower, search_from)
        if index < 0:
            break
        highlights.append(SearchHighlight(start=index, end=index + len(needle)))
        search_from = index + max(1, len(needle))
    if absolute_snippet_start > 0:
        snippet = f"...{snippet}"
        highlights = [SearchHighlight(start=item.start + 3, end=item.end + 3) for item in highlights]
    if absolute_snippet_start + len(snippet.removeprefix("...")) < len(haystack):
        snippet = f"{snippet}..."
    return snippet, highlights


def match_score(match_kind: str, text: str, needle: str) -> int:
    base_scores = {"title": 300, "heading": 200, "body": 100}
    text_lower = text.lower().strip()
    needle_lower = needle.lower().strip()
    if not text_lower or not needle_lower:
        return base_scores.get(match_kind, 0)
    if text_lower == needle_lower:
        bonus = 40
    elif text_lower.startswith(needle_lower):
        bonus = 25
    else:
        bonus = 10
    density = max(1, text_lower.count(needle_lower))
    return base_scores.get(match_kind, 0) + bonus + min(density, 10)


def search_match(
    *,
    summary: DocumentSummary,
    needle: str,
    line: int,
    heading: Heading | None,
    text: str,
    match_kind: str,
) -> SearchMatch:
    snippet, highlights = snippet_for_match(text, needle)
    return SearchMatch(
        path=summary.path,
        source=summary.source,
        line=line,
        heading=heading.title if heading else None,
        heading_slug=heading.slug if heading else None,
        heading_line=heading.line if heading else None,
        text=text.strip(),
        snippet=snippet,
        highlights=highlights,
        match_kind=match_kind,
        score=match_score(match_kind, text, needle),
    )


# A folder's sidecar metadata document (ADR-009 Phase 2): its frontmatter
# describes the captured artifact in the same folder, not the file itself.
SIDECAR_METADATA_NAME = "metadata.md"


def frontmatter_scalars(frontmatter: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    for line in frontmatter.splitlines():
        match = FRONTMATTER_SCALAR_RE.match(line)
        if not match:
            continue
        fields[match.group(1)] = clean_frontmatter_scalar(match.group(2))
    return fields


def is_metadata_doc(rel_path: str, frontmatter: str) -> bool:
    """Whether a document is a folder-entity metadata facet, not a peer doc.

    The fold rule (ADR-009 Phase 3): a doc named ``metadata.md`` — or one whose
    frontmatter declares ``kind: metadata`` — describes its *parent folder* (the
    entity) rather than standing as its own document, so it is folded out of the
    readable tree and its keys attach to the folder. The rule is explicit and
    overridable per-doc with ``fold: false`` to keep a false positive visible.
    """
    scalars = frontmatter_scalars(frontmatter)
    if scalars.get("fold", "").strip().lower() == "false":
        return False
    if Path(rel_path).name.lower() == SIDECAR_METADATA_NAME:
        return True
    return scalars.get("kind", "").strip().lower() == "metadata"


FRONTMATTER_LIST_ITEM_RE = re.compile(r"^\s*-\s+(.+)$")


def frontmatter_list_field(frontmatter: str, key: str) -> list[str]:
    """Return list values for a YAML frontmatter field.

    Handles three common YAML forms:
      key: val1, val2          (scalar, comma-separated)
      key: [val1, val2]        (inline array)
      key:\n  - val1\n  - val2 (block sequence)
    """
    lines = frontmatter.splitlines()
    in_block = False
    result: list[str] = []
    key_prefix = f"{key}:"
    for line in lines:
        stripped = line.strip()
        if in_block:
            m = FRONTMATTER_LIST_ITEM_RE.match(line)
            if m:
                result.append(m.group(1).strip())
                continue
            in_block = False
        if stripped.startswith(key_prefix):
            raw = stripped[len(key_prefix):].strip()
            if not raw:
                in_block = True
                continue
            if raw.startswith("[") and raw.endswith("]"):
                for item in raw[1:-1].split(","):
                    v = item.strip().strip("'\"")
                    if v:
                        result.append(v)
            else:
                for item in raw.split(","):
                    v = item.strip().strip("'\"")
                    if v:
                        result.append(v)
    return result


def pagination_metadata(frontmatter: str) -> dict[str, str | bool | None]:
    fields = frontmatter_scalars(frontmatter)
    next_value = fields.get("pagination_next")
    prev_value = fields.get("pagination_prev")
    return {
        "pagination_label": fields.get("pagination_label") or None,
        "pagination_next": None if next_value is None or next_value.lower() == "null" else next_value,
        "pagination_prev": None if prev_value is None or prev_value.lower() == "null" else prev_value,
        "pagination_next_disabled": next_value is not None and next_value.lower() == "null",
        "pagination_prev_disabled": prev_value is not None and prev_value.lower() == "null",
    }


def document_pagination(frontmatter: str) -> DocumentPagination | None:
    metadata = pagination_metadata(frontmatter)
    if not any(
        [
            metadata["pagination_label"],
            metadata["pagination_next"],
            metadata["pagination_prev"],
            metadata["pagination_next_disabled"],
            metadata["pagination_prev_disabled"],
        ]
    ):
        return None
    return DocumentPagination(
        label=metadata["pagination_label"] if isinstance(metadata["pagination_label"], str) else None,
        next=metadata["pagination_next"] if isinstance(metadata["pagination_next"], str) else None,
        previous=metadata["pagination_prev"] if isinstance(metadata["pagination_prev"], str) else None,
        next_disabled=bool(metadata["pagination_next_disabled"]),
        previous_disabled=bool(metadata["pagination_prev_disabled"]),
    )


def render_heading_matrix(panes: list[ComparePane]) -> str:
    ordered: list[str] = []
    titles_by_key: dict[str, str] = {}
    for pane in panes:
        for heading in pane.headings:
            key = normalize_title(heading.title)
            if key and key not in titles_by_key:
                titles_by_key[key] = heading.title
                ordered.append(key)

    lines = ["| Heading | " + " | ".join(markdown_cell(pane.path) for pane in panes) + " |"]
    lines.append("|---|" + "|".join("---" for _pane in panes) + "|")
    for key in ordered:
        row = [titles_by_key[key]]
        for pane in panes:
            row.append("yes" if any(normalize_title(heading.title) == key for heading in pane.headings) else "no")
        lines.append("| " + " | ".join(markdown_cell(cell) for cell in row) + " |")
    return "\n".join(lines) + "\n"


def extract_tables(content: str) -> list[str]:
    lines = content.splitlines()
    tables: list[str] = []
    index = 0
    while index < len(lines) - 1:
        if "|" not in lines[index] or not TABLE_SEPARATOR_RE.match(lines[index + 1]):
            index += 1
            continue
        table_lines = [lines[index], lines[index + 1]]
        index += 2
        while index < len(lines) and "|" in lines[index] and lines[index].strip():
            table_lines.append(lines[index])
            index += 1
        tables.append("\n".join(table_lines))
    return tables


def render_tables(panes: list[ComparePane]) -> str:
    output: list[str] = []
    for pane in panes:
        tables = extract_tables(pane.content)
        output.append(f"# Tables: {pane.path}")
        if not tables:
            output.append("No Markdown tables found.")
        for index, table in enumerate(tables, start=1):
            output.append(f"\n## Table {index}\n")
            output.append(table)
        output.append("")
    return "\n".join(output).rstrip() + "\n"


@lru_cache(maxsize=4096)
def parse_document_cached(path_value: str, mtime_ns: int, size: int) -> FileParseResult:
    path = Path(path_value)
    if path.suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
        raise VaultError(f"Unsupported file type: {path.suffix}")
    return parser_for(path).parse(path)


ScanFingerprint = tuple[tuple[str, int, int], ...]


# Statting every vault file is the hot path every read endpoint pays, and on a
# slow filesystem (a Windows drive over the WSL2 9p mount) one scan can cost
# hundreds of ms. A brief TTL coalesces the burst a single page load fires
# (backlinks, links, tags, facets …) and rapid navigation into one scan. Set to 0
# to disable (tests do this for deterministic freshness). Mutations invalidate the
# entry so the user's own edits are never stale; external edits surface on the
# next tick after the TTL (the client also polls the fingerprint every 15s).
_FINGERPRINT_TTL_S = float(os.environ.get("DOCS_WORKBENCH_FINGERPRINT_TTL_S", "1.0"))
_fingerprint_cache: dict[str, tuple[float, ScanFingerprint]] = {}
_fingerprint_cache_lock = threading.Lock()


def invalidate_scan_fingerprint(root: Path | str | None = None) -> None:
    """Drop cached fingerprint(s) so the next scan re-reads the tree.

    Called after a mutation (write/move/rename/copy/delete/mkdir) so the editor
    reflects the change immediately rather than waiting out the TTL.
    """
    with _fingerprint_cache_lock:
        if root is None:
            _fingerprint_cache.clear()
        else:
            _fingerprint_cache.pop(str(root), None)


def scan_fingerprint(root: Path) -> ScanFingerprint:
    ttl = _FINGERPRINT_TTL_S
    if ttl <= 0:
        return _compute_scan_fingerprint(root)
    key = str(root)
    with _fingerprint_cache_lock:
        cached = _fingerprint_cache.get(key)
        if cached is not None and time.monotonic() - cached[0] < ttl:
            return cached[1]
    # Compute outside the lock: don't serialize distinct roots or hold the lock
    # through slow I/O. A rare concurrent cold burst may compute twice; harmless.
    fingerprint = _compute_scan_fingerprint(root)
    with _fingerprint_cache_lock:
        _fingerprint_cache[key] = (time.monotonic(), fingerprint)
    return fingerprint


def _compute_scan_fingerprint(root: Path) -> ScanFingerprint:
    # One ``os.scandir`` pass produces both the file entries and the empty-dir
    # sentinels. ``DirEntry.stat()`` reuses data fetched by the directory read,
    # so this avoids a separate ``stat`` syscall per file — a large win on slow
    # filesystems (e.g. a Windows drive over the WSL2 9p mount), where this is
    # the hot path every read endpoint pays. Output is byte-for-byte identical to
    # the previous ``iter_scan_files`` + ``iter_scan_empty_dirs`` walk: files in
    # DFS pre-order (dirs and files sorted by name), then empty-dir sentinels
    # (size ``-1``, trailing slash) in sorted order.
    file_entries: list[tuple[str, int, int]] = []
    empty_dirs: list[tuple[str, int]] = []  # (rel_path without slash, mtime_ns)

    def visit(dir_path: Path) -> bool:
        """Append this dir's files, recurse, and return True if the subtree holds
        any file at all (any name — matching the old ``if file_names`` check)."""
        try:
            with os.scandir(dir_path) as iterator:
                scanned = list(iterator)
        except OSError:
            return False
        files: list[os.DirEntry[str]] = []
        subdirs: list[os.DirEntry[str]] = []
        for entry in scanned:
            try:
                is_dir = entry.is_dir(follow_symlinks=False)
            except OSError:
                continue
            if is_dir:
                if not is_ignored_scan_dir(entry.name):
                    subdirs.append(entry)
            else:
                files.append(entry)
        files.sort(key=lambda e: e.name)
        subdirs.sort(key=lambda e: e.name)

        subtree_has_file = bool(files)
        for entry in files:
            suffix = Path(entry.name).suffix.lower()
            if suffix not in SUPPORTED_DOC_EXTENSIONS and suffix not in ASSET_EXTENSIONS:
                continue
            try:
                rel_path = Path(entry.path).relative_to(root).as_posix()
                if is_airead_path(rel_path):
                    continue
                status = entry.stat()
            except OSError:
                continue
            file_entries.append((rel_path, status.st_mtime_ns, status.st_size))

        for entry in subdirs:
            child = Path(entry.path)
            child_has_file = visit(child)
            subtree_has_file = subtree_has_file or child_has_file
            if not child_has_file:
                try:
                    status = entry.stat()
                except OSError:
                    continue
                empty_dirs.append((child.relative_to(root).as_posix(), status.st_mtime_ns))
        return subtree_has_file

    if not is_ignored_scan_dir(root):
        visit(root)

    # Empty directories are folded in with a sentinel size of -1 and a trailing
    # slash so the cache key changes when a folder is added/removed and
    # scan_cached can separate them from files.
    empty_dirs.sort(key=lambda item: item[0])
    entries: list[tuple[str, int, int]] = list(file_entries)
    entries.extend((rel_dir + "/", mtime_ns, -1) for rel_dir, mtime_ns in empty_dirs)
    return tuple(entries)


def document_summary_for(
    root: Path, path: Path, parsed: FileParseResult, mtime_ns: int | None = None
) -> DocumentSummary:
    rel_path = path.relative_to(root).as_posix()
    display_title, title_source = document_display_title(path.name, parsed)
    # Scan/index callers already hold the fingerprint mtime; only stat as a
    # fallback for the rare single-document path so we don't re-stat per file.
    if mtime_ns is None:
        mtime_ns = path.stat().st_mtime_ns
    return DocumentSummary(
        path=rel_path,
        source=source_for(rel_path),
        name=path.name,
        display_title=display_title,
        title_source=title_source,
        extension=path.suffix.lower(),
        renderer=parsed.renderer,
        line_count=parsed.line_count,
        has_obsidian=parsed.has_obsidian,
        mtime_ns=mtime_ns,
        headings=parsed.headings,
        pagination=document_pagination(parsed.frontmatter),
        **pagination_metadata(parsed.frontmatter),
    )


def asset_summary_for(root: Path, path: Path) -> AssetSummary:
    rel_path = path.relative_to(root).as_posix()
    return AssetSummary(
        path=rel_path,
        source=source_for(rel_path),
        name=path.name,
        extension=path.suffix.lower(),
    )


@lru_cache(maxsize=128)
def scan_cached(root_value: str, fingerprint: ScanFingerprint) -> ScanResult:
    root = Path(root_value)
    documents: list[DocumentSummary] = []
    assets: list[AssetSummary] = []
    empty_directories: list[str] = []
    for rel_path, mtime_ns, size in fingerprint:
        if size == -1 and rel_path.endswith("/"):
            empty_directories.append(rel_path.rstrip("/"))
            continue
        path = root / rel_path
        suffix = path.suffix.lower()
        if suffix in SUPPORTED_DOC_EXTENSIONS:
            parsed = parse_document_cached(str(path), mtime_ns, size)
            if is_metadata_doc(rel_path, parsed.frontmatter):
                continue  # folded into its folder-entity (ADR-009 Phase 3)
            documents.append(document_summary_for(root, path, parsed, mtime_ns))
        elif suffix in ASSET_EXTENSIONS:
            assets.append(asset_summary_for(root, path))
    # Empty dirs contribute their top-level source so a brand-new top-level
    # folder still gets a tree column even before it holds documents. A
    # directory's source is its first path segment (unlike a top-level file,
    # which belongs to the "." root source).
    sources = sorted(
        {document.source for document in documents}
        | {rel_dir.split("/", 1)[0] for rel_dir in empty_directories}
    )
    return ScanResult(
        root=str(root),
        sources=sources,
        documents=documents,
        assets=assets,
        empty_directories=empty_directories,
    )


def render_unified_diff(panes: list[ComparePane]) -> str:
    if len(panes) < 2:
        raise VaultError("Diff comparison needs at least two files")
    base = panes[0]
    base_lines = base.content.splitlines()
    output: list[str] = []
    for pane in panes[1:]:
        output.append(f"# Diff: {base.path} -> {pane.path}")
        output.extend(
            difflib.unified_diff(
                base_lines,
                pane.content.splitlines(),
                fromfile=base.path,
                tofile=pane.path,
                lineterm="",
            )
        )
        output.append("")
    return "\n".join(output).rstrip() + "\n"


def normalize_input_path(input_path: str | Path) -> str:
    raw = str(input_path).strip().strip('"').strip("'")
    if not raw:
        raise VaultError("Path is required")

    normalized = raw.replace("\\", "/")
    parsed = urlparse(normalized)
    if parsed.scheme.lower() == "file":
        path = unquote(parsed.path)
        if parsed.netloc and parsed.netloc.lower() != "localhost":
            if re.fullmatch(r"[A-Za-z]:", parsed.netloc):
                normalized = f"{parsed.netloc}{path}"
            else:
                normalized = f"//{parsed.netloc}{path}"
        else:
            normalized = path
    else:
        normalized = unquote(normalized)

    lower = normalized.lower()
    for prefix in ("//wsl.localhost/", "//wsl$/"):
        if not lower.startswith(prefix):
            continue
        if os.name == "nt":
            return normalized
        parts = normalized.split("/")
        # //wsl.localhost/Ubuntu/home/user/project -> /home/user/project
        if len(parts) >= 5:
            return "/" + "/".join(parts[4:])
        raise VaultError(f"Invalid WSL path: {raw}")

    windows_drive_path = normalized.lstrip("/")
    match = WINDOWS_DRIVE_PATH_RE.match(windows_drive_path)
    if match and os.name == "nt":
        return windows_drive_path
    if match:
        drive, rest = match.groups()
        suffix = f"/{rest}" if rest else ""
        return f"/mnt/{drive.lower()}{suffix}"

    return normalized


def has_supported_documents(path: Path) -> bool:
    try:
        for child in iter_scan_files(path):
            if child.is_file() and child.suffix.lower() in SUPPORTED_DOC_EXTENSIONS:
                return True
    except OSError:
        return False
    return False


def resolve_ai_docs_root(input_path: str | Path, prefer_ai_docs: bool = True) -> Path:
    raw = Path(normalize_input_path(input_path)).expanduser()
    if not raw.exists():
        raise VaultError(f"Path does not exist: {raw}")

    path = raw.resolve()
    if path.is_file():
        path = path.parent

    if path.name == "ai_docs" and path.is_dir():
        return path

    candidate = path / "ai_docs"
    if prefer_ai_docs and candidate.is_dir():
        return candidate.resolve()

    if path.is_dir() and has_supported_documents(path):
        return path

    if candidate.is_dir():
        return candidate.resolve()

    raise VaultError("Expected an ai_docs folder, a project folder containing ai_docs/, or a folder containing supported documents")


@dataclass
class Vault:
    root: Path

    @classmethod
    def from_input(cls, input_path: str | Path, prefer_ai_docs: bool = True) -> "Vault":
        return cls(resolve_ai_docs_root(input_path, prefer_ai_docs=prefer_ai_docs))

    def rel(self, path: Path) -> str:
        return path.relative_to(self.root).as_posix()

    def safe_path(self, rel_path: str, extensions: set[str] | None = None) -> Path:
        clean = str(rel_path).strip().replace("\\", "/").lstrip("/")
        if "\x00" in clean:
            raise VaultError("Path contains null bytes")
        if not clean:
            raise VaultError("Path is required")
        if is_airead_path(clean):
            raise VaultError(".airead sidecar files are not reader documents")
        try:
            resolved = (self.root / clean).resolve()
        except (ValueError, OSError) as exc:
            raise VaultError(f"Path is invalid: {rel_path}") from exc
        try:
            resolved.relative_to(self.root)
        except ValueError as exc:
            raise VaultError(f"Path is outside the active docs root: {rel_path}") from exc
        if extensions is not None and resolved.suffix.lower() not in extensions:
            raise VaultError(f"Unsupported file type: {resolved.suffix}")
        if not resolved.exists() or not resolved.is_file():
            raise VaultError(f"File not found: {rel_path}")
        return resolved

    def parse_document(self, path: Path) -> FileParseResult:
        if path.suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
            raise VaultError(f"Unsupported file type: {path.suffix}")
        stat = path.stat()
        return parse_document_cached(str(path), stat.st_mtime_ns, stat.st_size)

    def document_summary(
        self, path: Path, parsed: FileParseResult | None = None, mtime_ns: int | None = None
    ) -> DocumentSummary:
        parsed = parsed or self.parse_document(path)
        return document_summary_for(self.root, path, parsed, mtime_ns)

    def asset_summary(self, path: Path) -> AssetSummary:
        return asset_summary_for(self.root, path)

    def asset_path(self, rel_path: str) -> Path:
        return self.safe_path(rel_path, ASSET_EXTENSIONS)

    def document_file_path(self, rel_path: str) -> Path:
        return self.safe_path(rel_path, VIEW_ONLY_DOC_EXTENSIONS)

    def html_stylesheet_map(self, doc_rel_path: str) -> list[tuple[str, str]]:
        """Map a snapshot page's original stylesheet hrefs to their downloaded
        local assets, read from the sibling ``stylesheets.index.json`` the
        capture tool writes (it downloads the CSS but leaves the original site
        href in ``page.html``). Empty for HTML docs without that sidecar."""
        clean = str(doc_rel_path).strip().replace("\\", "/").lstrip("/")
        parent = Path(clean).parent
        sidecar_rel = str(parent / "stylesheets.index.json") if str(parent) not in ("", ".") else "stylesheets.index.json"
        try:
            sidecar = self.safe_path(sidecar_rel, {".json"})
        except VaultError:
            return []
        try:
            # The capture tool writes a UTF-8 BOM; utf-8-sig strips it.
            entries = json.loads(sidecar.read_text(encoding="utf-8-sig"))
        except (OSError, ValueError):
            return []
        if not isinstance(entries, list):
            return []
        mapping: list[tuple[str, str]] = []
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            if entry.get("status") not in (None, "downloaded"):
                continue
            href = entry.get("href")
            local_path = entry.get("local_path")
            if not isinstance(href, str) or not isinstance(local_path, str):
                continue
            if not local_path.lower().endswith(".css"):
                continue
            mapping.append((href, local_path))
        return mapping

    def document_path(self, rel_path: str) -> Path:
        return self.safe_path(rel_path, SUPPORTED_DOC_EXTENSIONS)

    def scan(self) -> ScanResult:
        fingerprint = scan_fingerprint(self.root)
        result = scan_cached(str(self.root), fingerprint)
        from .search_index import get_search_index

        get_search_index(self.root)
        return result

    def read(
        self, rel_path: str, *, source: Path | None = None, stat: os.stat_result | None = None
    ) -> ReadResult:
        # One stat for the whole read. Each is a 9p round-trip on the /mnt/c mount,
        # so thread it into the parse cache key, version token, summary mtime, and
        # the mtime_ns field instead of re-statting the same file. ``source``/``stat``
        # let the /api/read route hand in the path it already resolved+validated and
        # the stat it took for the ETag, so a cold read touches the mount once.
        path = source if source is not None else self.safe_path(rel_path, SUPPORTED_DOC_EXTENSIONS)
        st = stat if stat is not None else path.stat()
        parsed = parse_document_cached(str(path), st.st_mtime_ns, st.st_size)
        summary = self.document_summary(path, parsed, st.st_mtime_ns)
        return ReadResult(
            path=summary.path,
            source=summary.source,
            name=summary.name,
            display_title=summary.display_title,
            title_source=summary.title_source,
            extension=summary.extension,
            renderer=summary.renderer,
            content=parsed.content,
            frontmatter=parsed.frontmatter,
            has_obsidian=summary.has_obsidian,
            headings=summary.headings,
            line_count=summary.line_count,
            pagination=summary.pagination,
            version_token=version_token_from_stat(path.suffix, st.st_mtime_ns, st.st_size),
            mtime_ns=st.st_mtime_ns,
            metadata=self._document_metadata_bag(rel_path, parsed),
        )

    def document_detail(self, rel_path: str) -> tuple[DocumentSummary, str, int]:
        """Summary + version token + size for the route read model (Phase 1.1).

        One stat, reused for the version token, summary mtime, and size. The
        caller assembles the stable id/vault_id around this.
        """
        path = self.document_path(rel_path)
        try:
            st = path.stat()
        except FileNotFoundError as exc:  # deleted between resolve and stat (TOCTOU)
            raise VaultError(f"File not found: {rel_path}") from exc
        summary = self.document_summary(path, mtime_ns=st.st_mtime_ns)
        version_token = version_token_from_stat(path.suffix, st.st_mtime_ns, st.st_size)
        return summary, version_token, st.st_size

    def document_metadata(self, rel_path: str) -> list[MetadataField]:
        path = self.safe_path(rel_path, SUPPORTED_DOC_EXTENSIONS)
        parsed = self.parse_document(path)
        return self._document_metadata_bag(rel_path, parsed)

    def entity_metadata(self, folder_rel_path: str) -> list[MetadataField]:
        """Merged metadata bag a folder-entity owns (ADR-009 Phase 3).

        A folder-entity's own metadata is its folded ``metadata.md`` frontmatter
        plus the date/slug encoded in the folder name. Files inside the folder
        are separate (file-)entities; this returns only what the *folder* owns.
        """
        rel = Path(folder_rel_path.strip("/"))
        fields: list[MetadataField] = []
        sidecar = self.root / rel / SIDECAR_METADATA_NAME
        if sidecar.is_file():
            fields.extend(
                build_frontmatter_metadata(self.parse_document(sidecar).frontmatter)
            )
        fields.extend(build_path_metadata(rel.as_posix()))
        return fields

    def _document_metadata_bag(
        self, rel_path: str, parsed: FileParseResult
    ) -> list[MetadataField]:
        """Merge the open property bag across all sources (ADR-009 Phase 2).

        Frontmatter, then a sibling ``metadata.md`` (``source="sidecar"``), then
        path-encoded date/slug (``source="path"``) share one key namespace; each
        field keeps its own provenance.
        """
        fields = build_frontmatter_metadata(parsed.frontmatter)
        sidecar = self._sidecar_frontmatter(rel_path)
        if sidecar is not None:
            fields.extend(build_frontmatter_metadata(sidecar, source="sidecar"))
        fields.extend(build_path_metadata(rel_path))
        return fields

    def _sidecar_frontmatter(self, rel_path: str) -> str | None:
        """Frontmatter of the sibling ``metadata.md``, or ``None``.

        A ``metadata.md`` is never its own sidecar — its keys are already in the
        document's own frontmatter bag.
        """
        rel = Path(rel_path)
        if rel.name.lower() == SIDECAR_METADATA_NAME:
            return None
        sibling = self.root / rel.parent / SIDECAR_METADATA_NAME
        if not sibling.is_file():
            return None
        return self.parse_document(sibling).frontmatter

    def search(self, query: str) -> list[SearchMatch]:
        from .search_index import search_vault

        return search_vault(self, query)

    def search_page(
        self,
        query: str,
        *,
        limit: int,
        offset: int,
        scope_path: str | None = None,
        scope_folder: str | None = None,
        paths: list[str] | None = None,
        source: str | None = None,
        extension: str | None = None,
        match_kind: str | None = None,
    ) -> SearchResultPage:
        from .search_index import search_vault_page

        return search_vault_page(
            self,
            query,
            limit=limit,
            offset=offset,
            scope_path=scope_path,
            scope_folder=scope_folder,
            paths=paths,
            source=source,
            extension=extension,
            match_kind=match_kind,
        )

    def compare_pane(self, summary: DocumentSummary) -> ComparePane:
        parsed = self.parse_document(self.safe_path(summary.path, TEXT_DOC_EXTENSIONS))
        return ComparePane(
            path=summary.path,
            source=summary.source,
            name=summary.name,
            renderer=summary.renderer,
            content=parsed.content,
            frontmatter=parsed.frontmatter,
            headings=summary.headings,
        )

    def render_compare_content(self, panes: list[ComparePane], mode: str) -> str:
        if mode == "side-by-side":
            return ""
        if mode == "diff":
            return render_unified_diff(panes)
        if mode == "headings":
            return render_heading_matrix(panes)
        if mode == "tables":
            return render_tables(panes)
        raise VaultError(f"Unknown compare mode: {mode}")

    def compare_siblings(
        self,
        rel_path: str,
        sync_scroll: bool = True,
        max_panes: int = 3,
        mode: str = "side-by-side",
    ) -> CompareResult:
        if mode not in COMPARE_MODES:
            raise VaultError(f"Unknown compare mode: {mode}")
        base = self.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
        base_summary = self.document_summary(base)
        scan = self.scan()
        pane_limit = max(2, min(max_panes, 12))
        eligible = sorted(
            (
                document
                for document in scan.documents
                if is_same_named_file_in_sibling_folder(base_summary.path, document.path)
            ),
            key=lambda document: (document.path != base_summary.path, document.path),
        )
        if len(eligible) < 2:
            raise VaultError("No sibling folder contains the same file name")

        panes: list[ComparePane] = []
        eligible_folders = {Path(document.path).parent for document in eligible}
        base_folder = Path(base_summary.path).parent
        sibling_root = base_folder.parent
        sibling_folders = sorted(
            {
                Path(document.path).parent
                for document in scan.documents
                if Path(document.path).parent != Path(".") and Path(document.path).parent.parent == sibling_root
            },
            key=lambda folder: folder.as_posix(),
        )
        missing = [
            MissingSibling(source=folder.as_posix(), expected_name=base_summary.name)
            for folder in sibling_folders
            if folder not in eligible_folders
        ]

        for match in eligible[:pane_limit]:
            panes.append(self.compare_pane(match))

        return CompareResult(
            base_path=base_summary.path,
            name=base_summary.name,
            mode=mode,
            panes=panes,
            missing=missing,
            sync_scroll=sync_scroll,
            max_panes=pane_limit,
            eligible_count=len(eligible),
            content=self.render_compare_content(panes, mode),
        )

    def compare_selected(self, rel_paths: list[str], mode: str = "side-by-side", sync_scroll: bool = True) -> CompareResult:
        if mode not in COMPARE_MODES:
            raise VaultError(f"Unknown compare mode: {mode}")
        if len(rel_paths) > 12:
            raise VaultError("Choose no more than 12 files to compare")

        summaries: list[DocumentSummary] = []
        for rel_path in rel_paths:
            path = self.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
            summaries.append(self.document_summary(path))

        selected_paths = [summary.path for summary in summaries]
        validate_sibling_selection(selected_paths)
        panes = [self.compare_pane(summary) for summary in summaries]
        base_summary = summaries[0]

        return CompareResult(
            base_path=base_summary.path,
            name=base_summary.name,
            mode=mode,
            panes=panes,
            missing=[],
            sync_scroll=sync_scroll,
            max_panes=len(panes),
            eligible_count=len(panes),
            content=self.render_compare_content(panes, mode),
        )

    def compare_versions(
        self,
        rel_path: str,
        sync_scroll: bool = True,
        max_panes: int = 3,
        mode: str = "side-by-side",
    ) -> CompareResult:
        """Compare versions of one logical document — same-folder dated/versioned
        siblings (BE H-30). Opt-in per vault; the base file is the first pane,
        then the most recent other versions."""
        if mode not in COMPARE_MODES:
            raise VaultError(f"Unknown compare mode: {mode}")
        if not versions_enabled(self.root):
            raise VaultError(
                "Version-aware compare is off; set versions.enabled: true in .airead/config.yaml"
            )
        base = self.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
        base_summary = self.document_summary(base)
        group = discover_versions(self.scan().documents, base_summary.path)
        if len(group) < 2:
            raise VaultError("No other versions of this document were found")
        base_in_group = next((doc for doc in group if doc.path == base_summary.path), base_summary)
        others = [doc for doc in group if doc.path != base_summary.path]
        ordered = [base_in_group, *reversed(others)]
        pane_limit = max(2, min(max_panes, 12))
        panes = [self.compare_pane(summary) for summary in ordered[:pane_limit]]
        return CompareResult(
            base_path=base_summary.path,
            name=base_summary.name,
            mode=mode,
            panes=panes,
            missing=[],
            sync_scroll=sync_scroll,
            max_panes=pane_limit,
            eligible_count=len(group),
            content=self.render_compare_content(panes, mode),
        )

    def tag_index(self) -> dict[str, list[str]]:
        """Return mapping of tag → sorted list of document paths across the vault.

        Tags reconcile across sources (ADR-009 Phase 2): a document's own
        frontmatter ``tags`` are merged with the ``tags`` declared in its folder's
        sidecar ``metadata.md`` so the same tag from either source shares one
        namespace. Delegates to :func:`tag_index_cached` (keyed on the fingerprint,
        mirrors :func:`scan_cached`) so per-request endpoints reuse one build.
        """
        return tag_index_cached(str(self.root), scan_fingerprint(self.root))

    def _folded_metadata_paths(self, fingerprint: ScanFingerprint) -> frozenset[str]:
        """Paths of docs folded into a folder-entity (ADR-009 Phase 3)."""
        return folded_metadata_paths_cached(str(self.root), fingerprint)

    def facet_keys(self) -> dict[str, int]:
        """Return mapping of metadata key → number of documents that carry it.

        The payoff of the open metadata model (ADR-009 Phase 6): every key in the
        merged bag — from frontmatter, a sibling ``metadata.md``, or the path —
        is a facet with zero per-key code, so new vault keys appear automatically.
        Folded metadata docs are skipped; their keys still surface on the sibling
        documents that merge them as ``sidecar`` provenance. Delegates to
        :func:`facet_keys_cached` (keyed on the fingerprint, mirrors
        :func:`scan_cached`) so per-request endpoints reuse one build.
        """
        return facet_keys_cached(str(self.root), scan_fingerprint(self.root))

    def frontmatter_field_values(self, field: str) -> dict[str, dict[str, list[str]]]:
        """Return value → ``{paths, sources}`` for any metadata key (ADR-009 Phase 6).

        Generalized from scalar frontmatter to the merged bag: any key, including
        list-valued ones (each list item is one value), aggregated with
        provenance. Folded metadata docs are skipped (their keys reach the bag via
        sibling ``sidecar`` merges). Delegates to
        :func:`frontmatter_field_values_cached` (keyed on the fingerprint + field,
        mirrors :func:`scan_cached`) so per-request endpoints reuse one build.
        """
        return frontmatter_field_values_cached(str(self.root), scan_fingerprint(self.root), field)

    def resolve_wikilink(self, link_target: str, *, from_path: str | None = None) -> str | None:
        """Resolve an Obsidian wiki-link target to a vault-relative path.

        Uses Obsidian's shortest-unique-path rule:
        - Strip extension from the target (if present).
        - Find all documents whose filename stem matches (case-insensitive).
        - If ``from_path`` is given, prefer a match in the same folder.
        - Among remaining candidates, return the one with the fewest path
          components (shortest unique path). Tie-break alphabetically.
        - Return ``None`` if no match.
        """
        candidates = wikilink_candidates_cached(str(self.root), scan_fingerprint(self.root))
        return _resolve_wikilink_with_candidates(candidates, link_target, from_path=from_path)

    def backlink_index(self) -> dict[str, list[str]]:
        """Return mapping of resolved document path → sorted list of paths that link to it.

        Delegates to :func:`backlink_index_cached`, keyed on the vault fingerprint,
        so per-document ``/api/backlinks`` calls reuse one whole-vault build instead
        of rebuilding it on every request (mirrors :func:`scan_cached`).
        """
        return backlink_index_cached(str(self.root), scan_fingerprint(self.root))

    def outgoing_links(self, rel_path: str) -> list[tuple[str, str | None]]:
        """Return (wikilink target, resolved path or None) pairs for a document."""
        path = self.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
        from_path = path.relative_to(self.root).as_posix()
        stat = path.stat()
        parsed = parse_document_cached(str(path), stat.st_mtime_ns, stat.st_size)
        return [
            (target, self.resolve_wikilink(target, from_path=from_path))
            for target in extract_wikilink_targets(parsed.content)
        ]


def _resolve_wikilink_with_candidates(
    candidates_by_stem: dict[str, list[str]],
    link_target: str,
    *,
    from_path: str | None = None,
) -> str | None:
    """Resolve a wiki-link target against a prebuilt stem → paths map.

    The pure, in-memory core of :meth:`Vault.resolve_wikilink` (Obsidian's
    shortest-unique-path rule). Shared by ``resolve_wikilink`` and
    :func:`backlink_index_cached` so both resolve identically without re-walking
    the tree per call. ``candidates_by_stem`` lists are kept in fingerprint order,
    matching the original linear scan.
    """
    candidates = candidates_by_stem.get(Path(link_target).stem.lower())
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]
    if from_path:
        from_dir = str(Path(from_path).parent)
        same_folder = [c for c in candidates if str(Path(c).parent) == from_dir]
        if len(same_folder) == 1:
            return same_folder[0]
    return sorted(candidates, key=lambda p: (len(Path(p).parts), p))[0]


@lru_cache(maxsize=128)
def wikilink_candidates_cached(root_value: str, fingerprint: ScanFingerprint) -> dict[str, list[str]]:
    """Map filename stem (lowercased) → rel-paths of text docs, keyed on fingerprint.

    Built once per fingerprint (mirrors :func:`scan_cached`) so wiki-link
    resolution is an in-memory lookup instead of a full tree walk per call.
    The returned dict is cached and must not be mutated by callers.
    """
    candidates_by_stem: dict[str, list[str]] = {}
    for rel_path, _, _ in fingerprint:
        if Path(rel_path).suffix.lower() in TEXT_DOC_EXTENSIONS:
            candidates_by_stem.setdefault(Path(rel_path).stem.lower(), []).append(rel_path)
    return candidates_by_stem


@lru_cache(maxsize=128)
def backlink_index_cached(root_value: str, fingerprint: ScanFingerprint) -> dict[str, list[str]]:
    """Reverse wiki-link index (target path → sorted source paths), keyed on fingerprint.

    The heavy part of ``/api/backlinks``: it parses every text doc and resolves
    every wiki-link. Cached on the fingerprint (self-invalidates when any file
    changes) and resolved against :func:`wikilink_candidates_cached` in memory, so
    the whole-vault graph is built once per change instead of per request — and
    without a tree walk per link. Mirrors :func:`scan_cached`.
    """
    root = Path(root_value)
    folded = Vault(root)._folded_metadata_paths(fingerprint)
    candidates_by_stem = wikilink_candidates_cached(root_value, fingerprint)

    forward: dict[str, list[str]] = {}
    for rel_path, mtime_ns, size in fingerprint:
        path = root / rel_path
        if path.suffix.lower() not in TEXT_DOC_EXTENSIONS:
            continue
        if rel_path in folded:
            continue  # folded facet, not a navigable source (ADR-009 Phase 3)
        parsed = parse_document_cached(str(path), mtime_ns, size)
        targets = extract_wikilink_targets(parsed.content)
        if targets:
            forward[rel_path] = targets

    reverse: dict[str, list[str]] = {}
    for source_path, targets in forward.items():
        for target in targets:
            resolved = _resolve_wikilink_with_candidates(candidates_by_stem, target, from_path=source_path)
            if not resolved:
                continue
            if resolved in folded:
                # A link to a folded metadata doc resolves to its folder-entity.
                resolved = Path(resolved).parent.as_posix()
            reverse.setdefault(resolved, []).append(source_path)
    for paths in reverse.values():
        paths.sort()
    return reverse


# The whole-vault metadata aggregations below are pure functions of the tree, so
# they cache on (root, fingerprint) the same way scan_cached/backlink_index_cached
# do: built once per change and reused by every /api/tags, /api/facets, and
# /api/frontmatter request instead of re-walking (and re-statting sidecars) per
# call. The fingerprint changes on any file edit, which self-invalidates the
# entries. Returned objects are shared and must not be mutated by callers.
@lru_cache(maxsize=128)
def folded_metadata_paths_cached(root_value: str, fingerprint: ScanFingerprint) -> frozenset[str]:
    """Paths of docs folded into a folder-entity (ADR-009 Phase 3), keyed on fingerprint."""
    root = Path(root_value)
    folded: set[str] = set()
    for rel_path, mtime_ns, size in fingerprint:
        if Path(rel_path).suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
            continue
        parsed = parse_document_cached(str(root / rel_path), mtime_ns, size)
        if is_metadata_doc(rel_path, parsed.frontmatter):
            folded.add(rel_path)
    return frozenset(folded)


@lru_cache(maxsize=128)
def tag_index_cached(root_value: str, fingerprint: ScanFingerprint) -> dict[str, list[str]]:
    """Tag → sorted doc paths across the vault, keyed on fingerprint."""
    root = Path(root_value)
    # First pass: tags each folder's folded metadata doc declares (ADR-009 Phase
    # 3 — a ``metadata.md`` or ``kind: metadata`` doc owns its folder's metadata;
    # its tags attach to the folder's siblings, not to itself).
    folded = folded_metadata_paths_cached(root_value, fingerprint)
    sidecar_tags: dict[str, list[str]] = {}
    for rel_path, mtime_ns, size in fingerprint:
        if rel_path not in folded:
            continue
        parsed = parse_document_cached(str(root / rel_path), mtime_ns, size)
        sidecar_tags.setdefault(str(Path(rel_path).parent), []).extend(
            frontmatter_list_field(parsed.frontmatter, "tags")
        )
    index: dict[str, list[str]] = {}
    for rel_path, mtime_ns, size in fingerprint:
        path = root / rel_path
        if path.suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
            continue
        if rel_path in folded:
            continue  # folded facet, not its own tagged document
        parsed = parse_document_cached(str(path), mtime_ns, size)
        tags = set(frontmatter_list_field(parsed.frontmatter, "tags"))
        tags |= set(sidecar_tags.get(str(Path(rel_path).parent), []))
        for tag in tags:
            index.setdefault(tag.lower(), []).append(rel_path)
    for paths in index.values():
        paths.sort()
    return index


@lru_cache(maxsize=128)
def facet_keys_cached(root_value: str, fingerprint: ScanFingerprint) -> dict[str, int]:
    """Metadata key → number of documents that carry it, keyed on fingerprint."""
    root = Path(root_value)
    vault = Vault(root)
    folded = folded_metadata_paths_cached(root_value, fingerprint)
    counts: dict[str, int] = {}
    for rel_path, mtime_ns, size in fingerprint:
        path = root / rel_path
        if path.suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
            continue
        if rel_path in folded:
            continue
        parsed = parse_document_cached(str(path), mtime_ns, size)
        for key in {field.key for field in vault._document_metadata_bag(rel_path, parsed)}:
            counts[key] = counts.get(key, 0) + 1
    return counts


@lru_cache(maxsize=256)
def frontmatter_field_values_cached(
    root_value: str, fingerprint: ScanFingerprint, field: str
) -> dict[str, dict[str, list[str]]]:
    """value → ``{paths, sources}`` for one metadata key, keyed on fingerprint + field."""
    root = Path(root_value)
    vault = Vault(root)
    folded = folded_metadata_paths_cached(root_value, fingerprint)
    # Sets, not lists: the same value can reach one doc from two sources (own
    # frontmatter + folder sidecar), but it's still one document.
    paths_by_value: dict[str, set[str]] = {}
    sources_by_value: dict[str, set[str]] = {}
    for rel_path, mtime_ns, size in fingerprint:
        path = root / rel_path
        if path.suffix.lower() not in SUPPORTED_DOC_EXTENSIONS:
            continue
        if rel_path in folded:
            continue
        parsed = parse_document_cached(str(path), mtime_ns, size)
        for entry in vault._document_metadata_bag(rel_path, parsed):
            if entry.key != field:
                continue
            for value in entry.values:
                if not value:
                    continue
                paths_by_value.setdefault(value, set()).add(rel_path)
                sources_by_value.setdefault(value, set()).add(entry.source)
    return {
        value: {"paths": sorted(paths), "sources": sorted(sources_by_value[value])}
        for value, paths in paths_by_value.items()
    }
