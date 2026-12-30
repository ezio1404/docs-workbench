"""Shared setup for the phone access tests: a relay in front of the real app, and a phone to call it."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.lan.constants import COOKIE_NAME
from apps.api.docs_workbench_api.lan.network import Network
from apps.api.docs_workbench_api.lan.relay import AsgiApp, Relay, RelayState
from apps.api.docs_workbench_api.lan.store import LanStore

PC_ADDRESS = "192.168.1.12"
PHONE_ADDRESS = "192.168.1.50"
OUTSIDE_ADDRESS = "203.0.113.9"
OTHER_PRIVATE_ADDRESS = "10.20.30.40"
RELAY_PORT = 8789
RELAY_HOST = f"{PC_ADDRESS}:{RELAY_PORT}"
PHONE_PORT = 50000
IPAD_USER_AGENT = "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"


@dataclass
class Door:
    """A relay with its store and state, plus the two folders the tests use."""

    relay: Relay
    store: LanStore
    state: RelayState
    shared: Path
    private: Path

    def call(
        self,
        method: str,
        path: str,
        *,
        ip: str = PHONE_ADDRESS,
        host: str = RELAY_HOST,
        cookie: str | None = None,
        json: Any = None,
        headers: dict[str, str] | None = None,
    ) -> httpx.Response:
        """Send one request to the relay as a device at `ip`."""
        sent = {"user-agent": IPAD_USER_AGENT, **(headers or {})}
        if cookie:
            sent["cookie"] = f"{COOKIE_NAME}={cookie}"

        async def send() -> httpx.Response:
            transport = httpx.ASGITransport(app=self.relay, client=(ip, PHONE_PORT))
            async with httpx.AsyncClient(transport=transport, base_url=f"http://{host}") as client:
                return await client.request(method, path, json=json, headers=sent)

        return asyncio.run(send())

    def pair(self, *, cookie: str | None = None) -> str:
        """Scan the current code and return the pass the device was given."""
        code = self.store.live_code() or self.store.new_code()
        response = self.call("GET", f"/pair/{code['token']}", cookie=cookie)
        assert response.status_code == 303, response.text
        return pass_from(response)

    def scan(self, cookie: str, folder: Path) -> httpx.Response:
        return self.call("POST", "/api/scan", cookie=cookie, json={"path": str(folder), "prefer_ai_docs": False})


def pass_from(response: httpx.Response) -> str:
    """The pass inside a `Set-Cookie` header."""
    return response.headers["set-cookie"].split(";")[0].split("=", 1)[1]


def make_folders(tmp_path: Path) -> tuple[Path, Path]:
    shared = tmp_path / "shared"
    private = tmp_path / "private"
    shared.mkdir()
    private.mkdir()
    (shared / "note.md").write_text("# Shared note\n\nHello from the shared folder.\n", encoding="utf-8")
    (private / "secret.md").write_text("# Secret\n\nNot for devices.\n", encoding="utf-8")
    return shared, private


def make_door(tmp_path: Path, app: AsgiApp | None = None) -> Door:
    """A relay on the test network, with `shared` shared and `private` not."""
    shared, private = make_folders(tmp_path)
    store = LanStore(tmp_path / "lan-access.json")
    store.set_shared(str(shared.resolve()), True)
    state = RelayState(network=Network(PC_ADDRESS, "255.255.255.0", "test network"))
    relay = Relay(app or main.app, store, state, RELAY_PORT)
    return Door(relay=relay, store=store, state=state, shared=shared, private=private)
