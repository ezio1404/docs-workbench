from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
from typing import Any

from .models import PathEntry, PathRegistryResult


def default_registry_path() -> Path:
    configured = os.getenv("DOCS_WORKBENCH_REGISTRY_PATH")
    if configured:
        return Path(configured).expanduser()
    data_home = os.getenv("XDG_DATA_HOME")
    if data_home:
        return Path(data_home).expanduser() / "docs-workbench" / "valid-paths.json"
    return Path.home() / ".local" / "share" / "docs-workbench" / "valid-paths.json"


DEFAULT_REGISTRY_PATH = default_registry_path()


class PathRegistry:
    def __init__(self, storage_path: Path = DEFAULT_REGISTRY_PATH, limit: int = 50):
        self.storage_path = storage_path
        self.limit = limit

    def list(self) -> PathRegistryResult:
        entries = [PathEntry(**entry) for entry in self._load_entries()]
        return PathRegistryResult(paths=entries)

    def record(self, path: str, normalized_path: str, vault_root: str, prefer_ai_docs: bool = True) -> PathRegistryResult:
        clean_path = normalized_path.strip()
        entries = self._load_entries()
        matching_indices = [
            index
            for index, entry in enumerate(entries)
            if entry.get("path") == clean_path
            or entry.get("normalized_path") == normalized_path
            or entry.get("vault_root") == vault_root
        ]
        matching_entries = [
            entry
            for entry in entries
            if entry.get("path") == clean_path
            or entry.get("normalized_path") == normalized_path
            or entry.get("vault_root") == vault_root
        ]
        scan_count = max((int(entry.get("scan_count", 0)) for entry in matching_entries), default=0) + 1
        now = datetime.now(timezone.utc).isoformat()
        entries = [
            entry
            for entry in entries
            if entry.get("path") != clean_path
            and entry.get("normalized_path") != normalized_path
            and entry.get("vault_root") != vault_root
        ]
        entry = {
            "path": clean_path,
            "normalized_path": normalized_path,
            "vault_root": vault_root,
            "prefer_ai_docs": prefer_ai_docs,
            "last_scanned_at": now,
            "scan_count": scan_count,
        }
        if matching_indices:
            entries.insert(min(min(matching_indices), len(entries)), entry)
        else:
            entries.append(entry)
        self._write_entries(entries[: self.limit])
        return self.list()

    def remove(self, path: str, vault_root: str | None = None) -> PathRegistryResult:
        clean_path = path.strip()
        entries = [
            entry
            for entry in self._load_entries()
            if not (
                entry.get("path") == clean_path
                and (vault_root is None or entry.get("vault_root") == vault_root)
            )
        ]
        self._write_entries(entries)
        return self.list()

    def _load_entries(self) -> list[dict[str, Any]]:
        if not self.storage_path.exists():
            return []
        try:
            raw = json.loads(self.storage_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            return []
        entries = raw.get("paths", []) if isinstance(raw, dict) else []
        return [entry for entry in entries if isinstance(entry, dict) and entry.get("path")]

    def _write_entries(self, entries: list[dict[str, Any]]) -> None:
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        body = json.dumps({"version": 1, "paths": entries}, indent=2)
        self.storage_path.write_text(body + "\n", encoding="utf-8")
