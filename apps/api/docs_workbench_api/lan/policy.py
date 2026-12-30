"""What a device may do. Reading is always allowed; asking and changing are switches on the PC.

A route that is not named here and is not a read needs the "change" right, so a
new route that changes something is refused for devices until someone turns that on.
"""

from __future__ import annotations

from dataclasses import dataclass

from .constants import (
    ASK_PREFIX,
    PC_ONLY_PREFIXES,
    PC_ONLY_REQUESTS,
    READ_METHODS,
    READ_ONLY_POSTS,
)


@dataclass(frozen=True)
class Rights:
    """The two switches on the Devices page. Changing includes asking."""

    ask: bool
    change: bool


@dataclass(frozen=True)
class Refusal:
    title: str
    text: str


PC_ONLY = Refusal("Only on the PC", "This is done on the PC that docs-workbench runs on.")
READ_ONLY = Refusal(
    "This device can only read",
    "To ask questions from here, allow it on the Devices page on the PC.",
)
NO_CHANGES = Refusal(
    "This device cannot change anything",
    "To edit, annotate or bookmark from here, allow it on the Devices page on the PC.",
)


def _under(path: str, prefix: str) -> bool:
    return path == prefix or path.startswith(prefix + "/")


def clean_path(path: str) -> str:
    """The path without a trailing slash: the app answers `/api/lan/` like `/api/lan`."""
    return path.rstrip("/") or "/"


def is_pc_only(method: str, path: str) -> bool:
    return (method, path) in PC_ONLY_REQUESTS or any(_under(path, prefix) for prefix in PC_ONLY_PREFIXES)


def decide(method: str, raw_path: str, rights: Rights) -> Refusal | None:
    """Why a device's request is refused, or None when it may go on to the app."""
    method = method.upper()
    path = clean_path(raw_path)
    if is_pc_only(method, path):
        return PC_ONLY
    if method in READ_METHODS:
        return None
    if method == "POST" and path in READ_ONLY_POSTS:
        return None
    if _under(path, ASK_PREFIX):
        return None if (rights.ask or rights.change) else READ_ONLY
    return None if rights.change else NO_CHANGES
