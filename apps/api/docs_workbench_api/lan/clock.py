"""Time for phone access: one fixed-width UTC format, so two stamps compare as text."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

MILLISECOND_DIGITS_TO_DROP = 3


def utc_now() -> datetime:
    """The current time. Tests replace this to move the clock."""
    return datetime.now(timezone.utc)


def stamp(moment: datetime) -> str:
    """`2026-12-29T10:15:30.123Z`: always the same length, readable by a browser."""
    text = moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")
    return text[:-MILLISECOND_DIGITS_TO_DROP] + "Z"


def now_stamp() -> str:
    return stamp(utc_now())


def later_stamp(seconds: float) -> str:
    return stamp(utc_now() + timedelta(seconds=seconds))
