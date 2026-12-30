"""Turning phone access on and off, and reporting on it.

The relay is a second server in the same process and the same event loop as the
app. It is off until someone turns it on, and it closes by itself once no code and
no device could still use it.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import os
import socket
import sys
from typing import Any, Iterator

import uvicorn

from .clock import now_stamp
from .constants import (
    CODE_MINUTES,
    DEFAULT_LAN_PORT,
    FLUSH_SECONDS,
    LAN_HOST,
    LAN_PORT_ENV,
    RELAY_START_SECONDS,
    RELAY_STOP_SECONDS,
    SESSION_HOURS,
    SWEEP_SECONDS,
)
from .models import LanCode, LanDevice, LanNetwork, LanRefused, LanRights, LanStatus
from .network import find_network
from .relay import AsgiApp, Relay, RelayState
from .store import LanStore

logger = logging.getLogger(__name__)

WEB_MOUNT_NAME = "web"
START_POLL_SECONDS = 0.02
NO_NETWORK = "This PC is not connected to a network."
NO_FOLDER = "Choose at least one folder to share first."
NOT_STARTED = "The relay did not start."
EXPIRED = "It switched itself off because the code and every device had expired."


def lan_port() -> int:
    return int(os.getenv(LAN_PORT_ENV) or DEFAULT_LAN_PORT)


class _RelayServer(uvicorn.Server):
    """A uvicorn server that leaves the process's signal handlers to the main server."""

    @contextlib.contextmanager
    def capture_signals(self) -> Iterator[None]:
        yield


def _open_socket(port: int) -> socket.socket:
    """Bind the relay's port here, so a taken port is an error to report and not a crash."""
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if sys.platform == "win32":
            # On Windows SO_REUSEADDR would let another program take the same port.
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        listener.bind((LAN_HOST, port))
    except OSError:
        listener.close()
        raise
    return listener


