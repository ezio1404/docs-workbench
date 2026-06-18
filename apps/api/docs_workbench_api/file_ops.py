from __future__ import annotations

import json
import os
import shutil
import tempfile
from hashlib import sha256
from pathlib import Path

from .file_parsers import TEXT_DOC_EXTENSIONS
from .vault import AIREAD_DIR, Vault, VaultError, is_airead_path


class WriteConflictError(Exception):
    """Raised when a write's expected_mtime_ns does not match the file on disk."""

    def __init__(self, conflict_kind: str, current_mtime_ns: int | None, current_sha256: str | None) -> None:
        super().__init__(f"Write conflict: {conflict_kind}")
        self.conflict_kind = conflict_kind
        self.current_mtime_ns = current_mtime_ns
        self.current_sha256 = current_sha256


def _safe_write_path(vault: Vault, rel_path: str) -> Path:
    """Validate path is inside vault without requiring existence."""
    clean = str(rel_path).strip().replace("\\", "/").lstrip("/")
    if "\x00" in clean:
        raise VaultError("Path contains null bytes")
    if not clean:
        raise VaultError("Path is required")
    if is_airead_path(clean):
        raise VaultError(".airead sidecar files are not supported as file operation targets")
    try:
        resolved = (vault.root / clean).resolve()
    except (ValueError, OSError) as exc:
        raise VaultError(f"Destination path is invalid: {rel_path}") from exc
    try:
        resolved.relative_to(vault.root)
    except ValueError as exc:
        raise VaultError(f"Destination path is outside the active docs root: {rel_path}") from exc
    return resolved


def _annotation_sidecar(vault: Vault, rel_path: str) -> Path:
    return (vault.root / AIREAD_DIR / "annotations" / f"{rel_path}.annotations.json").resolve()


def _bookmark_sidecar(vault: Vault, rel_path: str) -> Path:
    return (vault.root / AIREAD_DIR / "bookmarks" / f"{rel_path}.bookmarks.json").resolve()


