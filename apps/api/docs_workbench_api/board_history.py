"""Board version history — git-like, content-addressed, one SQLite file per vault.

<vault>/.airead/boards/history.sqlite3 holds:
  objects(hash, data): each tldraw record, gzip'd JSON keyed by sha256 of its
    canonical JSON — a shape that didn't change between versions is stored once.
  commits(id, board, ts, kind, message, manifest, shapes, bytes): one row per
    version; the manifest object maps record id -> hash plus the store schema.

Only snapshot["document"] is versioned (records + schema). The session part
(camera, selection) would make every checkpoint unique for no user value.
One SQLite file instead of one file per object because per-file stat is the
bottleneck on the slow /mnt/c vault mount.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .boards import boards_dir
from .models import BoardVersion
from .vault import Vault, VaultError

AUTO_CHECKPOINT_INTERVAL = timedelta(minutes=10)
# Retention for non-named versions: the newest KEEP_RECENT, plus the newest one
# per day for KEEP_DAYS days. Named versions are never pruned.
KEEP_RECENT = 20
KEEP_DAYS = 30

_SCHEMA = """
create table if not exists objects (hash text primary key, data blob not null);
create table if not exists commits (
  id integer primary key autoincrement,
  board text not null,
  ts text not null,
  kind text not null,
  message text not null default '',
  manifest text not null,
  shapes integer not null,
  bytes integer not null
);
create index if not exists commits_board on commits(board, id);
"""


class VersionNotFound(VaultError):
    """No such version for this board (mapped to HTTP 404)."""


def _db_path(vault: Vault) -> Path:
    return boards_dir(vault) / "history.sqlite3"


def _connect(vault: Vault) -> sqlite3.Connection:
    path = _db_path(vault)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    conn.executescript(_SCHEMA)
    return conn


def _canonical(obj: object) -> tuple[str, bytes]:
    data = json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(data).hexdigest(), data


def _put(conn: sqlite3.Connection, obj: object) -> str:
    digest, data = _canonical(obj)
    conn.execute("insert or ignore into objects(hash, data) values (?, ?)", (digest, gzip.compress(data, 6)))
    return digest


def _get(conn: sqlite3.Connection, digest: str) -> object:
    row = conn.execute("select data from objects where hash = ?", (digest,)).fetchone()
    if row is None:
        raise VaultError(f"History object missing: {digest[:12]}")
    return json.loads(gzip.decompress(row[0]))


def _row_to_version(row: tuple) -> BoardVersion:
    id_, ts, kind, message, shapes, size = row
    return BoardVersion(id=id_, ts=ts, kind=kind, message=message, shapes=shapes, bytes=size)


def commit(vault: Vault, board: str, snapshot: dict, kind: str, message: str = "") -> BoardVersion | None:
    """Record a version. Returns None when nothing changed since the last one
    (unless it is a named version, which is always recorded)."""
    document = snapshot.get("document", snapshot)
    store = document.get("store", {}) if isinstance(document, dict) else {}
    with closing(_connect(vault)) as conn, conn:
        records = {record_id: _put(conn, record) for record_id, record in store.items()}
        manifest_hash = _put(conn, {"schema": document.get("schema"), "records": records})
        last = conn.execute(
            "select manifest from commits where board = ? order by id desc limit 1", (board,)
        ).fetchone()
        if last and last[0] == manifest_hash and kind != "named":
            return None
        shapes = sum(1 for record_id in records if record_id.startswith("shape:"))
        size = len(_canonical(document)[1])
        ts = datetime.now(timezone.utc).isoformat()
        cur = conn.execute(
            "insert into commits(board, ts, kind, message, manifest, shapes, bytes) values (?, ?, ?, ?, ?, ?, ?)",
            (board, ts, kind, message, manifest_hash, shapes, size),
        )
        version = BoardVersion(id=cur.lastrowid, ts=ts, kind=kind, message=message, shapes=shapes, bytes=size)
        _prune(conn, board)
    return version


def checkpoint_if_due(vault: Vault, board: str, snapshot: dict) -> BoardVersion | None:
    """Autosave hook: record an automatic version at most every AUTO_CHECKPOINT_INTERVAL."""
    with closing(_connect(vault)) as conn:
        row = conn.execute(
            "select ts from commits where board = ? and kind = 'auto' order by id desc limit 1", (board,)
        ).fetchone()
    if row and datetime.now(timezone.utc) - datetime.fromisoformat(row[0]) < AUTO_CHECKPOINT_INTERVAL:
        return None
    return commit(vault, board, snapshot, "auto")


def list_versions(vault: Vault, board: str) -> list[BoardVersion]:
    with closing(_connect(vault)) as conn:
        rows = conn.execute(
            "select id, ts, kind, message, shapes, bytes from commits where board = ? order by id desc", (board,)
        ).fetchall()
    return [_row_to_version(row) for row in rows]


def load_version(vault: Vault, board: str, version_id: int) -> dict:
    """The versioned document ({"store", "schema"}) for one version."""
    with closing(_connect(vault)) as conn:
        row = conn.execute(
            "select manifest from commits where board = ? and id = ?", (board, version_id)
        ).fetchone()
        if row is None:
            raise VersionNotFound(f"Version {version_id} not found for board {board}")
        manifest = _get(conn, row[0])
        store = {record_id: _get(conn, digest) for record_id, digest in manifest["records"].items()}
    return {"store": store, "schema": manifest["schema"]}


def delete_history(vault: Vault, board: str) -> None:
    if not _db_path(vault).exists():
        return
    with closing(_connect(vault)) as conn, conn:
        conn.execute("delete from commits where board = ?", (board,))
        _collect_garbage(conn)


def _prune(conn: sqlite3.Connection, board: str) -> None:
    rows = conn.execute(
        "select id, ts from commits where board = ? and kind != 'named' order by id desc", (board,)
    ).fetchall()
    keep = {row[0] for row in rows[:KEEP_RECENT]}
    cutoff = datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS)
    seen_days: set[str] = set()
    for id_, ts in rows:
        day = ts[:10]
        if datetime.fromisoformat(ts) >= cutoff and day not in seen_days:
            seen_days.add(day)
            keep.add(id_)
    stale = [row[0] for row in rows if row[0] not in keep]
    if stale:
        conn.executemany("delete from commits where id = ?", [(id_,) for id_ in stale])
        _collect_garbage(conn)


def _collect_garbage(conn: sqlite3.Connection) -> None:
    # Mark live objects from every remaining manifest, sweep the rest.
    # ponytail: full mark-and-sweep on each prune; fine at hundreds of versions.
    live: set[str] = set()
    for (manifest_hash,) in conn.execute("select distinct manifest from commits"):
        live.add(manifest_hash)
        live.update(_get(conn, manifest_hash)["records"].values())
    dead = [row[0] for row in conn.execute("select hash from objects") if row[0] not in live]
    conn.executemany("delete from objects where hash = ?", [(digest,) for digest in dead])
