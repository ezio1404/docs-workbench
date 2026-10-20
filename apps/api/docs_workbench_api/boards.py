"""Visual Source Board (P7) — persisted canvas sidecars.

One JSON file per board at <vault>/.airead/boards/<name>.json. The snapshot
is the tldraw store snapshot, stored opaquely — the BE never interprets it,
so canvas-SDK upgrades don't touch this module.

Every save is atomic (temp file + os.replace) and conflict-checked: a board's
revision is the sha256 of its file bytes (not mtime — OneDrive on the /mnt/c
vault can touch mtimes), and a save carrying a stale base revision raises
BoardConflict (HTTP 409) instead of silently overwriting another tab's work.
Version history lives in board_history.py.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

from .models import BoardDoc, BoardMeta, BoardSaveResult
from .vault import AIREAD_DIR, Vault, VaultError

BOARD_SCHEMA = "airead.board.v1"
# ponytail: one size cap for every board; raise it if real boards outgrow it.
MAX_BOARD_BYTES = 20 * 1024 * 1024
# fullmatch, so a trailing "\n" can't slip past "$"; the name may not end in a
# space or dot (Windows / the /mnt/c vault mangle those).
_NAME_RE = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9 _.-]{0,78}[A-Za-z0-9_-])?")


# FastAPI runs sync handlers on a thread pool: hold this across the revision
# check and the write so two near-simultaneous saves can't both pass the check.
# ponytail: one process-wide lock; per-board locks if saves ever contend.
_SAVE_LOCK = threading.Lock()


class BoardNotFound(VaultError):
    """A valid board name with no file behind it (mapped to HTTP 404)."""


class BoardConflict(VaultError):
    """The board changed since the client's base revision (mapped to HTTP 409)."""


class BoardTooLarge(VaultError):
    """The serialized board exceeds MAX_BOARD_BYTES (mapped to HTTP 413)."""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def boards_dir(vault: Vault) -> Path:
    return vault.root / AIREAD_DIR / "boards"


def _board_path(vault: Vault, name: str) -> Path:
    if not _NAME_RE.fullmatch(name):
        raise VaultError(f"Invalid board name: {name!r}")
    return boards_dir(vault) / f"{name}.json"


def revision_of(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _current_revision(path: Path) -> str | None:
    try:
        return revision_of(path.read_bytes())
    except FileNotFoundError:
        return None


def _atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    tmp.write_bytes(data)
    # Readers never see a half-written file. Windows/OneDrive can briefly lock
    # the target, so retry the swap a few times before giving up.
    for attempt in range(5):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if attempt == 4:
                tmp.unlink(missing_ok=True)
                raise
            time.sleep(0.05 * (attempt + 1))


def list_boards(vault: Vault) -> list[BoardMeta]:
    # Name and time come from the file system: parsing every board just to list
    # names cost seconds once one board was large.
    directory = boards_dir(vault)
    if not directory.is_dir():
        return []
    metas: list[BoardMeta] = []
    for path in sorted(directory.glob("*.json")):
        if not _NAME_RE.fullmatch(path.stem):
            continue
        updated = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).isoformat()
        metas.append(BoardMeta(name=path.stem, updated_at=updated))
    return metas


def get_board(vault: Vault, name: str) -> BoardDoc:
    path = _board_path(vault, name)
    try:
        raw = path.read_bytes()
    except FileNotFoundError as exc:
        raise BoardNotFound(f"Board not found: {name}") from exc
    try:
        data = json.loads(raw)
        board = BoardDoc.model_validate(data)
    except (json.JSONDecodeError, OSError, ValueError) as exc:
        raise VaultError(f"Board unreadable: {name}") from exc
    board.revision = revision_of(raw)
    return board


def save_board(vault: Vault, name: str, snapshot: dict, base_revision: str | None = None) -> BoardSaveResult:
    """Write the board atomically.

    base_revision: None = unchecked (legacy callers); "" = create, the board
    must not exist yet; otherwise the revision the client last loaded or saved.
    """
    path = _board_path(vault, name)
    updated_at = _now()
    payload = {"schema": BOARD_SCHEMA, "name": name, "updated_at": updated_at, "snapshot": snapshot}
    data = (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")
    if len(data) > MAX_BOARD_BYTES:
        raise BoardTooLarge(f"Board is {len(data) // (1024 * 1024)} MB; the limit is {MAX_BOARD_BYTES // (1024 * 1024)} MB")
    with _SAVE_LOCK:
        if base_revision is not None:
            current = _current_revision(path)
            if (current or "") != base_revision:
                raise BoardConflict(
                    f"Board already exists: {name}" if base_revision == "" else f"Board changed since it was loaded: {name}"
                )
        _atomic_write(path, data)
    return BoardSaveResult(name=name, updated_at=updated_at, revision=revision_of(data))


def delete_board(vault: Vault, name: str) -> None:
    path = _board_path(vault, name)
    if not path.exists():
        raise BoardNotFound(f"Board not found: {name}")
    path.unlink()
