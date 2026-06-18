from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault import Vault, compute_version_token


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "doc.md", "# Doc\n\nSome text.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


# ── compute_version_token ─────────────────────────────────────────────────────

def test_version_token_is_16_hex_chars(tmp_path: Path) -> None:
    path = tmp_path / "file.md"
    path.write_text("hello", encoding="utf-8")
    token = compute_version_token(path)
    assert len(token) == 16
    assert all(c in "0123456789abcdef" for c in token)


def test_version_token_changes_when_file_content_changes(tmp_path: Path) -> None:
    path = tmp_path / "file.md"
    path.write_text("version one", encoding="utf-8")
    token1 = compute_version_token(path)
    path.write_text("version two — different length", encoding="utf-8")
    token2 = compute_version_token(path)
    assert token1 != token2


# ── read endpoint ─────────────────────────────────────────────────────────────

def test_read_response_includes_version_token(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/read", params={"path": "reads/doc.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert "version_token" in data
    assert len(data["version_token"]) == 16


def test_read_revalidation_returns_304(tmp_path: Path) -> None:
    # The cold read builds its ETag from the read's own stat; revalidation must
    # regenerate the byte-identical ETag or If-None-Match never 304s (the warm
    # path Phase 0 measured). Guards the single-stat collapse + parallel builder.
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    cold = client.get("/api/read", params={"path": "reads/doc.md", "vault_id": vault_id})
    assert cold.status_code == 200
    etag = cold.headers["etag"]
    assert etag

    revalidate = client.get(
        "/api/read",
        params={"path": "reads/doc.md", "vault_id": vault_id},
        headers={"If-None-Match": etag},
    )
    assert revalidate.status_code == 304
    assert revalidate.headers["etag"] == etag


# ── annotation version_token in list result ───────────────────────────────────

def test_annotation_list_includes_version_token(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/annotations", params={"path": "reads/doc.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert "version_token" in data
    assert len(data["version_token"]) == 16


def test_annotation_create_stamps_document_version_on_record(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    read_resp = client.get("/api/annotations", params={"path": "reads/doc.md", "vault_id": vault_id})
    current_token = read_resp.json()["version_token"]

    create_resp = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={
            "path": "reads/doc.md",
            "comment": "Test comment.",
            "selected_text": "Some",
            "start_offset": 0,
            "end_offset": 4,
            "document_version": current_token,
        },
    )
    assert create_resp.status_code == 200
    annotation = create_resp.json()["annotations"][0]
    assert annotation["document_version"] == current_token


# ── annotation conflict detection ─────────────────────────────────────────────

def test_annotation_create_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={
            "path": "reads/doc.md",
            "comment": "Stale.",
            "selected_text": "Some",
            "start_offset": 0,
            "end_offset": 4,
            "document_version": "000000000000dead",
        },
    )
    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["conflict_kind"] == "annotation_version_mismatch"
    assert len(detail["current_version_token"]) == 16


def test_annotation_create_without_token_is_allowed(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={
            "path": "reads/doc.md",
            "comment": "No token.",
            "selected_text": "Some",
            "start_offset": 0,
            "end_offset": 4,
        },
    )
    assert response.status_code == 200


def test_annotation_patch_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    create_resp = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={"path": "reads/doc.md", "comment": "Original.", "selected_text": "Some", "start_offset": 0, "end_offset": 4},
    )
    annotation_id = create_resp.json()["annotations"][0]["id"]

    response = client.patch(
        f"/api/annotations/{annotation_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id},
        json={"comment": "Updated.", "document_version": "000000000000dead"},
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "annotation_version_mismatch"


def test_annotation_delete_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    create_resp = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={"path": "reads/doc.md", "comment": "Original.", "selected_text": "Some", "start_offset": 0, "end_offset": 4},
    )
    annotation_id = create_resp.json()["annotations"][0]["id"]

    response = client.delete(
        f"/api/annotations/{annotation_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id, "document_version": "000000000000dead"},
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "annotation_version_mismatch"


# ── bookmark version_token in list result ─────────────────────────────────────

def test_bookmark_list_includes_version_token(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/bookmarks", params={"path": "reads/doc.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert "version_token" in data
    assert len(data["version_token"]) == 16


def test_bookmark_create_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={
            "path": "reads/doc.md",
            "message": "Keep.",
            "selected_text": "Some",
            "start_offset": 0,
            "end_offset": 4,
            "document_version": "000000000000dead",
        },
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "bookmark_version_mismatch"


def test_bookmark_patch_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    create_resp = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={"path": "reads/doc.md", "message": "Keep.", "selected_text": "Some", "start_offset": 0, "end_offset": 4},
    )
    bookmark_id = create_resp.json()["bookmarks"][0]["id"]

    response = client.patch(
        f"/api/bookmarks/{bookmark_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id},
        json={"message": "Updated.", "document_version": "000000000000dead"},
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "bookmark_version_mismatch"


def test_bookmark_delete_with_stale_token_returns_409(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    create_resp = client.post(
        "/api/bookmarks",
        params={"vault_id": vault_id},
        json={"path": "reads/doc.md", "message": "Keep.", "selected_text": "Some", "start_offset": 0, "end_offset": 4},
    )
    bookmark_id = create_resp.json()["bookmarks"][0]["id"]

    response = client.delete(
        f"/api/bookmarks/{bookmark_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id, "document_version": "000000000000dead"},
    )
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "bookmark_version_mismatch"


# ── correct token passes all operations ───────────────────────────────────────

def test_annotation_full_lifecycle_with_correct_tokens(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    token = client.get("/api/annotations", params={"path": "reads/doc.md", "vault_id": vault_id}).json()["version_token"]

    create_resp = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={"path": "reads/doc.md", "comment": "Hello.", "selected_text": "Some", "start_offset": 0, "end_offset": 4, "document_version": token},
    )
    assert create_resp.status_code == 200
    annotation_id = create_resp.json()["annotations"][0]["id"]

    patch_resp = client.patch(
        f"/api/annotations/{annotation_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id},
        json={"comment": "Updated.", "document_version": token},
    )
    assert patch_resp.status_code == 200

    delete_resp = client.delete(
        f"/api/annotations/{annotation_id}",
        params={"path": "reads/doc.md", "vault_id": vault_id, "document_version": token},
    )
    assert delete_resp.status_code == 200
    assert delete_resp.json()["annotations"] == []
