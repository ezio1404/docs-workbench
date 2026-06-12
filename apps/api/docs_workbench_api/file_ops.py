from __future__ import annotations

import json
from pathlib import Path

from .vault import AIREAD_DIR, Vault, VaultError, is_airead_path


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


def delete_file(vault: Vault, rel_path: str) -> dict:
    """Delete a file and its sidecars from the vault."""
    src = vault.safe_path(rel_path)
    src_rel = src.relative_to(vault.root).as_posix()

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
