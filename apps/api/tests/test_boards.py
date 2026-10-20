"""P7 Boards — persisted canvas sidecars at <vault>/.airead/boards/<name>.json.

Save/get round-trip (snapshot stored opaquely), listing, and name validation.
"""
from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "notes" / "alpha.md", "# Alpha\n\nBody.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


SNAPSHOT = {"document": {"schema": {"v": 1}, "store": {"shape:a": {"type": "note"}}}}


def test_board_save_get_round_trip(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    resp = client.put("/api/boards/research desk", params=params, json={"snapshot": SNAPSHOT})
    assert resp.status_code == 200
    assert resp.json()["name"] == "research desk"

    resp = client.get("/api/boards/research desk", params=params)
    assert resp.status_code == 200
    assert resp.json()["snapshot"] == SNAPSHOT

    sidecar = project / ".airead" / "boards" / "research desk.json"
    assert json.loads(sidecar.read_text(encoding="utf-8"))["schema"] == "airead.board.v1"


def test_board_list_and_delete(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    client.put("/api/boards/a", params=params, json={"snapshot": SNAPSHOT})
    client.put("/api/boards/b", params=params, json={"snapshot": SNAPSHOT})

    resp = client.get("/api/boards", params=params)
    assert [b["name"] for b in resp.json()["boards"]] == ["a", "b"]

    resp = client.delete("/api/boards/a", params=params)
    assert [b["name"] for b in resp.json()["boards"]] == ["b"]

    assert client.get("/api/boards/a", params=params).status_code == 404


def test_board_name_validation(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    resp = client.put("/api/boards/..escape", params=params, json={"snapshot": SNAPSHOT})
    assert resp.status_code == 400
    # an encoded slash never reaches the handler — routing itself rejects it
    resp = client.put("/api/boards/..%2Fescape", params=params, json={"snapshot": SNAPSHOT})
    assert resp.status_code in (400, 404)
    resp = client.get("/api/boards/missing", params=params)
    assert resp.status_code == 404
    # "$" used to match before a trailing newline; trailing space/dot break on Windows mounts
    for bad in ("trail%0A", "trail ", "trail.", "-lead"):
        resp = client.put(f"/api/boards/{bad}", params=params, json={"snapshot": SNAPSHOT})
        assert resp.status_code == 400, bad
    for good in ("a", "v1.2", "research desk", "my_board-2"):
        resp = client.put(f"/api/boards/{good}", params=params, json={"snapshot": SNAPSHOT})
        assert resp.status_code == 200, good
