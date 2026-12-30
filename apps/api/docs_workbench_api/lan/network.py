"""Which network this PC is on, and whether an address belongs to it.

Python's standard library gives an adapter's address but not its mask, so the mask
is read from the system: `GetAdaptersInfo` on Windows, `ip` or `ifconfig` elsewhere.
"""

from __future__ import annotations

import ctypes
import ipaddress
import re
import socket
import subprocess
import sys
from dataclasses import dataclass

from .constants import (
    FALLBACK_NETMASK,
    PRIVATE_NETWORKS,
    ROUTE_PROBE_ADDRESS,
    VIRTUAL_ADAPTER_PATTERN,
)

_PRIVATE = tuple(ipaddress.ip_network(value) for value in PRIVATE_NETWORKS)
_VIRTUAL = re.compile(VIRTUAL_ADAPTER_PATTERN, re.IGNORECASE)
_COMMAND_TIMEOUT_SECONDS = 3
_IPV4_MAPPED_PREFIX = "::ffff:"

# Windows: sizes from iptypes.h.
_ERROR_BUFFER_OVERFLOW = 111
_MAX_ADAPTER_NAME = 256 + 4
_MAX_ADAPTER_DESCRIPTION = 128 + 4
_MAX_ADAPTER_ADDRESS = 8
_ADDRESS_STRING_LENGTH = 16


@dataclass(frozen=True)
class Network:
    """One adapter of this PC: its address, its mask and a name to show."""

    address: str
    netmask: str
    name: str


def plain_ipv4(address: str) -> str:
    """`::ffff:192.168.1.5`, as a dual-stack socket reports it, becomes `192.168.1.5`."""
    return address[len(_IPV4_MAPPED_PREFIX):] if address.lower().startswith(_IPV4_MAPPED_PREFIX) else address


def is_private(address: str) -> bool:
    try:
        parsed = ipaddress.ip_address(address)
    except ValueError:
        return False
    return parsed.version == 4 and any(parsed in network for network in _PRIVATE)


def same_network(network: Network | None, address: str) -> bool:
    """True when `address` is in the subnet of this PC's own network address."""
    if network is None or not is_private(address):
        return False
    subnet = ipaddress.ip_network(f"{network.address}/{network.netmask}", strict=False)
    return ipaddress.ip_address(address) in subnet


def route_address() -> str | None:
    """The address this PC uses to reach the rest of the network. Sends nothing."""
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(ROUTE_PROBE_ADDRESS)
        return str(probe.getsockname()[0])
    except OSError:
        return None
    finally:
        probe.close()


class _IpAddrString(ctypes.Structure):
    pass


_IpAddrString._fields_ = [
    ("next", ctypes.POINTER(_IpAddrString)),
    ("address", ctypes.c_char * _ADDRESS_STRING_LENGTH),
    ("mask", ctypes.c_char * _ADDRESS_STRING_LENGTH),
    ("context", ctypes.c_ulong),
]


class _IpAdapterInfo(ctypes.Structure):
    pass


# Only the start of IP_ADAPTER_INFO: nothing after the address list is read.
_IpAdapterInfo._fields_ = [
    ("next", ctypes.POINTER(_IpAdapterInfo)),
    ("combo_index", ctypes.c_ulong),
    ("adapter_name", ctypes.c_char * _MAX_ADAPTER_NAME),
    ("description", ctypes.c_char * _MAX_ADAPTER_DESCRIPTION),
    ("address_length", ctypes.c_uint),
    ("hardware_address", ctypes.c_ubyte * _MAX_ADAPTER_ADDRESS),
    ("index", ctypes.c_ulong),
    ("type", ctypes.c_uint),
    ("dhcp_enabled", ctypes.c_uint),
    ("current_ip_address", ctypes.POINTER(_IpAddrString)),
    ("ip_address_list", _IpAddrString),
]


def _windows_adapters() -> list[Network]:
    get_adapters_info = ctypes.windll.iphlpapi.GetAdaptersInfo  # type: ignore[attr-defined]
    size = ctypes.c_ulong(0)
    if get_adapters_info(None, ctypes.byref(size)) != _ERROR_BUFFER_OVERFLOW:
        return []
    buffer = ctypes.create_string_buffer(size.value)
    if get_adapters_info(buffer, ctypes.byref(size)) != 0:
        return []

    found: list[Network] = []
    adapter = ctypes.cast(buffer, ctypes.POINTER(_IpAdapterInfo))
    while adapter:
        name = adapter.contents.description.decode("mbcs", errors="replace")
        entry: _IpAddrString | None = adapter.contents.ip_address_list
        while entry is not None:
            found.append(Network(entry.address.decode("ascii"), entry.mask.decode("ascii"), name))
            entry = entry.next.contents if entry.next else None
        adapter = adapter.contents.next
    return found


def _run(command: list[str]) -> str:
    try:
        done = subprocess.run(command, capture_output=True, text=True, timeout=_COMMAND_TIMEOUT_SECONDS, check=False)
    except (OSError, subprocess.SubprocessError):
        return ""
    return done.stdout if done.returncode == 0 else ""


def _linux_adapters() -> list[Network]:
    """Lines such as `2: eth0    inet 192.168.1.12/24 brd 192.168.1.255 scope global eth0`."""
    found: list[Network] = []
    for match in re.finditer(r"^\d+:\s+(\S+)\s+inet\s+([\d.]+)/(\d+)", _run(["ip", "-o", "-4", "addr", "show"]), re.MULTILINE):
        name, address, prefix = match.groups()
        netmask = str(ipaddress.ip_network(f"0.0.0.0/{prefix}").netmask)
        found.append(Network(address, netmask, name))
    return found


def _ifconfig_adapters() -> list[Network]:
    """macOS and BSD: `en0: flags=...` followed by `inet 192.168.1.12 netmask 0xffffff00 ...`."""
    found: list[Network] = []
    name = ""
    for line in _run(["ifconfig"]).splitlines():
        header = re.match(r"^(\S+?):\s", line)
        if header:
            name = header.group(1)
            continue
        inet = re.match(r"^\s+inet\s+([\d.]+)\s+netmask\s+(0x[0-9a-fA-F]+|[\d.]+)", line)
        if inet:
            raw_mask = inet.group(2)
            netmask = str(ipaddress.ip_address(int(raw_mask, 16))) if raw_mask.startswith("0x") else raw_mask
            found.append(Network(inet.group(1), netmask, name))
    return found


def adapters() -> list[Network]:
    """Every adapter of this PC that has a private IPv4 address."""
    if sys.platform == "win32":
        found = _windows_adapters()
    else:
        found = _linux_adapters() or _ifconfig_adapters()
    return [network for network in found if is_private(network.address)]


def find_network() -> Network | None:
    """The network a phone on the same Wi-Fi would share with this PC, or None."""
    known = adapters()
    routed = route_address()
    for network in known:
        if network.address == routed:
            return network
    for network in known:
        if not _VIRTUAL.search(network.name):
            return network
    if routed and is_private(routed):
        # The mask could not be read. Assume the usual home network size.
        return Network(routed, FALLBACK_NETMASK, "network")
    return None
