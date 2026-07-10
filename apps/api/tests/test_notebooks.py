"""P-g Notebooks — named source bundles at <vault>/.airead/notebooks.json.

CRUD round-trip plus the consumption contract: a notebook's paths drive
scope=saved-set on both /api/search and /api/retrieve.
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
    write(project / "notes" / "alpha.md", "# Alpha\n\nThe quokka is a small marsupial.\n")
    write(project / "notes" / "beta.md", "# Beta\n\nQuokka sightings on the beta island.\n")
    write(project / "other" / "gamma.md", "# Gamma\n\nQuokka mentioned here too.\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


def test_notebook_crud_round_trip(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    assert client.get("/api/notebooks", params=params).json()["notebooks"] == []

    created = client.post(
        "/api/notebooks",
        params=params,
        json={"name": "Quokka research", "paths": ["notes/alpha.md", "notes/beta.md", "notes/alpha.md"]},
    )
    assert created.status_code == 200
    notebook = created.json()
    assert notebook["name"] == "Quokka research"
    assert notebook["paths"] == ["notes/alpha.md", "notes/beta.md"]  # deduped
    assert notebook["created_at"] == notebook["updated_at"]

    # persisted as a schema-tagged sidecar
    sidecar = json.loads((project / ".airead" / "notebooks.json").read_text(encoding="utf-8"))
    assert sidecar["schema"] == "airead.notebooks.v1"
    assert len(sidecar["notebooks"]) == 1

    updated = client.patch(
        f"/api/notebooks/{notebook['id']}",
        params=params,
        json={"name": "Quokkas", "paths": ["other/gamma.md"]},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Quokkas"
    assert updated.json()["paths"] == ["other/gamma.md"]

    deleted = client.delete(f"/api/notebooks/{notebook['id']}", params=params)
    assert deleted.status_code == 200
    assert deleted.json()["notebooks"] == []


def test_notebook_validation(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    # empty name -> 422 (pydantic) or 400 (strip)
    assert client.post("/api/notebooks", params=params, json={"name": " ", "paths": ["a.md"]}).status_code == 400
    # traversal path -> 400
    assert (
        client.post("/api/notebooks", params=params, json={"name": "x", "paths": ["../escape.md"]}).status_code == 400
    )
    # unknown id -> 400
    assert client.patch("/api/notebooks/nope", params=params, json={"name": "y"}).status_code == 400
    assert client.delete("/api/notebooks/nope", params=params).status_code == 400


def test_notebook_paths_drive_search_and_retrieve(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    params = {"vault_id": vault_id}

    notebook = client.post(
        "/api/notebooks",
        params=params,
        json={"name": "Quokkas", "paths": ["notes/alpha.md", "notes/beta.md"]},
    ).json()

    search = client.get(
        "/api/search",
        params={**params, "q": "quokka", "scope": "saved-set", "paths": notebook["paths"]},
    )
    assert search.status_code == 200
    search_paths = {item["path"] for item in search.json()["items"]}
    assert search_paths == {"notes/alpha.md", "notes/beta.md"}

    retrieve = client.post(
        "/api/retrieve",
        params=params,
        json={"query": "quokka", "scope": "saved-set", "paths": notebook["paths"]},
    )
    assert retrieve.status_code == 200
    cite_paths = {c["path"] for c in retrieve.json()["citations"]}
    assert cite_paths and cite_paths <= {"notes/alpha.md", "notes/beta.md"}
