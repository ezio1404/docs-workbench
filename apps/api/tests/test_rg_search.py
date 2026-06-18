from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main, rg_search

rg_missing = shutil.which("rg") is None
needs_rg = pytest.mark.skipif(rg_missing, reason="ripgrep (rg) not installed")


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nTODO: write the alpha summary.\nplain body line.\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n\nNo marker here.\nTODO appears in beta too.\n")
    write(project / "ai_docs" / "notes.txt", "loose TODO in a text file\n")
    # An ignored directory + an .airead sidecar must never surface.
    write(project / "ai_docs" / "node_modules" / "pkg.md", "TODO inside node_modules\n")
    write(project / "ai_docs" / ".airead" / "cache.md", "TODO inside airead\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


@needs_rg
def test_regex_returns_line_accurate_matches(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.get("/api/search", params={"vault_id": vault_id, "q": r"^TODO", "mode": "regex"})
    assert resp.status_code == 200
    items = resp.json()["items"]
    # Only the beta line that starts with TODO; alpha's "TODO:" is mid-sentence-anchored to start too.
    paths_lines = {(m["path"], m["line"]) for m in items}
    assert ("reads/beta.md", 4) in paths_lines
    assert ("reads/alpha.md", 3) in paths_lines
    # Ignored dirs and .airead never surface.
    assert all("node_modules" not in m["path"] for m in items)
    assert all(".airead" not in m["path"] for m in items)


@needs_rg
def test_exact_mode_is_literal(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    # A regex metacharacter query treated literally finds nothing here.
    resp = client.get("/api/search", params={"vault_id": vault_id, "q": "TODO.*alpha", "mode": "exact"})
    assert resp.status_code == 200
    assert resp.json()["items"] == []

    # The same query as regex matches alpha's line.
    resp = client.get("/api/search", params={"vault_id": vault_id, "q": "TODO.*alpha", "mode": "regex"})
    assert resp.status_code == 200
    assert any(m["path"] == "reads/alpha.md" for m in resp.json()["items"])


@needs_rg
def test_highlights_map_to_char_offsets(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.get("/api/search", params={"vault_id": vault_id, "q": "TODO", "mode": "exact"})
    assert resp.status_code == 200
    for m in resp.json()["items"]:
        for h in m["highlights"]:
            assert m["snippet"][h["start"] : h["end"]] == "TODO" or m["text"][h["start"] : h["end"]] == "TODO"


@needs_rg
def test_extension_filter_restricts_to_txt(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.get(
        "/api/search",
        params={"vault_id": vault_id, "q": "TODO", "mode": "exact", "extension": ".txt"},
    )
    assert resp.status_code == 200
    paths = {m["path"] for m in resp.json()["items"]}
    assert paths == {"notes.txt"}


@needs_rg
def test_result_cap_is_respected(tmp_path: Path) -> None:
    project = tmp_path / "project"
    body = "\n".join(f"TODO line {i}" for i in range(50))
    write(project / "ai_docs" / "big.md", body + "\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    page = rg_search.rg_search(
        Path((project / "ai_docs").resolve()), "TODO", limit=200, offset=0, mode="exact", result_cap=10
    )
    assert page.total == 10
    assert len(page.items) == 10


def test_missing_rg_returns_501(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    monkeypatch.setattr(rg_search.shutil, "which", lambda _name: None)
    resp = client.get("/api/search", params={"vault_id": vault_id, "q": "TODO", "mode": "regex"})
    assert resp.status_code == 501
    assert "ripgrep" in resp.json()["detail"].lower()


def test_health_reports_regex_search_capability() -> None:
    client = TestClient(main.app)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["regex_search"] in ("available", "unavailable")