def _move_sidecar(old_sidecar: Path, new_sidecar: Path, doc_key: str, new_rel: str) -> None:
    if not old_sidecar.exists():
        return
    try:
        data = json.loads(old_sidecar.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            data[doc_key] = new_rel
        new_sidecar.parent.mkdir(parents=True, exist_ok=True)
        new_sidecar.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
        old_sidecar.unlink()
    except (OSError, json.JSONDecodeError):
        pass


def _rewrite_recents(vault: Vault, old_rel: str, new_rel: str) -> None:
    path = vault.root / AIREAD_DIR / "recents.json"
    if not path.exists():
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        entries = data.get("recents", [])
        data["recents"] = [
            {**e, "path": new_rel} if e.get("path") == old_rel else e
            for e in entries
        ]
        path.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    except (OSError, json.JSONDecodeError):
        pass


def _rewrite_pins(vault: Vault, old_rel: str, new_rel: str) -> None:
    path = vault.root / AIREAD_DIR / "pins.json"
    if not path.exists():
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        data["pins"] = [new_rel if p == old_rel else p for p in data.get("pins", [])]
        path.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    except (OSError, json.JSONDecodeError):
        pass


def _remove_from_recents(vault: Vault, rel_path: str) -> None:
    path = vault.root / AIREAD_DIR / "recents.json"
    if not path.exists():
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        data["recents"] = [e for e in data.get("recents", []) if e.get("path") != rel_path]
        path.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    except (OSError, json.JSONDecodeError):
        pass


def _remove_from_pins(vault: Vault, rel_path: str) -> None:
    path = vault.root / AIREAD_DIR / "pins.json"
    if not path.exists():
        return
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        data["pins"] = [p for p in data.get("pins", []) if p != rel_path]
        path.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    except (OSError, json.JSONDecodeError):
        pass


def move_file(vault: Vault, rel_path: str, new_rel_path: str) -> dict:
    """Move or rename a file within the vault and rewrite all sidecars."""
    src = vault.safe_path(rel_path)
    dst = _safe_write_path(vault, new_rel_path)
    if dst == src:
        raise VaultError("Source and destination are the same path")
    if dst.exists():
        raise VaultError(f"Destination already exists: {new_rel_path}")

    src_rel = src.relative_to(vault.root).as_posix()
    dst_rel = dst.relative_to(vault.root).as_posix()

    dst.parent.mkdir(parents=True, exist_ok=True)
    src.rename(dst)

    _move_sidecar(_annotation_sidecar(vault, src_rel), _annotation_sidecar(vault, dst_rel), "doc", dst_rel)
    _move_sidecar(_bookmark_sidecar(vault, src_rel), _bookmark_sidecar(vault, dst_rel), "doc", dst_rel)
    _rewrite_recents(vault, src_rel, dst_rel)
    _rewrite_pins(vault, src_rel, dst_rel)

    return {"old_path": src_rel, "new_path": dst_rel, "version_bump_required": True}


def copy_file(vault: Vault, rel_path: str, new_rel_path: str) -> dict:
    """Duplicate a file within the vault (binary-safe). Sidecars are not copied:
    a duplicate starts with no annotations/bookmarks of its own."""
    src = vault.safe_path(rel_path)
    dst = _safe_write_path(vault, new_rel_path)
    if dst == src:
        raise VaultError("Source and destination are the same path")
    if dst.exists():
        raise VaultError(f"Destination already exists: {new_rel_path}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dst)
    return {
        "old_path": src.relative_to(vault.root).as_posix(),
        "new_path": dst.relative_to(vault.root).as_posix(),
        "version_bump_required": False,
    }


def create_directory(vault: Vault, rel_path: str) -> dict:
    """Create an (initially empty) directory inside the vault."""
    dst = _safe_write_path(vault, rel_path)
    if dst.exists():
        raise VaultError(f"Destination already exists: {rel_path}")
    dst.mkdir(parents=True)
    return {"path": dst.relative_to(vault.root).as_posix(), "created": True}


def read_text_file(vault: Vault, rel_path: str) -> dict:
    """Read a Markdown/text file verbatim with the mtime token for later writes.

    Unlike /api/read this does not split frontmatter, so the editor can
    round-trip the exact file content. Stat happens before the read: if the
    file changes in between, the stale mtime makes the eventual write 409
    instead of silently clobbering.
    """
    src = vault.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
    stat = src.stat()
    return {
        "path": src.relative_to(vault.root).as_posix(),
        "content": src.read_text(encoding="utf-8"),
        "mtime_ns": stat.st_mtime_ns,
        "size": stat.st_size,
    }


def write_file(vault: Vault, rel_path: str, content: str, expected_mtime_ns: int | None) -> dict:
    """Write content to a Markdown/text file with optimistic-concurrency checking.

    `expected_mtime_ns` must match the file on disk (None means the file must
    not exist yet); otherwise WriteConflictError carries the current state so
    the client can offer reload-theirs / keep-mine.
    """
    dst = _safe_write_path(vault, rel_path)
    if dst.suffix.lower() not in TEXT_DOC_EXTENSIONS:
        raise VaultError(f"Only Markdown and text files can be written: {dst.suffix or rel_path}")
    if dst.exists() and not dst.is_file():
        raise VaultError(f"Destination is not a file: {rel_path}")

    exists = dst.is_file()
    if exists:
        stat = dst.stat()
        if expected_mtime_ns is None or expected_mtime_ns != stat.st_mtime_ns:
            kind = "file_exists" if expected_mtime_ns is None else "file_modified"
            raise WriteConflictError(kind, stat.st_mtime_ns, sha256(dst.read_bytes()).hexdigest())
    elif expected_mtime_ns is not None:
        raise WriteConflictError("file_missing", None, None)

    dst.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=dst.parent, prefix=f".{dst.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(content)
        os.replace(tmp_name, dst)
    except OSError:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise

    stat = dst.stat()
    return {
        "path": dst.relative_to(vault.root).as_posix(),
        "mtime_ns": stat.st_mtime_ns,
        "size": stat.st_size,
        "created": not exists,
    }


def delete_file(vault: Vault, rel_path: str) -> dict:
    """Delete a file (and its sidecars) or a directory (recursively) from the vault.

    Directories use the write-path guard since ``safe_path`` requires a file.
    Sidecars under a deleted directory are left in ``.airead`` (harmless; the
    next scan/revalidate drops references to the missing docs)."""
    target = _safe_write_path(vault, rel_path)
    if not target.exists():
        raise VaultError(f"Path not found: {rel_path}")
    src_rel = target.relative_to(vault.root).as_posix()

    if target.is_dir():
        shutil.rmtree(target)
        return {"path": src_rel, "deleted": True}

    src = target
    src.unlink()

    for sidecar in (
        _annotation_sidecar(vault, src_rel),
        _bookmark_sidecar(vault, src_rel),
    ):
        if sidecar.exists():
            try:
                sidecar.unlink()
            except OSError:
                pass

    _remove_from_recents(vault, src_rel)
    _remove_from_pins(vault, src_rel)

    return {"path": src_rel, "deleted": True}
