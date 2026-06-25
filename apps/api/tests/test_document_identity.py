"""BE/DB Phase 1.1 — document identity read model.

Covers stable id encode/decode, the two `/api/documents` routes, and the
stale/missing/forged/traversal edge cases the plan's acceptance calls for.
"""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault import VaultError
from apps.api.docs_workbench_api.vault_tokens import document_from_id, document_id_for


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nBody text.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


# ── encode / decode unit ──────────────────────────────────────────────────────

def test_document_id_round_trips(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    doc_id = document_id_for(vault_id, "reads/alpha.md")
    vault, decoded_vault_id, rel_path = document_from_id(doc_id)

    assert decoded_vault_id == vault_id
    assert rel_path == "reads/alpha.md"
    # decoded vault resolves the same root, so the file is reachable
    assert vault.document_path("reads/alpha.md").is_file()


def test_document_id_is_stable(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    assert document_id_for(vault_id, "reads/alpha.md") == document_id_for(
        vault_id, "reads/alpha.md"
    )


@pytest.mark.parametrize("bad", ["", "   ", "@@@", "not base64!!"])
def test_malformed_document_id_rejected(bad: str) -> None:
    with pytest.raises(VaultError):
        document_from_id(bad)


def test_non_object_payload_rejected() -> None:
    # valid base64url of JSON that isn't a {v, p} object
    import base64
    import json

    payload = base64.urlsafe_b64encode(json.dumps([1, 2]).encode()).decode().rstrip("=")
    with pytest.raises(VaultError):
        document_from_id(payload)


def test_tampered_vault_id_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    # flip the last char of the HMAC signature
    flipped = vault_id[:-1] + ("A" if vault_id[-1] != "A" else "B")
    with pytest.raises(VaultError):
        document_from_id(document_id_for(flipped, "reads/alpha.md"))


# ── HTTP routes ───────────────────────────────────────────────────────────────

def test_document_by_path_returns_detail_and_id(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.get(
        "/api/documents", params={"vault_id": vault_id, "path": "reads/alpha.md"}
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["path"] == "reads/alpha.md"
    assert data["summary"]["display_title"] == "Alpha"
    assert data["vault_id"] == vault_id
    assert data["version_token"]
    assert data["size"] > 0
    assert data["id"] == document_id_for(vault_id, "reads/alpha.md")


def test_document_by_id_matches_path_route(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    by_path = client.get(
        "/api/documents", params={"vault_id": vault_id, "path": "reads/alpha.md"}
    ).json()
    by_id = client.get(f"/api/documents/{by_path['id']}")
    assert by_id.status_code == 200
    detail = by_id.json()
    assert detail["id"] == by_path["id"]
    assert detail["summary"]["path"] == "reads/alpha.md"
    assert detail["version_token"] == by_path["version_token"]


def test_document_by_id_missing_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    ghost_id = document_id_for(vault_id, "reads/ghost.md")
    resp = client.get(f"/api/documents/{ghost_id}")
    assert resp.status_code == 400


def test_document_by_id_stale_after_delete(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    doc_id = document_id_for(vault_id, "reads/alpha.md")
    assert client.get(f"/api/documents/{doc_id}").status_code == 200

    (project / "ai_docs" / "reads" / "alpha.md").unlink()
    assert client.get(f"/api/documents/{doc_id}").status_code == 400


def test_document_by_id_path_traversal_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(tmp_path / "secret.md", "# secret\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    evil_id = document_id_for(vault_id, "../../secret.md")
    assert client.get(f"/api/documents/{evil_id}").status_code == 400


def test_document_by_id_malformed_returns_400() -> None:
    client = TestClient(main.app)
    assert client.get("/api/documents/@@@bad").status_code == 400
