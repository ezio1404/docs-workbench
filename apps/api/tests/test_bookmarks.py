from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault import Vault


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def write_bytes(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "review.md", "# Review\n\nSelected claim for bookmark.\n")
    write(project / "ai_docs" / "notes" / "plain.txt", "plain selected text\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


def test_empty_bookmark_read_returns_empty_result(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/bookmarks", params={"path": "reads/review.md", "vault_id": vault_id})

    assert response.status_code == 200
    data = response.json()
    assert data["bookmark_schema"] == "airead.bookmarks.v1"
    assert data["doc"] == "reads/review.md"
    assert len(data["doc_sha"]) == 64
    assert data["bookmarks"] == []


def test_bookmark_create_update_message_and_delete_persists_sidecar_json(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    create_response = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={
            "path": "reads/review.md",
            "message": "Keep this place.",
            "color": "green",
            "selected_text": "Selected claim",
            "start_offset": 10,
            "end_offset": 24,
            "prefix": "Review\n\n",
            "suffix": " for bookmark.",
            "heading_slug": "review",
            "heading_title": "Review",
        },
    )
    assert create_response.status_code == 200
    created = create_response.json()["bookmarks"][0]
    sidecar = project / "ai_docs" / ".airead" / "bookmarks" / "reads" / "review.md.bookmarks.json"
    persisted = json.loads(sidecar.read_text(encoding="utf-8"))

    assert created["message"] == "Keep this place."
    assert created["color"] == "green"
    assert persisted["doc"] == "reads/review.md"
    assert persisted["bookmarks"][0]["id"] == created["id"]

    patch_response = client.patch(
        f"/api/bookmarks/{created['id']}",
        params={"path": "reads/review.md", "vault_id": vault_id},
        json={"message": "Updated bookmark message.", "color": "blue"},
    )
    patched = patch_response.json()["bookmarks"][0]
    assert patch_response.status_code == 200
    assert patched["message"] == "Updated bookmark message."
    assert patched["color"] == "blue"

    delete_response = client.delete(
        f"/api/bookmarks/{created['id']}",
        params={"path": "reads/review.md", "vault_id": vault_id},
    )
    assert delete_response.status_code == 200
    assert delete_response.json()["bookmarks"] == []


def test_bookmark_sidecars_are_hidden_from_scan_search_and_compare(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "codex_reads" / "review.md", "# Review\n\nOther copy")
    write(
        project / "ai_docs" / ".airead" / "bookmarks" / "reads" / "review.md.bookmarks.json",
        json.dumps(
            {
                "bookmark_schema": "airead.bookmarks.v1",
                "doc": "reads/review.md",
                "doc_sha": "x",
                "bookmarks": [
                    {
                        "id": "bookmark-1",
                        "path": "reads/review.md",
                        "message": "hidden-bookmark-needle",
                        "color": "yellow",
                        "selected_text": "Selected",
                        "start_offset": 0,
                        "end_offset": 8,
                        "prefix": "",
                        "suffix": "",
                        "heading_slug": None,
                        "heading_title": None,
                        "created_at": "2026-05-14T00:00:00Z",
                        "updated_at": "2026-05-14T00:00:00Z",
                    }
                ],
            }
        ),
    )
    vault = Vault.from_input(project)

    scan = vault.scan()
    compare = vault.compare_siblings("reads/review.md")

    assert ".airead" not in scan.sources
    assert all(not document.path.startswith(".airead/") for document in scan.documents)
    assert vault.search("hidden-bookmark-needle") == []
    assert [pane.path for pane in compare.panes] == ["reads/review.md", "codex_reads/review.md"]


def test_view_only_files_are_rejected_for_bookmark_creation(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={
            "path": "reads/brief.pdf",
            "message": "No PDF bookmarks in v1.",
            "selected_text": "PDF",
            "start_offset": 0,
            "end_offset": 3,
        },
    )

    assert response.status_code == 400
    assert "Markdown and text" in response.json()["detail"]


def test_bookmark_paths_reject_traversal_and_sidecar_reads(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    traversal = client.get("/api/bookmarks", params={"path": "../outside.md", "vault_id": vault_id})
    sidecar = client.get(
        "/api/bookmarks",
        params={"path": ".airead/bookmarks/reads/review.md.bookmarks.json", "vault_id": vault_id},
    )

    assert traversal.status_code == 400
    assert sidecar.status_code == 400


def test_unsupported_bookmark_color_is_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={
            "path": "reads/review.md",
            "message": "Keep this place.",
            "color": "orange",
            "selected_text": "Selected claim",
            "start_offset": 10,
            "end_offset": 24,
        },
    )

    assert response.status_code == 400
    assert "Unsupported bookmark color" in response.json()["detail"]
