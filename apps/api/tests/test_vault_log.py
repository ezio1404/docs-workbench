"""F-24 Per-vault structured log ring buffer tests."""
from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault_log import configure, emit, read_log


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_vault(tmp_path: Path) -> tuple[Path, str]:
    project = tmp_path / "project"
    write(project / "ai_docs" / "docs" / "note.md", "# Note\n\nhello\n")
    client = TestClient(main.app)
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return project, resp.json()["vault_id"]


# ── unit: emit and read_log ───────────────────────────────────────────────────

def test_emit_creates_log_file(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    emit(vault_root, "ask")
    log_file = vault_root / ".airead" / "log" / "events.jsonl"
    assert log_file.exists()


def test_emit_writes_valid_json_entry(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    emit(vault_root, "ask", path="docs/note.md", detail={"agent": "default"})
    log_file = vault_root / ".airead" / "log" / "events.jsonl"
    entry = json.loads(log_file.read_text().strip())
    assert entry["event"] == "ask"
    assert entry["path"] == "docs/note.md"
    assert entry["detail"]["agent"] == "default"
    assert "ts" in entry
    assert "vault" in entry


def test_emit_multiple_entries_appends(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    for event in ("ask", "rename", "delete"):
        emit(vault_root, event)
    entries = read_log(vault_root)
    assert len(entries) == 3
    assert [e["event"] for e in entries] == ["ask", "rename", "delete"]


def test_read_log_returns_empty_when_no_log(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    assert read_log(vault_root) == []


def test_read_log_respects_limit(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    for i in range(10):
        emit(vault_root, "ask", detail={"i": i})
    entries = read_log(vault_root, limit=3)
    assert len(entries) == 3
    # most recent last (ring-buffer tail)
    assert entries[-1]["detail"]["i"] == 9


def test_ring_buffer_rotation(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    configure(max_entries=5)
    try:
        for i in range(10):
            emit(vault_root, "ask", detail={"i": i})
        entries = read_log(vault_root)
        assert len(entries) == 5
        # oldest retained entry should be i=5
        assert entries[0]["detail"]["i"] == 5
    finally:
        configure(max_entries=1000)  # reset


def test_emit_swallows_errors_silently(tmp_path: Path) -> None:
    # pass a non-Path object — should not raise
    emit(Path("/nonexistent/vault"), "ask")  # type: ignore[arg-type]


def test_entry_has_no_path_key_when_not_provided(tmp_path: Path) -> None:
    vault_root = tmp_path / "vault"
    vault_root.mkdir()
    emit(vault_root, "ask")
    entry = read_log(vault_root)[0]
    assert "path" not in entry


# ── API: GET /api/log ─────────────────────────────────────────────────────────

def test_log_endpoint_returns_empty_for_fresh_vault(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.get("/api/log", params={"vault_id": vault_id})
    assert resp.status_code == 200
    body = resp.json()
    assert body["entries"] == []
    assert body["total"] == 0


def test_log_endpoint_records_file_delete(tmp_path: Path) -> None:
    project, vault_id = make_vault(tmp_path)
    write(project / "ai_docs" / "docs" / "temp.md", "# Temp\n")
    client = TestClient(main.app)
    # re-scan to register temp.md
    client.post("/api/scan", json={"path": str(project)})
    client.post(
        "/api/files/delete",
        params={"vault_id": vault_id},
        json={"path": "docs/temp.md"},
    )
    resp = client.get("/api/log", params={"vault_id": vault_id})
    assert resp.status_code == 200
    events = [e["event"] for e in resp.json()["entries"]]
    assert "delete" in events


def test_log_endpoint_records_file_rename(tmp_path: Path) -> None:
    project, vault_id = make_vault(tmp_path)
    write(project / "ai_docs" / "docs" / "old.md", "# Old\n")
    client = TestClient(main.app)
    client.post("/api/scan", json={"path": str(project)})
    client.post(
        "/api/files/rename",
        params={"vault_id": vault_id},
        json={"path": "docs/old.md", "new_path": "docs/new.md"},
    )
    resp = client.get("/api/log", params={"vault_id": vault_id})
    assert resp.status_code == 200
    events = [e["event"] for e in resp.json()["entries"]]
    assert "rename" in events


def test_log_endpoint_limit_param(tmp_path: Path) -> None:
    project, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    # create and delete several files to generate log entries
    for i in range(5):
        fname = f"docs/tmp{i}.md"
        write(project / "ai_docs" / fname, f"# {i}\n")
        client.post("/api/scan", json={"path": str(project)})
        client.post(
            "/api/files/delete",
            params={"vault_id": vault_id},
            json={"path": fname},
        )
    resp = client.get("/api/log", params={"vault_id": vault_id, "limit": 2})
    assert resp.status_code == 200
    assert len(resp.json()["entries"]) <= 2


def test_log_endpoint_missing_vault_id_returns_422(tmp_path: Path) -> None:
    client = TestClient(main.app)
    resp = client.get("/api/log")
    assert resp.status_code == 422
