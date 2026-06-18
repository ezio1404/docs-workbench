from __future__ import annotations

"""ripgrep-backed exact/regex line search.

FTS5 (``search_index.py``) stays the ranked, snippeted default. This module
adds a literal/regex *line* search by shelling out to ``rg --json``. It shares
the scanner's ignore rules (``IGNORED_SCAN_DIR_NAMES`` + ``.airead`` +
``*.egg-info``) and the same text-document extensions so the two backends do
not drift in scope. Results are mapped onto the existing ``SearchResultPage``
shape so the frontend reader handoff is unchanged.
"""

import json
import shutil
import subprocess
import time
from pathlib import Path

from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import SearchHighlight, SearchMatch, SearchResultPage
from .vault import AIREAD_DIR, IGNORED_SCAN_DIR_NAMES, source_for

DEFAULT_TIMEOUT_SECONDS = 2.0
DEFAULT_RESULT_CAP = 500


class RgUnavailable(RuntimeError):
    """Raised when the ``rg`` binary is not installed on this server."""


def rg_available() -> bool:
    return shutil.which("rg") is not None


def _char_offset(line_bytes: bytes, byte_offset: int) -> int:
    """Map a ripgrep byte offset within a line to a character offset."""
    clamped = max(0, min(byte_offset, len(line_bytes)))
    return len(line_bytes[:clamped].decode("utf-8", errors="ignore"))


def _build_args(
    rg: str,
    query: str,
    *,
    mode: str,
    extension: str | None,
    case_sensitive: bool,
    target: str,
) -> list[str]:
    args = [rg, "--json", "--no-ignore", "--hidden"]
    if mode != "regex":
        args.append("--fixed-strings")
    args.append("--smart-case" if not case_sensitive else "--case-sensitive")

    include_exts = TEXT_DOC_EXTENSIONS
    if extension:
        ext = extension if extension.startswith(".") else f".{extension}"
        ext = ext.lower()
        if ext in TEXT_DOC_EXTENSIONS:
            include_exts = {ext}
    for ext in sorted(include_exts):
        args += ["--glob", f"*{ext}"]

    args += ["--glob", f"!**/{AIREAD_DIR}/**", "--glob", "!**/*.egg-info/**"]
    for name in sorted(IGNORED_SCAN_DIR_NAMES):
        args += ["--glob", f"!**/{name}/**"]

    args += ["--regexp", query, "--", target]
    return args


def rg_search(
    root: Path,
    query: str,
    *,
    limit: int,
    offset: int,
    mode: str = "regex",
    scope_path: str | None = None,
    scope_folder: str | None = None,
    extension: str | None = None,
    case_sensitive: bool = False,
    timeout: float = DEFAULT_TIMEOUT_SECONDS,
    result_cap: int = DEFAULT_RESULT_CAP,
) -> SearchResultPage:
    rg = shutil.which("rg")
    if rg is None:
        raise RgUnavailable("ripgrep (rg) is not installed on this server")

    target = (scope_path or scope_folder or ".").strip().replace("\\", "/").lstrip("/") or "."
    args = _build_args(
        rg, query, mode=mode, extension=extension, case_sensitive=case_sensitive, target=target
    )

    proc = subprocess.Popen(
        args,
        cwd=str(root),
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    matches: list[SearchMatch] = []
    deadline = time.monotonic() + timeout
    try:
        assert proc.stdout is not None
        for line in proc.stdout:
            if time.monotonic() > deadline or len(matches) >= result_cap:
                break
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue
            if event.get("type") != "match":
                continue
            match = _event_to_match(event)
            if match is not None:
                matches.append(match)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=1)
        except subprocess.TimeoutExpired:
            proc.kill()

    total = len(matches)
    page = matches[offset : offset + limit]
    return SearchResultPage(items=page, total=total, limit=limit, offset=offset)


def _event_to_match(event: dict) -> SearchMatch | None:
    data = event.get("data", {})
    path_text = data.get("path", {}).get("text")
    line_number = data.get("line_number")
    line_text = data.get("lines", {}).get("text")
    if not path_text or line_number is None or line_text is None:
        return None

    rel_path = path_text.replace("\\", "/").lstrip("./")
    text = line_text.rstrip("\n")
    line_bytes = text.encode("utf-8")

    highlights: list[SearchHighlight] = []
    for submatch in data.get("submatches", []):
        start = _char_offset(line_bytes, submatch.get("start", 0))
        end = _char_offset(line_bytes, submatch.get("end", 0))
        if end > start:
            highlights.append(SearchHighlight(start=start, end=end))

    return SearchMatch(
        path=rel_path,
        source=source_for(rel_path),
        line=int(line_number),
        heading=None,
        text=text,
        snippet=text.strip(),
        highlights=highlights,
        match_kind="body",
        score=0,
    )
