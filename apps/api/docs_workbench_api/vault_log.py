from __future__ import annotations

"""F-24 Per-vault structured log ring buffer.

Appends newline-delimited JSON entries to
  <vault>/.airead/log/events.jsonl

and rotates to keep at most `max_entries` lines (default: 1000).

Each entry is a flat JSON object:
  {
    "ts":     "2026-05-22T14:35:01Z",   # UTC ISO-8601
    "event":  "ask" | "rename" | "delete" | ...,
    "vault":  "<vault root basename>",
    "path":   "<vault-relative path>",  # optional
    "detail": {...}                     # optional, event-specific
  }

All writes are best-effort — a logging failure must never crash a request.
"""

import json
import os
from datetime import UTC, datetime
from pathlib import Path

LOG_FILENAME = "events.jsonl"
DEFAULT_MAX_ENTRIES = 1000

_max_entries: int = DEFAULT_MAX_ENTRIES


def configure(max_entries: int = DEFAULT_MAX_ENTRIES) -> None:
    """Override the ring-buffer retention limit."""
    global _max_entries
    _max_entries = max(1, max_entries)


def _log_path(vault_root: Path) -> Path:
    return vault_root / ".airead" / "log" / LOG_FILENAME


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def _rotate(log_file: Path, max_entries: int) -> None:
    """Keep at most max_entries lines; discard oldest."""
    try:
        lines = log_file.read_bytes().splitlines(keepends=True)
        if len(lines) > max_entries:
            log_file.write_bytes(b"".join(lines[-max_entries:]))
    except OSError:
        pass


def emit(
    vault_root: Path,
    event: str,
    path: str | None = None,
    detail: dict | None = None,
) -> None:
    """Append one structured log entry; swallow all errors."""
    try:
        entry: dict = {
            "ts": _utc_now(),
            "event": event,
            "vault": vault_root.name,
        }
        if path is not None:
            entry["path"] = path
        if detail:
            entry["detail"] = detail

        log_file = _log_path(vault_root)
        log_file.parent.mkdir(parents=True, exist_ok=True)

        line = json.dumps(entry, ensure_ascii=False) + "\n"
        flags = os.O_WRONLY | os.O_CREAT | os.O_APPEND
        fd = os.open(log_file, flags, 0o600)
        try:
            os.write(fd, line.encode("utf-8"))
        finally:
            os.close(fd)

        _rotate(log_file, _max_entries)
    except Exception:  # noqa: BLE001
        pass


def read_log(vault_root: Path, limit: int = 100) -> list[dict]:
    """Return the most recent `limit` entries; empty list on any error."""
    try:
        log_file = _log_path(vault_root)
        if not log_file.exists():
            return []
        lines = log_file.read_bytes().splitlines()
        recent = lines[-limit:] if len(lines) > limit else lines
        entries = []
        for line in recent:
            try:
                entries.append(json.loads(line))
            except (json.JSONDecodeError, ValueError):
                pass
        return entries
    except OSError:
        return []
