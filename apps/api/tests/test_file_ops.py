from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n")
    write(project / "ai_docs" / "notes" / "note.md", "# Note\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


def create_annotation(client: TestClient, vault_id: str, path: str) -> str:
    resp = client.post("/api/annotations", params={"vault_id": vault_id}, json={
        "path": path, "comment": "test note", "selected_text": "Alpha",
        "start_offset": 2, "end_offset": 7,
    })
    assert resp.status_code == 200
    return resp.json()["annotations"][0]["id"]


def create_bookmark(client: TestClient, vault_id: str, path: str) -> str:
    resp = client.post("/api/bookmarks", params={"vault_id": vault_id}, json={
        "path": path, "message": "test bookmark", "selected_text": "Alpha",
        "start_offset": 2, "end_offset": 7,
    })
    assert resp.status_code == 200
    return resp.json()["bookmarks"][0]["id"]


# ── POST /api/files/move ──────────────────────────────────────────────────────

def test_move_file_changes_location(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_moved.md",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["old_path"] == "reads/alpha.md"
    assert data["new_path"] == "reads/alpha_moved.md"
    assert data["version_bump_required"] is True

    assert (project / "ai_docs" / "reads" / "alpha_moved.md").exists()
    assert not (project / "ai_docs" / "reads" / "alpha.md").exists()


def test_move_file_into_subdirectory(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "notes/alpha.md",
    })
    assert response.status_code == 200
    assert (project / "ai_docs" / "notes" / "alpha.md").exists()


def test_move_file_carries_annotations(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    create_annotation(client, vault_id, "reads/alpha.md")

    client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_v2.md",
    })

    resp = client.get("/api/annotations", params={"path": "reads/alpha_v2.md", "vault_id": vault_id})
    assert resp.status_code == 200
    assert len(resp.json()["annotations"]) == 1
    assert resp.json()["doc"] == "reads/alpha_v2.md"


def test_move_file_carries_bookmarks(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    create_bookmark(client, vault_id, "reads/alpha.md")

    client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_v2.md",
    })

    resp = client.get("/api/bookmarks", params={"path": "reads/alpha_v2.md", "vault_id": vault_id})
    assert resp.status_code == 200
    assert len(resp.json()["bookmarks"]) == 1


def test_move_file_updates_recents(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    client.post("/api/recents", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_moved.md",
    })

    resp = client.get("/api/recents", params={"vault_id": vault_id})
    paths = [e["path"] for e in resp.json()["entries"]]
    assert "reads/alpha_moved.md" in paths
    assert "reads/alpha.md" not in paths


def test_move_file_updates_pins(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_moved.md",
    })

    resp = client.get("/api/pins", params={"vault_id": vault_id})
    assert "reads/alpha_moved.md" in resp.json()["pins"]
    assert "reads/alpha.md" not in resp.json()["pins"]


def test_move_file_same_path_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha.md",
    })
    assert response.status_code == 400


def test_move_nonexistent_file_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/ghost.md", "new_path": "reads/ghost2.md",
    })
    assert response.status_code == 400


def test_move_to_existing_path_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/beta.md",
    })
    assert response.status_code == 400


def test_move_traversal_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "../outside.md",
    })
    assert response.status_code == 400


# ── POST /api/files/rename ────────────────────────────────────────────────────

def test_rename_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/rename", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha_renamed.md",
    })
    assert response.status_code == 200
    assert (project / "ai_docs" / "reads" / "alpha_renamed.md").exists()


# ── POST /api/files/delete ────────────────────────────────────────────────────

def test_delete_file_removes_it(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/alpha.md"
    assert data["deleted"] is True
    assert not (project / "ai_docs" / "reads" / "alpha.md").exists()


def test_delete_file_cleans_annotation_sidecar(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    create_annotation(client, vault_id, "reads/alpha.md")

    client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    sidecar = project / "ai_docs" / ".airead" / "annotations" / "reads" / "alpha.md.annotations.json"
    assert not sidecar.exists()


def test_delete_file_removes_from_recents(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    client.post("/api/recents", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    resp = client.get("/api/recents", params={"vault_id": vault_id})
    paths = [e["path"] for e in resp.json()["entries"]]
    assert "reads/alpha.md" not in paths


def test_delete_file_removes_from_pins(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    resp = client.get("/api/pins", params={"vault_id": vault_id})
    assert "reads/alpha.md" not in resp.json()["pins"]


def test_delete_nonexistent_file_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/ghost.md"})
    assert response.status_code == 400


def test_delete_folder_recursively(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads"})
    assert response.status_code == 200
    assert response.json()["deleted"] is True
    assert not (project / "ai_docs" / "reads").exists()
    assert (project / "ai_docs" / "notes" / "note.md").exists()


# ── POST /api/files/copy ──────────────────────────────────────────────────────

def test_copy_file_duplicates_content(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/copy", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/alpha copy.md",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["new_path"] == "reads/alpha copy.md"
    assert data["version_bump_required"] is False
    assert (project / "ai_docs" / "reads" / "alpha.md").exists()  # original kept
    assert (project / "ai_docs" / "reads" / "alpha copy.md").read_text(encoding="utf-8") == "# Alpha\n"


def test_copy_to_existing_path_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/copy", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "new_path": "reads/beta.md",
    })
    assert response.status_code == 400


# ── POST /api/folders/create + empty-directory scanning ───────────────────────

def test_create_folder(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/folders/create", params={"vault_id": vault_id}, json={"path": "reads/sub"})
    assert response.status_code == 200
    assert response.json() == {"path": "reads/sub", "created": True}
    assert (project / "ai_docs" / "reads" / "sub").is_dir()


def test_create_existing_folder_is_error(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/folders/create", params={"vault_id": vault_id}, json={"path": "reads"})
    assert response.status_code == 400


def test_scan_reports_empty_directories(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/folders/create", params={"vault_id": vault_id}, json={"path": "ideas"})
    rescan = client.post("/api/scan", json={"path": str(project)})
    assert rescan.status_code == 200
    data = rescan.json()
    assert "ideas" in data["empty_directories"]
    # A brand-new top-level empty folder still earns a source column.
    assert "ideas" in data["sources"]


def test_scan_ignores_empty_dirs_inside_ignored_folders(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    # An empty dir tree inside an ignored folder (.git) must never surface.
    (project / "ai_docs" / ".git" / "objects" / "pack").mkdir(parents=True)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    data = client.post("/api/scan", json={"path": str(project)}).json()
    assert all(not rel.split("/")[0].startswith(".git") for rel in data["empty_directories"])
    assert ".git" not in data["sources"]
