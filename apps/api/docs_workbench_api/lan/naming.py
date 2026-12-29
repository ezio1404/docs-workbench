"""A label for a device, worked out from what its browser says about itself.

It is a label for the Devices page, not a proof of who is holding the device.
"""

from __future__ import annotations

import re

UNKNOWN_SYSTEM = "Unknown device"

# First match wins, so the order matters: an iPad also says "Mac OS X", Edge also says "Chrome".
_SYSTEMS = (
    (r"iPad", "iPad"),
    (r"iPhone", "iPhone"),
    (r"Android.*Mobile", "Android phone"),
    (r"Android", "Android tablet"),
    (r"Windows", "Windows PC"),
    (r"Macintosh|Mac OS X", "Mac or iPad"),
    (r"Linux|CrOS", "Linux PC"),
)
_BROWSERS = (
    (r"Edg(e|A|iOS)?/", "Edge"),
    (r"SamsungBrowser", "Samsung Internet"),
    (r"OPR/|Opera", "Opera"),
    (r"Firefox|FxiOS", "Firefox"),
    (r"Chrome|CriOS", "Chrome"),
    (r"Safari", "Safari"),
)


def _first_match(table: tuple[tuple[str, str], ...], user_agent: str) -> str:
    return next((label for pattern, label in table if re.search(pattern, user_agent)), "")


def device_name(user_agent: str) -> str:
    """`Chrome on Android phone`, or just the system when the browser is not recognised."""
    system = _first_match(_SYSTEMS, user_agent) or UNKNOWN_SYSTEM
    browser = _first_match(_BROWSERS, user_agent)
    return f"{browser} on {system}" if browser else system
