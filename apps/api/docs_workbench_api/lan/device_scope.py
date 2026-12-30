"""How the app tells a request from a device apart from a request made on this PC.

The relay runs in the same process as the app and calls it directly, so it marks a
device's request with a context variable instead of a header. Nothing a device
sends can set it, and a request that reaches the app on 127.0.0.1 never has it.

`vault_tokens` checks the folder here every time a vault id is made or read. That
is the one place every route goes through, so a new route is covered without
anyone remembering to add a check.
"""

from __future__ import annotations

import os
from contextvars import ContextVar, Token
from dataclasses import dataclass
from pathlib import Path

FOLDER_NOT_SHARED = (
    "This folder is not shared with phones and tablets. Share it on the Devices page on the PC."
)


class FolderNotShared(Exception):
    """A device asked for a folder the PC has not shared. Answered with 403."""

    def __init__(self) -> None:
        super().__init__(FOLDER_NOT_SHARED)


@dataclass(frozen=True)
class DeviceScope:
    """What the device behind the current request may reach."""

    device_id: int
    shared_roots: frozenset[str]
    can_ask: bool
    can_change: bool


_current: ContextVar[DeviceScope | None] = ContextVar("docs_workbench_device_scope", default=None)


def root_key(root: str | Path) -> str:
    """One spelling for a folder, so `D:\\Docs` and `d:/docs/` compare as equal on Windows."""
    return os.path.normcase(os.path.normpath(str(root)))


def current() -> DeviceScope | None:
    """The device behind this request, or None when the request was made on this PC."""
    return _current.get()


def enter(scope: DeviceScope) -> Token[DeviceScope | None]:
    return _current.set(scope)


def leave(token: Token[DeviceScope | None]) -> None:
    _current.reset(token)


def is_shared(root: str | Path) -> bool:
    """True on this PC always; for a device only when the folder is one the PC shares."""
    scope = current()
    return scope is None or root_key(root) in scope.shared_roots


def ensure_root_allowed(root: str | Path) -> None:
    if not is_shared(root):
        raise FolderNotShared()
