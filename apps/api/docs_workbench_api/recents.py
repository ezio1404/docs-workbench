from __future__ import annotations

import json
import threading
import time
from pathlib import Path

from .vault import AIREAD_DIR, Vault

RECENTS_MAX = 50

# record_recent is a read-modify-write of one JSON file, and the server handles
# requests on a thread pool, so two can be in flight at once. Without this lock
# they overwrite each other and entries are lost.
_RECENTS_WRITE_LOCK = threading.Lock()


def _recents_path(vault: Vault) -> Path:
    return vault.root / AIREAD_DIR / "recents.json"


def _pins_path(vault: Vault) -> Path:
    return vault.root / AIREAD_DIR / "pins.json"


def _load_recents(vault: Vault) -> list[dict]:
    path = _recents_path(vault)
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("recents"), list):
            return data["recents"]
    except (json.JSONDecodeError, OSError):
        pass
    return []


def _save_recents(vault: Vault, entries: list[dict]) -> None:
    path = _recents_path(vault)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"recents": entries}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _load_pins(vault: Vault) -> list[str]:
    path = _pins_path(vault)
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("pins"), list):
            return [str(p) for p in data["pins"]]
    except (json.JSONDecodeError, OSError):
        pass
    return []


def _save_pins(vault: Vault, pins: list[str]) -> None:
    path = _pins_path(vault)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"pins": pins}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def record_recent(vault: Vault, rel_path: str) -> dict:
    """Move a document to the front of the recents list and return its entry.

    Called by POST /api/recents when a client opens a document.
    """
    entry = {"path": rel_path, "ts": time.time()}
    with _RECENTS_WRITE_LOCK:
        entries = [e for e in _load_recents(vault) if e.get("path") != rel_path]
        entries.insert(0, entry)
        _save_recents(vault, entries[:RECENTS_MAX])
    return entry


def read_recents(vault: Vault, limit: int = 20) -> list[dict]:
    entries = _load_recents(vault)
    return entries[:limit]


def read_pins(vault: Vault) -> list[str]:
    return _load_pins(vault)


def add_pin(vault: Vault, rel_path: str) -> list[str]:
    pins = _load_pins(vault)
    if rel_path not in pins:
        pins.append(rel_path)
        _save_pins(vault, pins)
    return pins


def remove_pin(vault: Vault, rel_path: str) -> list[str]:
    pins = [p for p in _load_pins(vault) if p != rel_path]
    _save_pins(vault, pins)
    return pins
