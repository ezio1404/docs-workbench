"""The routes behind the Devices page: on the PC only, and the relay really listening."""

from __future__ import annotations

import socket
from collections.abc import Iterator
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.lan import network as lan_network
from apps.api.docs_workbench_api.lan import service as lan_service
from apps.api.docs_workbench_api.lan.constants import COOKIE_NAME
from apps.api.docs_workbench_api.lan.network import Network
from apps.api.docs_workbench_api.lan.service import NO_FOLDER

from apps.api.tests.lan_helpers import make_folders

LOCAL_BASE_URL = "http://127.0.0.1:8788"
LOOPBACK = "127.0.0.1"
# A closed port refuses at once on Linux; on Windows the attempt runs into the timeout instead.
# A port that still listened would accept and then fail to answer, which is neither of these.
NOTHING_LISTENING = (httpx.ConnectError, httpx.ConnectTimeout)


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind((LOOPBACK, 0))
        return int(probe.getsockname()[1])


@pytest.fixture
def pc(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    """The app as the PC's own browser sees it, with the relay on a free port of this machine.

    The tests reach the relay over the loopback address, so for them loopback counts
    as the network. Everything else is the real relay on a real socket.
    """
    monkeypatch.setenv("DW_LAN_PORT", str(free_port()))
    monkeypatch.setattr(lan_service, "find_network", lambda: Network(LOOPBACK, "255.0.0.0", "loopback"))
    monkeypatch.setattr(lan_network, "is_private", lambda address: address.startswith("127."))
    with TestClient(main.app, base_url=LOCAL_BASE_URL) as client:
        yield client


def act(pc: TestClient, **body: object) -> httpx.Response:
    return pc.post("/api/lan", json=body)


def test_access_is_off_until_someone_turns_it_on(pc: TestClient) -> None:
    status = pc.get("/api/lan").json()

    assert status["on"] is False
    assert status["pair_url"] is None
    assert status["rights"] == {"ask": False, "change": False}
    assert status["devices"] == []


def test_it_cannot_be_turned_on_without_a_shared_folder(pc: TestClient) -> None:
    response = act(pc, action="on")

    assert response.status_code == 409
    assert response.json()["detail"] == NO_FOLDER


def test_turning_on_opens_the_relay_and_turning_off_closes_it(pc: TestClient, tmp_path: Path) -> None:
    shared, _private = make_folders(tmp_path)
    act(pc, action="share", root=str(shared.resolve()), allow=True)

    status = act(pc, action="on").json()
    pair_url = status["pair_url"]

    assert status["on"] is True and status["code"]["uses"] == 0
    assert pair_url.startswith(f"http://{LOOPBACK}:{status['port']}/pair/")

    with httpx.Client() as phone:
        without_pass = phone.get(f"{status['address']}/api/health")
        paired = phone.get(pair_url)
        with_pass = phone.get(f"{status['address']}/api/health")
        scanned = phone.post(f"{status['address']}/api/scan", json={"path": str(shared), "prefer_ai_docs": False})
        managing = phone.get(f"{status['address']}/api/lan")

    assert without_pass.status_code == 401
    assert paired.status_code == 303 and COOKIE_NAME in paired.headers["set-cookie"]
    assert with_pass.status_code == 200
    assert scanned.status_code == 200 and scanned.json()["documents"][0]["path"] == "note.md"
    assert managing.status_code == 403

    after = pc.get("/api/lan").json()
    assert len(after["devices"]) == 1 and after["devices"][0]["requests"] == 3
    assert "token_hash" not in after["devices"][0]
    assert after["refused"] == 1

    assert act(pc, action="off").json()["on"] is False
    with pytest.raises(NOTHING_LISTENING):
        httpx.get(f"{status['address']}/api/health", timeout=2)


def test_a_removed_device_loses_its_way_in(pc: TestClient, tmp_path: Path) -> None:
    shared, _private = make_folders(tmp_path)
    act(pc, action="share", root=str(shared.resolve()), allow=True)
    status = act(pc, action="on").json()

    with httpx.Client() as phone:
        phone.get(status["pair_url"])
        device_id = pc.get("/api/lan").json()["devices"][0]["id"]
        act(pc, action="revoke", id=device_id)
        after = phone.get(f"{status['address']}/api/health")

    assert after.status_code == 401
    assert pc.get("/api/lan").json()["devices"][0]["revoked_at"] is not None


def test_a_taken_port_is_reported_not_fatal(pc: TestClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    shared, _private = make_folders(tmp_path)
    act(pc, action="share", root=str(shared.resolve()), allow=True)
    port = pc.get("/api/lan").json()["port"]

    with socket.socket() as squatter:
        squatter.bind(("0.0.0.0", port))
        squatter.listen()
        response = act(pc, action="on")

    assert response.status_code == 409
    assert str(port) in response.json()["detail"]
    assert pc.get("/api/lan").json()["on"] is False


def test_the_switches_are_saved(pc: TestClient) -> None:
    act(pc, action="hours", hours=8)
    act(pc, action="ask", allow=True)
    status = pc.get("/api/lan").json()

    assert status["session_hours"] == 8
    assert status["rights"] == {"ask": True, "change": False}

    act(pc, action="change", allow=True)
    assert pc.get("/api/lan").json()["rights"] == {"ask": True, "change": True}


@pytest.mark.parametrize(
    "body",
    [
        {"action": "hours", "hours": 5},
        {"action": "revoke"},
        {"action": "ask"},
        {"action": "share", "allow": True},
    ],
)
def test_an_action_with_a_missing_or_wrong_value_is_refused(pc: TestClient, body: dict[str, object]) -> None:
    assert act(pc, **body).status_code == 400


def test_an_unknown_action_is_refused(pc: TestClient) -> None:
    assert act(pc, action="open-sesame").status_code == 422


@pytest.mark.parametrize("base_url", ["http://evil.example", "http://192.168.1.12:8788"])
def test_the_devices_routes_answer_only_under_a_local_name(base_url: str) -> None:
    client = TestClient(main.app, base_url=base_url)

    assert client.get("/api/lan").status_code == 403
    assert client.post("/api/lan", json={"action": "on"}).status_code == 403


def test_it_resumes_after_a_restart_only_while_someone_can_still_use_it(
    pc: TestClient, tmp_path: Path
) -> None:
    shared, _private = make_folders(tmp_path)
    act(pc, action="share", root=str(shared.resolve()), allow=True)
    address = act(pc, action="on").json()["address"]

    pc.__exit__(None, None, None)  # the app stops
    with pytest.raises(NOTHING_LISTENING):
        httpx.get(f"{address}/api/health", timeout=2)
    pc.__enter__()  # and starts again: the code is still valid

    assert pc.get("/api/lan").json()["on"] is True
    assert httpx.get(f"{address}/api/health", timeout=2).status_code == 401
