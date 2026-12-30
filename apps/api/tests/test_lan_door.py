"""The relay's first three checks: same network, right address, a code or a pass."""

from __future__ import annotations

import json
from datetime import timedelta
from pathlib import Path

import pytest

from apps.api.docs_workbench_api.lan import clock
from apps.api.docs_workbench_api.lan.constants import COOKIE_NAME
from apps.api.docs_workbench_api.lan.relay import NO_PASS, NOT_ON_NETWORK, OLD_CODE, WRONG_ADDRESS, Relay
from apps.api.docs_workbench_api.lan.store import hash_pass

from apps.api.tests.lan_helpers import (
    OTHER_PRIVATE_ADDRESS,
    OUTSIDE_ADDRESS,
    PC_ADDRESS,
    make_door,
    pass_from,
)

DAY_SECONDS = 24 * 3600


def test_a_device_without_a_pass_is_turned_away(tmp_path: Path) -> None:
    door = make_door(tmp_path)

    response = door.call("GET", "/api/health")

    assert response.status_code == 401
    assert door.state.refused == 1
    assert door.state.last_refused is not None and door.state.last_refused["why"] == NO_PASS


@pytest.mark.parametrize("address", [OUTSIDE_ADDRESS, OTHER_PRIVATE_ADDRESS, "127.0.0.1", "not-an-address"])
def test_a_request_from_outside_the_network_is_refused(tmp_path: Path, address: str) -> None:
    door = make_door(tmp_path)
    code = door.store.new_code()

    response = door.call("GET", f"/pair/{code['token']}", ip=address)

    assert response.status_code == 403
    assert door.state.last_refused is not None and door.state.last_refused["why"] == NOT_ON_NETWORK
    assert door.store.devices() == []


@pytest.mark.parametrize("host", ["evil.example", f"{PC_ADDRESS}:9999", PC_ADDRESS, "localhost:8789"])
def test_a_request_that_names_another_address_is_refused(tmp_path: Path, host: str) -> None:
    door = make_door(tmp_path)
    code = door.store.new_code()

    response = door.call("GET", f"/pair/{code['token']}", host=host)

    assert response.status_code == 403
    assert door.state.last_refused is not None and door.state.last_refused["why"] == WRONG_ADDRESS


def test_a_wrong_code_is_refused(tmp_path: Path) -> None:
    door = make_door(tmp_path)
    door.store.new_code()

    response = door.call("GET", "/pair/" + "x" * 24)

    assert response.status_code == 410
    assert door.state.last_refused is not None and door.state.last_refused["why"] == OLD_CODE
    assert "set-cookie" not in response.headers


def test_an_expired_code_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    door = make_door(tmp_path)
    code = door.store.new_code()
    real_now = clock.utc_now()
    monkeypatch.setattr(clock, "utc_now", lambda: real_now + timedelta(minutes=11))

    response = door.call("GET", f"/pair/{code['token']}")

    assert response.status_code == 410


def test_the_right_code_gives_a_pass_as_a_cookie(tmp_path: Path) -> None:
    door = make_door(tmp_path)
    code = door.store.new_code()

    response = door.call("GET", f"/pair/{code['token']}")

    assert response.status_code == 303
    assert response.headers["location"] == "/"
    cookie = response.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE_NAME}=")
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie
    assert f"Max-Age={DAY_SECONDS}" in cookie
    device = door.store.devices()[0]
    assert device["name"] == "Safari on iPad"
    assert door.store.live_code()["uses"] == 1  # type: ignore[index]


def test_only_the_hash_of_the_pass_is_stored(tmp_path: Path) -> None:
    door = make_door(tmp_path)

    token = door.pair()

    saved = door.store.path.read_text(encoding="utf-8")
    assert token not in saved
    assert json.loads(saved)["devices"][0]["token_hash"] == hash_pass(token)


def test_a_pass_lets_the_device_in(tmp_path: Path) -> None:
    door = make_door(tmp_path)
    token = door.pair()

    response = door.call("GET", "/api/health", cookie=token)

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_scanning_again_gives_more_time_not_a_second_device(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    door = make_door(tmp_path)
    token = door.pair()
    first_expiry = door.store.devices()[0]["expires_at"]
    real_now = clock.utc_now()
    monkeypatch.setattr(clock, "utc_now", lambda: real_now + timedelta(minutes=5))

    code = door.store.live_code()
    assert code is not None
    response = door.call("GET", f"/pair/{code['token']}", cookie=token)

    devices = door.store.devices()
    assert len(devices) == 1
    assert devices[0]["expires_at"] > first_expiry
    assert pass_from(response) == token
    assert code["uses"] == 1


def test_one_code_serves_several_devices(tmp_path: Path) -> None:
    door = make_door(tmp_path)

    first, second = door.pair(), door.pair()

    assert first != second
    assert len(door.store.devices()) == 2
    assert door.store.live_code()["uses"] == 2  # type: ignore[index]


def test_an_expired_pass_is_refused(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    door = make_door(tmp_path)
    token = door.pair()
    real_now = clock.utc_now()
    monkeypatch.setattr(clock, "utc_now", lambda: real_now + timedelta(hours=25))

    response = door.call("GET", "/api/health", cookie=token)

    assert response.status_code == 401


def test_a_removed_device_is_refused(tmp_path: Path) -> None:
    door = make_door(tmp_path)
    token = door.pair()
    door.store.revoke(door.store.devices()[0]["id"])

    response = door.call("GET", "/api/health", cookie=token)

    assert response.status_code == 401


def test_a_page_request_is_answered_with_a_page_and_an_api_request_with_json(tmp_path: Path) -> None:
    door = make_door(tmp_path)

    page = door.call("GET", "/", headers={"accept": "text/html"})
    data = door.call("GET", "/api/tree", headers={"accept": "application/json"})

    assert page.headers["content-type"].startswith("text/html")
    assert "This device is not connected" in page.text
    assert "detail" in data.json()
    assert page.headers["cache-control"] == "no-store"


def test_the_pass_is_not_passed_on_to_the_app(tmp_path: Path) -> None:
    seen: dict[str, str] = {}

    async def probe(scope, receive, send) -> None:  # type: ignore[no-untyped-def]
        for name, value in scope["headers"]:
            seen[name.decode()] = value.decode()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    door = make_door(tmp_path, app=probe)
    token = door.pair()

    response = door.call("GET", "/anything", headers={"cookie": f"theme=dark; {COOKIE_NAME}={token}"})

    assert response.status_code == 200

    assert token not in seen.get("cookie", "")
    assert seen.get("cookie") == "theme=dark"


def test_live_connections_are_refused(tmp_path: Path) -> None:
    import asyncio

    door = make_door(tmp_path)
    sent: list[dict[str, object]] = []

    async def send(message: dict[str, object]) -> None:
        sent.append(message)

    async def receive() -> dict[str, object]:
        return {"type": "websocket.connect"}

    relay: Relay = door.relay
    asyncio.run(relay({"type": "websocket", "path": "/", "headers": []}, receive, send))  # type: ignore[arg-type]

    assert sent == [{"type": "websocket.close", "code": 1008}]
