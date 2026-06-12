from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

_UNIT_SEP = "\x1f"
_LOG_FORMAT = f"%H{_UNIT_SEP}%an{_UNIT_SEP}%ae{_UNIT_SEP}%aI{_UNIT_SEP}%s"
_GIT_ENV = {**os.environ, "GIT_PAGER": "", "GIT_OPTIONAL_LOCKS": "0"}

_GIT_AVAILABLE: bool | None = None


def _git_available() -> bool:
    global _GIT_AVAILABLE
    if _GIT_AVAILABLE is None:
        _GIT_AVAILABLE = shutil.which("git") is not None
    return _GIT_AVAILABLE


def _git_repo_root(path: Path) -> Path | None:
    """Return the git repo root for the given directory, or None if not in a repo."""
    if not _git_available():
        return None
    result = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        cwd=path,
        capture_output=True,
        text=True,
        timeout=5,
        env=_GIT_ENV,
    )
    if result.returncode != 0:
        return None
    return Path(result.stdout.strip())


def is_git_repo(vault_root: Path) -> bool:
    return _git_repo_root(vault_root) is not None


def _resolve(vault_root: Path, rel_path: str) -> tuple[Path, str] | None:
    """Return (git_root, path_relative_to_git_root) or None if not in a git repo."""
    git_root = _git_repo_root(vault_root)
    if git_root is None:
        return None
    abs_path = (vault_root / rel_path).resolve()
    try:
        git_rel = abs_path.relative_to(git_root)
    except ValueError:
        return None
    return git_root, str(git_rel)


def git_log(vault_root: Path, rel_path: str, limit: int = 50) -> list[dict]:
    resolved = _resolve(vault_root, rel_path)
    if resolved is None:
        return []
    git_root, git_rel = resolved
    result = subprocess.run(
        ["git", "--no-pager", "log", f"--format={_LOG_FORMAT}", f"-{limit}", "--", git_rel],
        cwd=git_root,
        capture_output=True,
        text=True,
        timeout=10,
        env=_GIT_ENV,
    )
    if result.returncode != 0:
        return []
    commits = []
    for line in result.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        parts = line.split(_UNIT_SEP, 4)
        if len(parts) < 5:
            continue
        commits.append({
            "hash": parts[0],
            "author_name": parts[1],
            "author_email": parts[2],
            "date": parts[3],
            "subject": parts[4],
        })
    return commits


def git_blame(vault_root: Path, rel_path: str) -> list[dict]:
    resolved = _resolve(vault_root, rel_path)
    if resolved is None:
        return []
    git_root, git_rel = resolved
    result = subprocess.run(
        ["git", "--no-pager", "blame", "--line-porcelain", "--", git_rel],
        cwd=git_root,
        capture_output=True,
        text=True,
        timeout=30,
        env=_GIT_ENV,
    )
    if result.returncode != 0:
        return []
    lines = []
    line_number = 0
    current: dict = {}
    for raw in result.stdout.splitlines():
        if len(raw) > 40 and raw[40] == " " and all(c in "0123456789abcdef" for c in raw[:40]):
            current = {"commit_hash": raw[:40]}
            line_number += 1
            current["line_number"] = line_number
        elif raw.startswith("author "):
            current["author"] = raw[7:]
        elif raw.startswith("author-time "):
            current["date"] = raw[12:]
        elif raw.startswith("\t"):
            current["content"] = raw[1:]
            lines.append(dict(current))
    return lines
