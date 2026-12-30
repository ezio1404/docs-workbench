"""The relay: the only part of docs-workbench that listens on the network.

It is a small ASGI app that wraps the real one. A request reaches the real app only
after four checks, in this order:

1. it comes from the same network as this PC;
2. it names this PC's own address, so a web page elsewhere cannot reach the relay
   under another name;
3. it carries a valid code (to get a pass) or a valid pass (a cookie);
4. it asks for something a device may do.

Everything a device does is counted here, which is where the numbers on the Devices
page come from.
"""

from __future__ import annotations

import html
import json
import re
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, MutableMapping

from . import device_scope
from .clock import now_stamp
from .constants import (
    AFTER_PAIRING_PATH,
    COOKIE_NAME,
    DOCUMENT_PATHS,
    NO_STORE,
    PAIR_PATH_PATTERN,
)
from .naming import device_name
from .network import Network, plain_ipv4, same_network
from .policy import clean_path, decide
from .store import SECONDS_PER_HOUR, LanStore

Scope = MutableMapping[str, Any]
Message = MutableMapping[str, Any]
Receive = Callable[[], Awaitable[Message]]
Send = Callable[[Message], Awaitable[None]]
AsgiApp = Callable[[Scope, Receive, Send], Awaitable[None]]

_PAIR_PATH = re.compile(PAIR_PATH_PATTERN)
WEBSOCKET_POLICY_VIOLATION = 1008

NOT_ON_NETWORK = "not on the same network"
WRONG_ADDRESS = "wrong address"
OLD_CODE = "old or wrong code"
NO_PASS = "no valid pass"

