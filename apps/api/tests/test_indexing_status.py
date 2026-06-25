"""BE/DB Phase 1.2 — indexing status read model.

Covers the three states the plan's acceptance calls for — healthy, missing-index,
stale-index — at both the function and HTTP-route level, and proves the status
call does not rebuild the index (read-only).
"""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.search_index import (
    _db_path,
    get_search_index,
    index_status,
)
from apps.api.docs_workbench_api.vault import Vault


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nBody.\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n\nMore.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


# ── function-level state coverage ─────────────────────────────────────────────

def test_missing_index(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    root = Vault.from_input(project).root
    assert not _db_path(root).exists()

    status = index_status(root)
    assert status.durable is False
    assert status.indexed_count == 0
    assert status.document_count == 2
    assert status.stale is True  # files exist, nothing indexed
    assert status.last_built_at is None


def test_healthy_index(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    root = Vault.from_input(project).root
    get_search_index(root)  # build

    status = index_status(root)
    assert status.durable is True
    assert status.stale is False
    assert status.indexed_count == status.document_count == 2
    assert status.last_built_at is not None


def test_stale_index_after_new_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    root = Vault.from_input(project).root
    get_search_index(root)  # build over alpha + beta

    write(project / "ai_docs" / "reads" / "gamma.md", "# Gamma\n")
    status = index_status(root)  # must NOT rebuild
    assert status.durable is True
    assert status.stale is True
    assert status.document_count == 3
    assert status.indexed_count == 2


def test_index_status_does_not_rebuild(tmp_path: Path) -> None:
    """Reading status leaves a stale index stale (no side-effect rebuild)."""
    project = make_project(tmp_path)
    root = Vault.from_input(project).root
    get_search_index(root)
    write(project / "ai_docs" / "reads" / "gamma.md", "# Gamma\n")

    assert index_status(root).stale is True
    assert index_status(root).stale is True  # still stale after a status read
    assert index_status(root).indexed_count == 2


# ── HTTP route ────────────────────────────────────────────────────────────────

def test_indexing_route_healthy(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)  # scan builds the index

    resp = client.get("/api/indexing", params={"vault_id": vault_id})
    assert resp.status_code == 200
    data = resp.json()
    assert data["durable"] is True
    assert data["stale"] is False
    assert data["indexed_count"] == data["document_count"] == 2
    assert data["fingerprint"]
    assert data["schema_version"] >= 1


def test_indexing_route_fingerprint_matches_fingerprint_endpoint(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    indexing = client.get("/api/indexing", params={"vault_id": vault_id}).json()
    fingerprint = client.get("/api/fingerprint", params={"vault_id": vault_id}).json()
    assert indexing["fingerprint"] == fingerprint["fingerprint"]


def test_indexing_route_stale(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    write(project / "ai_docs" / "reads" / "gamma.md", "# Gamma\n")

    data = client.get("/api/indexing", params={"vault_id": vault_id}).json()
    assert data["stale"] is True
    assert data["document_count"] == 3
    assert data["indexed_count"] == 2


def test_indexing_route_invalid_vault() -> None:
    client = TestClient(main.app)
    assert client.get("/api/indexing", params={"vault_id": "bogus.sig"}).status_code == 400