class LanAccess:
    """Owns the relay server, its timers and the store. One per app."""

    def __init__(self, app: AsgiApp, store: LanStore | None = None, port: int | None = None) -> None:
        self.app = app
        self.store = store or LanStore()
        self.port = port or lan_port()
        self.state = RelayState()
        self._server: _RelayServer | None = None
        self._serving: asyncio.Task[None] | None = None
        self._timers: list[asyncio.Task[None]] = []
        self._closing: asyncio.Task[None] | None = None

    @property
    def on(self) -> bool:
        return self._server is not None

    # ---------- on and off ----------

    async def _start(self) -> str:
        """Open the door. Returns '' when it is open, or what went wrong."""
        self.state.network = await asyncio.to_thread(find_network)
        if self.on:
            return ""
        if not self.state.network:
            self.state.error = NO_NETWORK
            return NO_NETWORK
        try:
            listener = _open_socket(self.port)
        except OSError:
            self.state.error = f"Port {self.port} is already in use on this PC."
            return self.state.error

        relay = Relay(self.app, self.store, self.state, self.port)
        config = uvicorn.Config(
            relay,
            lifespan="off",
            log_config=None,
            access_log=False,
            server_header=False,
            timeout_graceful_shutdown=RELAY_STOP_SECONDS,
        )
        server = _RelayServer(config)
        serving = asyncio.create_task(server.serve(sockets=[listener]))
        if not await self._wait_until_started(server, serving):
            await self._close(server, serving)
            self.state.error = NOT_STARTED
            return NOT_STARTED

        self._server = server
        self._serving = serving
        self.state.error = ""
        self.state.off_reason = ""
        self.state.started_at = now_stamp()
        self._timers = [
            asyncio.create_task(self._every(FLUSH_SECONDS, self._flush)),
            asyncio.create_task(self._every(SWEEP_SECONDS, self._sweep)),
        ]
        return ""

    @staticmethod
    async def _wait_until_started(server: _RelayServer, serving: asyncio.Task[None]) -> bool:
        waited = 0.0
        while not server.started and waited < RELAY_START_SECONDS:
            if serving.done():
                return False
            await asyncio.sleep(START_POLL_SECONDS)
            waited += START_POLL_SECONDS
        return server.started

    @staticmethod
    async def _close(server: _RelayServer, serving: asyncio.Task[None]) -> None:
        """Ask the relay server to stop and wait for it, without letting its failure spread."""
        server.should_exit = True
        with contextlib.suppress(asyncio.TimeoutError, Exception):
            await asyncio.wait_for(serving, timeout=RELAY_STOP_SECONDS * 2)

    async def _stop(self, reason: str = "") -> None:
        for timer in self._timers:
            timer.cancel()
        self._timers = []
        await self._flush()
        server, serving = self._server, self._serving
        self._server = None
        self._serving = None
        if server is not None and serving is not None:
            await self._close(server, serving)
        self.state.started_at = None
        self.state.off_reason = reason

    async def turn_on(self) -> str:
        if not self.store.shared_roots():
            return NO_FOLDER
        problem = await self._start()
        self.store.set_enabled(not problem)
        if not problem and not self.store.live_code():
            self.store.new_code()
        return problem

    async def turn_off(self) -> None:
        self.store.set_enabled(False)
        await self._stop()

    async def resume(self) -> None:
        """When the app starts: open the door again only if a code or a device could still use it."""
        if not self.store.enabled:
            return
        if self.store.live_code() or self.store.live_device_count() > 0:
            await self._start()
        else:
            self.store.set_enabled(False)

    async def shutdown(self) -> None:
        """When the app stops. Access stays switched on in the store, for the next start."""
        await self._stop()

    # ---------- housekeeping ----------

    async def _every(self, seconds: float, job: Any) -> None:
        while True:
            await asyncio.sleep(seconds)
            try:
                await job()
            except Exception:  # a failed round must not end the timer
                logger.exception("Phone access housekeeping failed")

    async def _flush(self) -> None:
        """Write the counts gathered in memory. A page that loads many files is one write."""
        self.store.add_tallies(self.state.take_tallies())

    async def _sweep(self) -> None:
        """Follow a change of network, and close the door once nobody holds a way in."""
        self.state.network = await asyncio.to_thread(find_network)
        if self.on and not self.store.live_code() and self.store.live_device_count() == 0:
            self.store.set_enabled(False)
            # Stopping cancels the timers, and this runs inside one of them: hand the
            # stop to a task of its own so it is not cancelled half-way.
            self._closing = asyncio.create_task(self._stop(EXPIRED))

    def _connections(self) -> list[Any]:
        server = self._server
        return list(server.server_state.connections) if server is not None else []

    def close_connections(self) -> None:
        """A removed device may still hold an open connection. Close them all; the others reconnect."""
        for connection in self._connections():
            transport = getattr(connection, "transport", None)
            if transport is not None:
                transport.close()

    # ---------- actions from the Devices page ----------

    def revoke(self, device_id: int | None) -> None:
        self.store.revoke(device_id)
        self.close_connections()

    def set_shared(self, root: str, allow: bool) -> None:
        self.store.set_shared(root, allow)
        if not allow:
            self.close_connections()

    # ---------- the report ----------

    def _page_served(self) -> bool:
        return any(getattr(route, "name", None) == WEB_MOUNT_NAME for route in getattr(self.app, "routes", []))

    async def status(self) -> LanStatus:
        self.state.network = await asyncio.to_thread(find_network)
        await self._flush()
        network = self.state.network
        code = self.store.live_code()
        address = f"http://{network.address}:{self.port}" if network else None
        rights = self.store.rights()
        return LanStatus(
            on=self.on,
            error=self.state.error,
            off_reason=self.state.off_reason,
            network=LanNetwork(address=network.address, netmask=network.netmask, name=network.name) if network else None,
            address=address,
            pair_url=f"{address}/pair/{code['token']}" if self.on and code and address else None,
            code=LanCode(created_at=code["created_at"], expires_at=code["expires_at"], uses=code["uses"]) if code else None,
            code_minutes=CODE_MINUTES,
            session_hours=self.store.session_hours(),
            session_hour_choices=list(SESSION_HOURS),
            rights=LanRights(ask=rights.ask or rights.change, change=rights.change),
            shared_roots=self.store.shared_roots(),
            page_served=self._page_served(),
            port=self.port,
            started_at=self.state.started_at,
            open_connections=len(self._connections()),
            refused=self.state.refused,
            last_refused=LanRefused(**self.state.last_refused) if self.state.last_refused else None,
            devices=[LanDevice(**{k: v for k, v in device.items() if k != "token_hash"}) for device in self.store.devices()],
            now=now_stamp(),
        )
