"""Where phone access keeps its state: one JSON file next to the app's other local state.

It holds the switches, the folders that are shared, the current code and one entry
per device. A device's pass is never stored, only its SHA-256 hash, so a copy of
this file cannot be used to pose as a device.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import threading
from pathlib import Path
from typing import Any

from .clock import later_stamp, now_stamp
from .constants import (
    CODE_BYTES,
    CODE_MINUTES,
    DEFAULT_SESSION_HOURS,
    PASS_BYTES,
    SESSION_HOURS,
    STATE_FILE_NAME,
    STATE_PATH_ENV,
    STATE_VERSION,
    USER_AGENT_MAX_LENGTH,
)
from .device_scope import root_key
from .policy import Rights

SECONDS_PER_MINUTE = 60
SECONDS_PER_HOUR = 3600
PRIVATE_FILE_MODE = 0o600

Device = dict[str, Any]
Code = dict[str, Any]


def default_state_path() -> Path:
    configured = os.getenv(STATE_PATH_ENV)
    if configured:
        return Path(configured).expanduser()
    data_home = os.getenv("XDG_DATA_HOME")
    if data_home:
        return Path(data_home).expanduser() / "docs-workbench" / STATE_FILE_NAME
    return Path.home() / ".local" / "share" / "docs-workbench" / STATE_FILE_NAME


def hash_pass(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _empty_state() -> dict[str, Any]:
    return {
        "version": STATE_VERSION,
        "enabled": False,
        "session_hours": DEFAULT_SESSION_HOURS,
        "ask": False,
        "change": False,
        "shared_roots": [],
        "code": None,
        "next_device_id": 1,
        "devices": [],
    }


class LanStore:
    """Reads and writes the state file. Safe to call from the event loop and from worker threads."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or default_state_path()
        self._lock = threading.RLock()
        self._state = self._load()

    # ---------- the file ----------

    def _load(self) -> dict[str, Any]:
        state = _empty_state()
        try:
            saved = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return state
        if isinstance(saved, dict) and saved.get("version") == STATE_VERSION:
            state.update({key: saved[key] for key in state if key in saved})
        return state

    def _save(self) -> None:
        """Write to a second file and swap it in, so a crash never leaves half a file."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        draft = self.path.with_name(self.path.name + ".tmp")
        draft.write_text(json.dumps(self._state, indent=2) + "\n", encoding="utf-8")
        if os.name == "posix":
            draft.chmod(PRIVATE_FILE_MODE)
        os.replace(draft, self.path)

    # ---------- the switches ----------

    @property
    def enabled(self) -> bool:
        return bool(self._state["enabled"])

    def set_enabled(self, value: bool) -> None:
        with self._lock:
            if self._state["enabled"] != value:
                self._state["enabled"] = value
                self._save()

    def session_hours(self) -> int:
        hours = self._state["session_hours"]
        return hours if hours in SESSION_HOURS else DEFAULT_SESSION_HOURS

    def set_session_hours(self, hours: int) -> None:
        with self._lock:
            self._state["session_hours"] = hours
            self._save()

    def rights(self) -> Rights:
        return Rights(ask=bool(self._state["ask"]), change=bool(self._state["change"]))

    def set_right(self, name: str, allow: bool) -> None:
        with self._lock:
            self._state[name] = allow
            self._save()

    # ---------- the folders a device may open ----------

    def shared_roots(self) -> list[str]:
        return list(self._state["shared_roots"])

    def shared_keys(self) -> frozenset[str]:
        return frozenset(root_key(root) for root in self._state["shared_roots"])

    def set_shared(self, root: str, allow: bool) -> None:
        with self._lock:
            key = root_key(root)
            kept = [item for item in self._state["shared_roots"] if root_key(item) != key]
            self._state["shared_roots"] = kept + [root] if allow else kept
            self._save()

    # ---------- the code on the screen ----------

    def live_code(self) -> Code | None:
        code = self._state["code"]
        return code if code and code["expires_at"] > now_stamp() else None

    def new_code(self) -> Code:
        with self._lock:
            self._state["code"] = {
                "token": secrets.token_urlsafe(CODE_BYTES),
                "created_at": now_stamp(),
                "expires_at": later_stamp(CODE_MINUTES * SECONDS_PER_MINUTE),
                "uses": 0,
            }
            self._save()
            return dict(self._state["code"])

    def matches_code(self, token: str) -> bool:
        code = self.live_code()
        return code is not None and secrets.compare_digest(str(code["token"]), token)

    # ---------- the devices ----------

    def devices(self) -> list[Device]:
        with self._lock:
            return [dict(device) for device in reversed(self._state["devices"])]

    def _can_connect(self, device: Device) -> bool:
        return not device["revoked_at"] and device["expires_at"] > now_stamp()

    def live_device_count(self) -> int:
        with self._lock:
            return sum(1 for device in self._state["devices"] if self._can_connect(device))

    def device_for_pass(self, token: str | None) -> Device | None:
        """The device that holds this pass, if the pass is still good."""
        if not token:
            return None
        wanted = hash_pass(token)
        with self._lock:
            for device in self._state["devices"]:
                if secrets.compare_digest(str(device["token_hash"]), wanted):
                    return dict(device) if self._can_connect(device) else None
        return None

    def add_device(self, name: str, user_agent: str, ip: str) -> str:
        """Record a device that scanned the code and return its new pass."""
        token = secrets.token_urlsafe(PASS_BYTES)
        with self._lock:
            self._state["devices"].append(
                {
                    "id": self._state["next_device_id"],
                    "token_hash": hash_pass(token),
                    "name": name,
                    "user_agent": user_agent[:USER_AGENT_MAX_LENGTH],
                    "ip": ip,
                    "paired_at": now_stamp(),
                    "last_seen_at": None,
                    "expires_at": later_stamp(self.session_hours() * SECONDS_PER_HOUR),
                    "revoked_at": None,
                    "requests": 0,
                    "documents": 0,
                    "bytes_sent": 0,
                }
            )
            self._state["next_device_id"] += 1
            if self._state["code"]:
                self._state["code"]["uses"] += 1
            self._save()
        return token

    def extend_device(self, device_id: int) -> None:
        """The same device scanned again: give it more time, not a second entry."""
        with self._lock:
            for device in self._state["devices"]:
                if device["id"] == device_id:
                    device["expires_at"] = later_stamp(self.session_hours() * SECONDS_PER_HOUR)
            self._save()

    def revoke(self, device_id: int | None) -> None:
        """Remove one device, or every device that can still connect when `device_id` is None."""
        with self._lock:
            for device in self._state["devices"]:
                if self._can_connect(device) and device_id in (None, device["id"]):
                    device["revoked_at"] = now_stamp()
            self._save()

    def forget_ended(self) -> None:
        """Drop the entries of devices that can no longer connect."""
        with self._lock:
            self._state["devices"] = [d for d in self._state["devices"] if self._can_connect(d)]
            self._save()

    def add_tallies(self, tallies: dict[int, dict[str, Any]]) -> None:
        """Add the counts gathered in memory to each device, in one write."""
        if not tallies:
            return
        with self._lock:
            for device in self._state["devices"]:
                tally = tallies.get(device["id"])
                if not tally:
                    continue
                device["requests"] += tally["requests"]
                device["documents"] += tally["documents"]
                device["bytes_sent"] += tally["bytes"]
                device["last_seen_at"] = tally["at"] or device["last_seen_at"]
                device["ip"] = tally["ip"] or device["ip"]
            self._save()
