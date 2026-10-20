"""Visual Source Board (P7) — persisted canvas sidecars.

One JSON file per board at <vault>/.airead/boards/<name>.json. The snapshot
is the tldraw store snapshot, stored opaquely — the BE never interprets it,
so canvas-SDK upgrades don't touch this module.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from .models import BoardDoc, BoardMeta
from .vault import AIREAD_DIR, Vault, VaultError

BOARD_SCHEMA = "airead.board.v1"
# fullmatch, so a trailing "\n" can't slip past "$"; the name may not end in a
# space or dot (Windows / the /mnt/c vault mangle those).
_NAME_RE = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9 _.-]{0,78}[A-Za-z0-9_-])?")


class BoardNotFound(VaultError):
    """A valid board name with no file behind it (mapped to HTTP 404)."""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _boards_dir(vault: Vault) -> Path:
    return vault.root / AIREAD_DIR / "boards"


def _board_path(vault: Vault, name: str) -> Path:
    if not _NAME_RE.fullmatch(name):
        raise VaultError(f"Invalid board name: {name!r}")
    return _boards_dir(vault) / f"{name}.json"


def list_boards(vault: Vault) -> list[BoardMeta]:
    directory = _boards_dir(vault)
    if not directory.is_dir():
        return []
    metas: list[BoardMeta] = []
    for path in sorted(directory.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            metas.append(BoardMeta(name=data["name"], updated_at=data["updated_at"]))
        except (json.JSONDecodeError, OSError, KeyError, ValueError):
            continue
    return metas


def get_board(vault: Vault, name: str) -> BoardDoc:
    path = _board_path(vault, name)
    if not path.exists():
        raise BoardNotFound(f"Board not found: {name}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return BoardDoc.model_validate(data)
    except (json.JSONDecodeError, OSError, ValueError) as exc:
        raise VaultError(f"Board unreadable: {name}") from exc


def save_board(vault: Vault, name: str, snapshot: dict) -> BoardDoc:
    path = _board_path(vault, name)
    board = BoardDoc(name=name, updated_at=_now(), snapshot=snapshot)
    payload = {"schema": BOARD_SCHEMA, **board.model_dump()}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8")
    return board


def delete_board(vault: Vault, name: str) -> None:
    path = _board_path(vault, name)
    if not path.exists():
        raise BoardNotFound(f"Board not found: {name}")
    path.unlink()