_MESSAGE_PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>docs-workbench</title>
<style>body{{font:16px/1.5 system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f6f5f1;color:#1d1e22}}
main{{max-width:26rem;padding:1.5rem}}h1{{font-size:1.3rem;margin:0 0 .5rem}}p{{margin:0}}
@media (prefers-color-scheme:dark){{body{{background:#15161a;color:#e8e8ec}}}}</style></head>
<body><main><h1>{title}</h1><p>{text}</p></main></body></html>"""


@dataclass
class Tally:
    """What one device did since the counts were last written to the store."""

    requests: int = 0
    documents: int = 0
    bytes: int = 0
    ip: str | None = None
    at: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {"requests": self.requests, "documents": self.documents, "bytes": self.bytes, "ip": self.ip, "at": self.at}


@dataclass
class RelayState:
    """What the relay knows only in memory. It starts again from zero when the app restarts."""

    network: Network | None = None
    started_at: str | None = None
    error: str = ""
    off_reason: str = ""
    refused: int = 0
    last_refused: dict[str, str] | None = None
    tallies: dict[int, Tally] = field(default_factory=dict)

    def tally_of(self, device_id: int) -> Tally:
        return self.tallies.setdefault(device_id, Tally())

    def take_tallies(self) -> dict[int, dict[str, Any]]:
        taken = {device_id: tally.as_dict() for device_id, tally in self.tallies.items()}
        self.tallies.clear()
        return taken


class _Request:
    """The few parts of an incoming request the relay looks at."""

    def __init__(self, scope: Scope) -> None:
        self.method = str(scope.get("method", "GET")).upper()
        self.path = str(scope.get("path", "/"))
        client = scope.get("client") or ("", 0)
        self.remote = plain_ipv4(str(client[0]))
        self.headers: dict[str, str] = {}
        for name, value in scope.get("headers", []):
            self.headers.setdefault(name.decode("latin-1").lower(), value.decode("latin-1"))

    @property
    def wants_page(self) -> bool:
        return "text/html" in self.headers.get("accept", "")

    def cookie(self, wanted: str) -> str | None:
        for part in self.headers.get("cookie", "").split(";"):
            name, _, value = part.strip().partition("=")
            if name == wanted and value:
                return value
        return None


def _without_pass(headers: list[tuple[bytes, bytes]]) -> list[tuple[bytes, bytes]]:
    """The request's headers without the pass, so it never reaches the app or its logs."""
    kept: list[tuple[bytes, bytes]] = []
    for name, value in headers:
        if name.lower() != b"cookie":
            kept.append((name, value))
            continue
        others = [part.strip() for part in value.decode("latin-1").split(";") if part.strip().partition("=")[0] != COOKIE_NAME]
        if others:
            kept.append((name, "; ".join(others).encode("latin-1")))
    return kept


class Relay:
    """Wraps the app. Call it as an ASGI app; it calls the app only for requests that pass."""

    def __init__(self, app: AsgiApp, store: LanStore, state: RelayState, port: int) -> None:
        self.app = app
        self.store = store
        self.state = state
        self.port = port

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "websocket":
            # The app has no live connections, so nothing is passed on.
            await send({"type": "websocket.close", "code": WEBSOCKET_POLICY_VIOLATION})
            return
        if scope["type"] != "http":
            return
        await self._handle(scope, receive, send)

    # ---------- answers the relay gives itself ----------

    async def _say(self, request: _Request, send: Send, status: int, title: str, text: str) -> None:
        if request.wants_page:
            body = _MESSAGE_PAGE.format(title=html.escape(title), text=html.escape(text)).encode("utf-8")
            content_type = b"text/html; charset=utf-8"
        else:
            # `detail` is the field the web app reads for an error message.
            body = json.dumps({"detail": f"{title}. {text}"}).encode("utf-8")
            content_type = b"application/json"
        headers = [(b"content-type", content_type), (b"cache-control", NO_STORE.encode("ascii"))]
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": body})

    async def _refuse(self, request: _Request, send: Send, status: int, why: str, title: str, text: str) -> None:
        """Turn a request away at the door, and remember that it happened."""
        self.state.refused += 1
        self.state.last_refused = {"ip": request.remote, "at": now_stamp(), "why": why}
        await self._say(request, send, status, title, text)

    # ---------- the checks ----------

    def _door_check(self, request: _Request) -> str | None:
        """Why a request may not come in at all, or None when it may."""
        network = self.state.network
        if not same_network(network, request.remote):
            return NOT_ON_NETWORK
        if network is None or request.headers.get("host") != f"{network.address}:{self.port}":
            return WRONG_ADDRESS
        return None

    async def _pair(self, request: _Request, send: Send, code: str) -> None:
        """A device scanned the code: give it a pass, as a cookie, and send it to the app."""
        if not self.store.matches_code(code):
            await self._refuse(
                request, send, 410, OLD_CODE,
                "This code no longer works",
                "Open the Devices page on the PC, make a new code and scan it.",
            )
            return
        token = request.cookie(COOKIE_NAME)
        known = self.store.device_for_pass(token)
        if known and token:
            self.store.extend_device(known["id"])
        else:
            user_agent = request.headers.get("user-agent", "")
            token = self.store.add_device(device_name(user_agent), user_agent, request.remote)
        max_age = self.store.session_hours() * SECONDS_PER_HOUR
        cookie = f"{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}"
        headers = [
            (b"location", AFTER_PAIRING_PATH.encode("ascii")),
            (b"cache-control", NO_STORE.encode("ascii")),
            (b"set-cookie", cookie.encode("ascii")),
        ]
        await send({"type": "http.response.start", "status": 303, "headers": headers})
        await send({"type": "http.response.body", "body": b""})

    def _count(self, request: _Request, device_id: int) -> None:
        tally = self.state.tally_of(device_id)
        tally.requests += 1
        tally.ip = request.remote
        tally.at = now_stamp()
        if request.method == "GET" and clean_path(request.path) in DOCUMENT_PATHS:
            tally.documents += 1

    # ---------- one request ----------

    async def _handle(self, scope: Scope, receive: Receive, send: Send) -> None:
        request = _Request(scope)
        blocked = self._door_check(request)
        if blocked:
            await self._refuse(
                request, send, 403, blocked,
                "Not available here",
                "docs-workbench can only be opened from the same network as the PC it runs on.",
            )
            return

        pairing = _PAIR_PATH.match(request.path)
        if pairing:
            await self._pair(request, send, pairing.group(1))
            return

        device = self.store.device_for_pass(request.cookie(COOKIE_NAME))
        if device is None:
            await self._refuse(
                request, send, 401, NO_PASS,
                "This device is not connected",
                "Open the Devices page on the PC and scan the code shown there.",
            )
            return

        self._count(request, device["id"])
        rights = self.store.rights()
        refusal = decide(request.method, request.path, rights)
        if refusal:
            await self._say(request, send, 403, refusal.title, refusal.text)
            return

        await self._pass_on(scope, receive, send, device["id"], rights.ask or rights.change, rights.change)

    async def _pass_on(
        self, scope: Scope, receive: Receive, send: Send, device_id: int, can_ask: bool, can_change: bool
    ) -> None:
        """Call the app for a device, marked as a device, and count the bytes it sends back."""

        async def counting_send(message: Message) -> None:
            if message["type"] == "http.response.body":
                self.state.tally_of(device_id).bytes += len(message.get("body", b""))
            await send(message)

        forwarded = dict(scope)
        forwarded["headers"] = _without_pass(list(scope.get("headers", [])))
        marker = device_scope.enter(
            device_scope.DeviceScope(
                device_id=device_id,
                shared_roots=self.store.shared_keys(),
                can_ask=can_ask,
                can_change=can_change,
            )
        )
        try:
            await self.app(forwarded, receive, counting_send)
        finally:
            device_scope.leave(marker)
