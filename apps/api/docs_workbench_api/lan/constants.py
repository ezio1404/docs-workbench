"""Fixed values for phone and tablet access."""

from __future__ import annotations

# --- where the relay listens and where its state is kept ---

LAN_PORT_ENV = "DW_LAN_PORT"
DEFAULT_LAN_PORT = 8789
LAN_HOST = "0.0.0.0"
STATE_PATH_ENV = "DOCS_WORKBENCH_LAN_STATE_PATH"
STATE_FILE_NAME = "lan-access.json"
STATE_VERSION = 1

# --- the code on the screen and the pass on the device ---

CODE_MINUTES = 10
CODE_BYTES = 18
PASS_BYTES = 32
SESSION_HOURS = (1, 8, 24, 168)
DEFAULT_SESSION_HOURS = 24
COOKIE_NAME = "docs_workbench_device"
PAIR_PATH_PATTERN = r"^/pair/([A-Za-z0-9_-]{20,})$"
AFTER_PAIRING_PATH = "/"
USER_AGENT_MAX_LENGTH = 300

# --- housekeeping ---

FLUSH_SECONDS = 2
SWEEP_SECONDS = 30
RELAY_STOP_SECONDS = 2
RELAY_START_SECONDS = 5

# --- which network ---

# An address that is never routed (TEST-NET-1). Connecting a UDP socket to it sends
# nothing; it only makes the system pick the address this PC would use to go out.
ROUTE_PROBE_ADDRESS = ("192.0.2.1", 53)
PRIVATE_NETWORKS = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16")
VIRTUAL_ADAPTER_PATTERN = r"vEthernet|WSL|Hyper-V|VirtualBox|VMware|Loopback|Bluetooth|docker|veth|^lo$"
FALLBACK_NETMASK = "255.255.255.0"

# --- what a device may do ---

READ_METHODS = frozenset({"GET", "HEAD"})

# POST requests that only read. A device may always send them.
READ_ONLY_POSTS = frozenset({"/api/scan", "/api/retrieve", "/api/bundle"})

# Everything under here that is not a read needs the "ask" right.
ASK_PREFIX = "/api/ai"

# Never from a device, whatever its rights: managing devices, and anything that
# opens a window or starts a program on the PC.
PC_ONLY_PREFIXES = (
    "/devices",
    "/api/lan",
    "/api/folders/pick",
    "/api/folders/open",
    "/api/files/open",
    "/api/export/pdf",
)
# The list of saved folders belongs to the PC: a device may read its shared part,
# never remove from it.
PC_ONLY_REQUESTS = frozenset({("DELETE", "/api/paths")})

# Requests counted as "documents opened" on the Devices page.
DOCUMENT_PATHS = frozenset({"/api/read", "/api/files"})

# --- the management routes ---

# The Devices page talks to the app on this PC only. A request that names another
# host reached the app under a borrowed name, so it is refused.
LOCAL_HOSTNAMES = frozenset({"127.0.0.1", "localhost", "::1"})

NO_STORE = "no-store"
