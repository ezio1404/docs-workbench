"""The relay's fourth check, and the folder rule inside the app: what a device may reach and do."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.lan.device_scope import FOLDER_NOT_SHARED
from apps.api.docs_workbench_api.lan.policy import NO_CHANGES, PC_ONLY, READ_ONLY, Rights, decide

from apps.api.tests.lan_helpers import Door, make_door

LOCAL_BASE_URL = "http://127.0.0.1:8788"


def scan_on_pc(folder: Path) -> str:
    """Scan a folder as the PC does, straight to the app, and return its vault id."""
    response = TestClient(main.app, base_url=LOCAL_BASE_URL).post(
        "/api/scan", json={"path": str(folder), "prefer_ai_docs": False}
    )
    assert response.status_code == 200, response.text
    return str(response.json()["vault_id"])


def paired(tmp_path: Path) -> tuple[Door, str]:
    door = make_door(tmp_path)
    return door, door.pair()


# ---------- the folders ----------


def test_a_device_reads_a_shared_folder(tmp_path: Path) -> None:
    door, token = paired(tmp_path)

    scanned = door.scan(token, door.shared)
    assert scanned.status_code == 200, scanned.text
    vault_id = scanned.json()["vault_id"]
    tree = door.call("GET", f"/api/tree?vault_id={vault_id}", cookie=token)
    read = door.call("GET", f"/api/read?vault_id={vault_id}&path=note.md", cookie=token)

    assert [doc["path"] for doc in tree.json()["documents"]] == ["note.md"]
    assert read.status_code == 200
    assert "Hello from the shared folder." in read.text


def test_a_device_cannot_scan_a_folder_that_is_not_shared(tmp_path: Path) -> None:
    door, token = paired(tmp_path)

    response = door.scan(token, door.private)

    assert response.status_code == 403
    assert response.json()["detail"] == FOLDER_NOT_SHARED


def test_a_missing_folder_gets_the_same_answer_as_an_unshared_one(tmp_path: Path) -> None:
    door, token = paired(tmp_path)

    missing = door.scan(token, tmp_path / "does-not-exist")
    unshared = door.scan(token, door.private)

    assert (missing.status_code, missing.json()) == (unshared.status_code, unshared.json())


def test_a_device_cannot_use_a_vault_id_of_an_unshared_folder(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    private_vault_id = scan_on_pc(door.private)

    by_vault = door.call("GET", f"/api/read?vault_id={private_vault_id}&path=secret.md", cookie=token)
    listing = door.call("GET", f"/api/tree?vault_id={private_vault_id}", cookie=token)

    assert by_vault.status_code == 403
    assert listing.status_code == 403
    assert "Not for devices" not in by_vault.text


def test_a_device_cannot_use_a_document_id_of_an_unshared_folder(tmp_path: Path) -> None:
    from apps.api.docs_workbench_api.vault_tokens import document_id_for

    door, token = paired(tmp_path)
    document_id = document_id_for(scan_on_pc(door.private), "secret.md")

    response = door.call("GET", f"/api/documents/{document_id}", cookie=token)

    assert response.status_code == 403


def test_a_folder_that_stops_being_shared_closes_for_the_device(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    vault_id = door.scan(token, door.shared).json()["vault_id"]

    door.store.set_shared(str(door.shared.resolve()), False)
    response = door.call("GET", f"/api/read?vault_id={vault_id}&path=note.md", cookie=token)

    assert response.status_code == 403


def test_a_device_sees_only_the_shared_saved_folders(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    scan_on_pc(door.shared)
    scan_on_pc(door.private)

    on_device = door.call("GET", "/api/paths", cookie=token).json()["paths"]
    on_pc = TestClient(main.app, base_url=LOCAL_BASE_URL).get("/api/paths").json()["paths"]

    assert [Path(entry["vault_root"]).name for entry in on_device] == ["shared"]
    assert sorted(Path(entry["vault_root"]).name for entry in on_pc) == ["private", "shared"]


def test_a_scan_from_a_device_leaves_the_saved_folders_alone(tmp_path: Path) -> None:
    door, token = paired(tmp_path)

    door.scan(token, door.shared)

    assert main.path_registry.list().paths == []


def test_the_pc_is_not_limited_to_shared_folders(tmp_path: Path) -> None:
    door, _token = paired(tmp_path)
    vault_id = scan_on_pc(door.private)

    response = TestClient(main.app, base_url=LOCAL_BASE_URL).get(
        "/api/read", params={"vault_id": vault_id, "path": "secret.md"}
    )

    assert response.status_code == 200


# ---------- reading, asking, changing ----------


def write_request(vault_id: str) -> tuple[str, dict[str, object]]:
    return f"/api/files/write?vault_id={vault_id}", {"path": "note.md", "content": "# Changed\n", "expected_mtime_ns": None}


def test_a_device_cannot_change_files_by_default(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    vault_id = door.scan(token, door.shared).json()["vault_id"]
    url, body = write_request(vault_id)

    response = door.call("POST", url, cookie=token, json=body)

    assert response.status_code == 403
    assert NO_CHANGES.title in response.json()["detail"]
    assert "Hello from the shared folder." in (door.shared / "note.md").read_text(encoding="utf-8")


def test_a_device_can_change_files_once_the_pc_allows_it(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    vault_id = door.scan(token, door.shared).json()["vault_id"]
    door.store.set_right("change", True)
    url, body = write_request(vault_id)

    response = door.call("POST", url, cookie=token, json=body)

    assert response.status_code != 403, response.text


def test_asking_is_off_by_default_and_follows_its_switch(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    vault_id = door.scan(token, door.shared).json()["vault_id"]
    url = f"/api/ai/pack?vault_id={vault_id}"
    body = {"mode": "reader", "prompt": "What is in this note?", "path": "note.md"}

    refused = door.call("POST", url, cookie=token, json=body)
    door.store.set_right("ask", True)
    allowed = door.call("POST", url, cookie=token, json=body)

    assert refused.status_code == 403
    assert READ_ONLY.title in refused.json()["detail"]
    assert allowed.status_code != 403, allowed.text


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/lan"),
        ("POST", "/api/lan"),
        ("GET", "/api/lan/"),
        ("GET", "/devices"),
        ("POST", "/api/folders/pick"),
        ("POST", "/api/folders/open"),
        ("POST", "/api/files/open"),
        ("POST", "/api/export/pdf"),
        ("DELETE", "/api/paths"),
    ],
)
def test_some_things_stay_on_the_pc_whatever_the_rights(tmp_path: Path, method: str, path: str) -> None:
    door, token = paired(tmp_path)
    door.store.set_right("change", True)

    response = door.call(method, path, cookie=token, json={} if method == "POST" else None)

    assert response.status_code == 403
    assert PC_ONLY.title in response.json()["detail"]


@pytest.mark.parametrize(
    ("method", "path", "rights", "expected"),
    [
        ("GET", "/api/read", Rights(ask=False, change=False), None),
        ("HEAD", "/assets/app.js", Rights(ask=False, change=False), None),
        ("POST", "/api/scan", Rights(ask=False, change=False), None),
        ("POST", "/api/retrieve", Rights(ask=False, change=False), None),
        ("POST", "/api/ai/run/stream", Rights(ask=False, change=False), READ_ONLY),
        ("POST", "/api/ai/run/stream", Rights(ask=True, change=False), None),
        ("POST", "/api/ai/memory", Rights(ask=False, change=True), None),
        ("POST", "/api/annotations", Rights(ask=True, change=False), NO_CHANGES),
        ("PUT", "/api/boards/main", Rights(ask=True, change=False), NO_CHANGES),
        ("DELETE", "/api/pins", Rights(ask=False, change=True), None),
        ("POST", "/api/some/route/added/later", Rights(ask=True, change=False), NO_CHANGES),
        ("post", "/api/files/open", Rights(ask=True, change=True), PC_ONLY),
        ("GET", "/api/lanyard", Rights(ask=False, change=False), None),
    ],
)
def test_the_rule_for_what_a_device_may_do(method: str, path: str, rights: Rights, expected: object) -> None:
    assert decide(method, path, rights) == expected


def test_the_device_is_told_what_it_may_do(tmp_path: Path) -> None:
    door, token = paired(tmp_path)

    read_only = door.call("GET", "/api/device", cookie=token).json()
    door.store.set_right("ask", True)
    may_ask = door.call("GET", "/api/device", cookie=token).json()
    on_pc = TestClient(main.app, base_url=LOCAL_BASE_URL).get("/api/device").json()

    assert read_only == {"device": True, "can_ask": False, "can_change": False}
    assert may_ask == {"device": True, "can_ask": True, "can_change": False}
    assert on_pc == {"device": False, "can_ask": True, "can_change": True}


# ---------- counting ----------


def test_what_a_device_does_is_counted(tmp_path: Path) -> None:
    door, token = paired(tmp_path)
    vault_id = door.scan(token, door.shared).json()["vault_id"]
    door.call("GET", f"/api/read?vault_id={vault_id}&path=note.md", cookie=token)
    door.call("POST", "/api/folders/pick", cookie=token, json={})

    door.store.add_tallies(door.state.take_tallies())
    device = door.store.devices()[0]

    assert device["requests"] == 3
    assert device["documents"] == 1
    assert device["bytes_sent"] > 0
    assert device["last_seen_at"] is not None
    assert door.state.refused == 0  # refused by rights, not turned away at the door
