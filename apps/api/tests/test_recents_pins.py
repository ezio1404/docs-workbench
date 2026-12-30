from __future__ import annotations

import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.recents import (
    RECENTS_MAX,
    add_pin,
    read_pins,
    read_recents,
    record_recent,
    remove_pin,
)
from apps.api.docs_workbench_api.vault import Vault


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n")
    write(project / "ai_docs" / "reads" / "gamma.md", "# Gamma\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


# ── record_recent / read_recents unit tests ───────────────────────────────────

def test_record_and_read_recent(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    record_recent(vault, "reads/alpha.md")
    entries = read_recents(vault)
    assert entries[0]["path"] == "reads/alpha.md"
    assert entries[0]["ts"] == pytest.approx(time.time(), abs=2)


def test_recent_moved_to_front_on_revisit(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    record_recent(vault, "reads/alpha.md")
    record_recent(vault, "reads/beta.md")
    record_recent(vault, "reads/alpha.md")
    entries = read_recents(vault)
    assert entries[0]["path"] == "reads/alpha.md"
    assert len([e for e in entries if e["path"] == "reads/alpha.md"]) == 1


def test_recent_limit_respected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    record_recent(vault, "reads/alpha.md")
    record_recent(vault, "reads/beta.md")
    entries = read_recents(vault, limit=1)
    assert len(entries) == 1
    assert entries[0]["path"] == "reads/beta.md"


def test_recents_empty_when_no_reads(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    assert read_recents(vault) == []


def test_recents_capped_at_max(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    for i in range(RECENTS_MAX + 5):
        record_recent(vault, f"reads/doc_{i}.md")
    entries = read_recents(vault, limit=RECENTS_MAX + 5)
    assert len(entries) == RECENTS_MAX


# ── add_pin / remove_pin / read_pins unit tests ───────────────────────────────

def test_add_and_read_pin(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    add_pin(vault, "reads/alpha.md")
    assert "reads/alpha.md" in read_pins(vault)


def test_add_pin_idempotent(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    add_pin(vault, "reads/alpha.md")
    add_pin(vault, "reads/alpha.md")
    assert read_pins(vault).count("reads/alpha.md") == 1


def test_remove_pin(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    add_pin(vault, "reads/alpha.md")
    remove_pin(vault, "reads/alpha.md")
    assert "reads/alpha.md" not in read_pins(vault)


def test_remove_nonexistent_pin_is_safe(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    pins = remove_pin(vault, "reads/doesnotexist.md")
    assert pins == []


def test_pins_empty_initially(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    assert read_pins(vault) == []


def record_open(client: TestClient, vault_id: str, path: str):
    return client.post("/api/recents", params={"vault_id": vault_id}, json={"path": path})


# ── POST /api/recents ─────────────────────────────────────────────────────────

def test_post_recent_records_open(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    first = record_open(client, vault_id, "reads/alpha.md")
    record_open(client, vault_id, "reads/beta.md")

    assert first.status_code == 200
    assert first.json()["path"] == "reads/alpha.md"
    response = client.get("/api/recents", params={"vault_id": vault_id})
    paths = [e["path"] for e in response.json()["entries"]]
    assert paths == ["reads/beta.md", "reads/alpha.md"]


def test_post_recent_rejects_missing_document(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = record_open(client, vault_id, "reads/nobody.md")

    assert response.status_code == 400
    assert client.get("/api/recents", params={"vault_id": vault_id}).json()["entries"] == []


def test_post_recent_rejects_path_outside_vault(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(tmp_path / "outside.md", "# Outside\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = record_open(client, vault_id, "../../outside.md")

    assert response.status_code == 400
    assert client.get("/api/recents", params={"vault_id": vault_id}).json()["entries"] == []


# ── GET /api/read has no recents side effect ─────────────────────────────────

def test_read_endpoint_does_not_record_recent(tmp_path: Path) -> None:
    # A read is also what a prefetch does, so it must not count as an open.
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/read", params={"path": "reads/alpha.md", "vault_id": vault_id})

    assert response.status_code == 200
    assert client.get("/api/recents", params={"vault_id": vault_id}).json()["entries"] == []


# ── GET /api/recents ──────────────────────────────────────────────────────────

def test_recents_endpoint_returns_entries(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    record_open(client, vault_id, "reads/alpha.md")

    response = client.get("/api/recents", params={"vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert "entries" in data
    assert data["entries"][0]["path"] == "reads/alpha.md"
    assert "ts" in data["entries"][0]


def test_recents_empty_before_any_open(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/recents", params={"vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["entries"] == []


def test_recents_limit_param(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    for doc in ["alpha", "beta", "gamma"]:
        record_open(client, vault_id, f"reads/{doc}.md")

    response = client.get("/api/recents", params={"vault_id": vault_id, "limit": 2})
    assert len(response.json()["entries"]) == 2


# ── GET /api/pins ─────────────────────────────────────────────────────────────

def test_pins_endpoint_empty_initially(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/pins", params={"vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["pins"] == []


# ── POST /api/pins ────────────────────────────────────────────────────────────

def test_post_pin_adds_entry(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})
    assert response.status_code == 200
    assert "reads/alpha.md" in response.json()["pins"]


def test_post_pin_idempotent(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})
    client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})

    response = client.get("/api/pins", params={"vault_id": vault_id})
    assert response.json()["pins"].count("reads/alpha.md") == 1


# ── DELETE /api/pins ──────────────────────────────────────────────────────────

def test_delete_pin_removes_entry(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/pins", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})
    response = client.delete("/api/pins", params={"path": "reads/alpha.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert "reads/alpha.md" not in response.json()["pins"]


def test_delete_nonexistent_pin_returns_200(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.delete("/api/pins", params={"path": "reads/nobody.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["pins"] == []
