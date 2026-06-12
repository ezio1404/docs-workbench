from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nContent about widgets.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


_PROMOTE_BODY = {
    "path": "reads/alpha.md",
    "agent": "claude",
    "user_prompt": "What is this doc about?",
    "assistant_response": "This document explains widgets and their usage in detail.",
}


# ── POST /api/ai/memory/promote ───────────────────────────────────────────────

def test_promote_returns_saved_and_indexed(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json=_PROMOTE_BODY)
    assert response.status_code == 200
    data = response.json()
    assert data["saved"] is True
    assert data["indexed"] is True
    assert data["path"] == "reads/alpha.md"
    assert "memory_path" in data


def test_promote_writes_memory_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json=_PROMOTE_BODY)
    memory_rel = response.json()["memory_path"]
    memory_file = project / "ai_docs" / memory_rel
    assert memory_file.exists()
    content = memory_file.read_text(encoding="utf-8")
    assert "widgets" in content
    assert "What is this doc about?" in content


def test_promote_memory_appears_in_search(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json=_PROMOTE_BODY)

    response = client.get("/api/search", params={
        "vault_id": vault_id,
        "q": "widgets",
        "limit": 20,
        "offset": 0,
    })
    assert response.status_code == 200
    paths = [item["path"] for item in response.json()["items"]]
    memory_paths = [p for p in paths if ".airead/memory" in p]
    assert memory_paths, f"Expected memory hit in search; got paths: {paths}"


def test_promote_memory_source_is_airead(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json=_PROMOTE_BODY)

    response = client.get("/api/search", params={
        "vault_id": vault_id, "q": "widgets", "limit": 20, "offset": 0,
    })
    items = response.json()["items"]
    memory_items = [i for i in items if ".airead/memory" in i["path"]]
    assert memory_items
    assert memory_items[0]["source"] == ".airead"


def test_promote_idempotent_updates_index(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    r1 = client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json=_PROMOTE_BODY)
    r2 = client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json={
        **_PROMOTE_BODY,
        "assistant_response": "Second answer about sprockets and gears.",
    })
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r2.json()["indexed"] is True


def test_promote_nonexistent_path_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/ai/memory/promote", params={"vault_id": vault_id}, json={
        **_PROMOTE_BODY,
        "path": "reads/ghost.md",
    })
    assert response.status_code == 400


def test_existing_memory_endpoint_still_works(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/ai/memory", params={"vault_id": vault_id}, json=_PROMOTE_BODY)
    assert response.status_code == 200
    data = response.json()
    assert data["saved"] is True
    assert "indexed" not in data
