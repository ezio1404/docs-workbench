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


def snap(**shapes: str) -> dict:
    store = {f"shape:{key}": {"id": f"shape:{key}", "type": "geo", "label": text} for key, text in shapes.items()}
    return {"document": {"schema": {"v": 1}, "store": store}, "session": {"camera": {"x": 0}}}


def test_board_revision_conflicts_and_limits(tmp_path: Path, monkeypatch) -> None:
    from apps.api.docs_workbench_api import boards

    project = make_project(tmp_path)
    client = TestClient(main.app)
    params = {"vault_id": scan_project(client, project)}

    created = client.put("/api/boards/desk", params=params, json={"snapshot": snap(a="1"), "base_revision": ""})
    assert created.status_code == 200
    rev1 = created.json()["revision"]
    assert "snapshot" not in created.json()  # save returns metadata only
    assert client.get("/api/boards/desk", params=params).json()["revision"] == rev1

    # creating over an existing board, or saving from a stale tab, is a conflict
    assert client.put("/api/boards/desk", params=params, json={"snapshot": snap(), "base_revision": ""}).status_code == 409
    rev2 = client.put("/api/boards/desk", params=params, json={"snapshot": snap(a="2"), "base_revision": rev1}).json()["revision"]
    stale = client.put("/api/boards/desk", params=params, json={"snapshot": snap(a="3"), "base_revision": rev1})
    assert stale.status_code == 409
    assert client.get("/api/boards/desk", params=params).json()["revision"] == rev2

    # atomic writes leave no temp files behind
    assert [p.name for p in (project / ".airead" / "boards").glob(".*tmp")] == []

    monkeypatch.setattr(boards, "MAX_BOARD_BYTES", 200)
    huge = client.put("/api/boards/desk", params=params, json={"snapshot": snap(a="x" * 500), "base_revision": rev2})
    assert huge.status_code == 413


def test_board_list_does_not_parse_and_survives_corrupt_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    params = {"vault_id": scan_project(client, project)}
    write(project / ".airead" / "boards" / "broken.json", "{not json")
    assert [b["name"] for b in client.get("/api/boards", params=params).json()["boards"]] == ["broken"]
    assert client.get("/api/boards/broken", params=params).status_code == 400


def test_board_history_named_restore_dedupe_and_delete(tmp_path: Path) -> None:
    import sqlite3

    project = make_project(tmp_path)
    client = TestClient(main.app)
    params = {"vault_id": scan_project(client, project)}
    url = "/api/boards/desk"

    rev = client.put(url, params=params, json={"snapshot": snap(a="one", b="two"), "base_revision": ""}).json()["revision"]
    versions = client.get(f"{url}/versions", params=params).json()["versions"]
    assert [v["kind"] for v in versions] == ["auto"]  # first save checkpoints
    first_id = versions[0]["id"]

    named = client.post(f"{url}/versions", params=params, json={"message": "milestone"}).json()
    assert named["kind"] == "named" and named["message"] == "milestone" and named["shapes"] == 2

    # an immediate second autosave doesn't checkpoint again (10-minute interval)
    rev = client.put(url, params=params, json={"snapshot": snap(a="one", b="changed"), "base_revision": rev}).json()["revision"]
    assert len(client.get(f"{url}/versions", params=params).json()["versions"]) == 2

    restored = client.post(f"{url}/versions/{first_id}/restore", params=params, json={"base_revision": rev})
    assert restored.status_code == 200
    body = restored.json()
    assert body["snapshot"]["document"]["store"]["shape:b"]["label"] == "two"
    kinds = [v["kind"] for v in client.get(f"{url}/versions", params=params).json()["versions"]]
    assert kinds[:2] == ["restore", "auto"]  # the replaced state was checkpointed first

    # a stale restore is a conflict; an unknown version is 404
    assert client.post(f"{url}/versions/{first_id}/restore", params=params, json={"base_revision": rev}).status_code == 409
    assert client.post(f"{url}/versions/9999/restore", params=params, json={"base_revision": body["revision"]}).status_code == 404

    # content addressing: unchanged shape "a" is stored once across versions
    db = project / ".airead" / "boards" / "history.sqlite3"
    with sqlite3.connect(db) as conn:
        objects = conn.execute("select count(*) from objects").fetchone()[0]
    assert objects == 5  # a, b=two, b=changed, + 2 manifests

    assert client.delete(url, params=params).status_code == 200
    with sqlite3.connect(db) as conn:
        assert conn.execute("select count(*) from commits").fetchone()[0] == 0
        assert conn.execute("select count(*) from objects").fetchone()[0] == 0


def test_board_history_prune_keeps_named(tmp_path: Path) -> None:
    from apps.api.docs_workbench_api import board_history
    from apps.api.docs_workbench_api.vault import Vault

    project = make_project(tmp_path)
    vault = Vault.from_input(str(project), prefer_ai_docs=False)
    board_history.commit(vault, "desk", snap(a="named"), "named", "keep me")
    for i in range(board_history.KEEP_RECENT + 5):
        board_history.commit(vault, "desk", snap(a=str(i)), "auto")
    versions = board_history.list_versions(vault, "desk")
    assert sum(v.kind == "named" for v in versions) == 1
    assert sum(v.kind == "auto" for v in versions) == board_history.KEEP_RECENT
    oldest_auto = min(v.id for v in versions if v.kind == "auto")
    assert board_history.load_version(vault, "desk", oldest_auto)["store"]  # survivors still load after GC
