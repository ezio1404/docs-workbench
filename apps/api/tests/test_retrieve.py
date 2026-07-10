"""B-6 retrieval lane — `POST /api/retrieve` → `Citation[]` over existing FTS.

Covers the stable Citation contract (markdown slice): ranked passages, one per
heading-section, scope filtering, and the nullable forward-compat fields that
stay None until A-1 (page), A-2 (confidence), and versions land.
"""
from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(
        project / "notes" / "alpha.md",
        "# Alpha\n\nThe quokka is a small marsupial.\n\n## Habitat\n\nQuokkas live on islands.\n",
    )
    write(
        project / "notes" / "beta.md",
        "# Beta\n\nUnrelated content about turbines.\n",
    )
    return project


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


def test_retrieve_returns_ranked_citations(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.post(
        "/api/retrieve",
        params={"vault_id": vault_id},
        json={"query": "quokka", "top_k": 5},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["query"] == "quokka"
    cites = body["citations"]
    assert cites, "expected at least one citation for a matching term"

    # ranked 1..N, every hit is from the doc that mentions quokka
    assert [c["rank"] for c in cites] == list(range(1, len(cites) + 1))
    assert all(c["path"] == "notes/alpha.md" for c in cites)

    # stable contract shape, with the forward-compat fields nullable for now
    first = cites[0]
    for field in ("path", "line", "snippet", "source", "engine", "score", "rank"):
        assert field in first
    assert first["engine"] == "fts"
    assert first["page"] is None
    assert first["confidence"] is None
    assert first["version"] is None


def test_retrieve_dedupes_to_one_passage_per_section(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    # "quokkas" appears under two distinct headings (Alpha body + Habitat).
    resp = client.post(
        "/api/retrieve",
        params={"vault_id": vault_id},
        json={"query": "quokka", "top_k": 10},
    )
    cites = resp.json()["citations"]
    sections = {(c["path"], c["heading_line"]) for c in cites}
    assert len(sections) == len(cites), "each citation should be a distinct section"


def test_retrieve_scope_folder_filters(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "other" / "gamma.md", "# Gamma\n\nQuokka sightings elsewhere.\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.post(
        "/api/retrieve",
        params={"vault_id": vault_id},
        json={"query": "quokka", "scope": "folder", "scope_folder": "notes"},
    )
    cites = resp.json()["citations"]
    assert cites
    assert all(c["path"].startswith("notes/") for c in cites)


def add_note(client: TestClient, vault_id: str, path: str, comment: str, *, heading: str | None = None) -> None:
    resp = client.post(
        "/api/annotations",
        params={"vault_id": vault_id},
        json={
            "path": path,
            "comment": comment,
            "selected_text": "Alpha",
            "start_offset": 2,
            "end_offset": 7,
            "heading_title": heading,
            "heading_slug": heading.lower() if heading else None,
        },
    )
    assert resp.status_code == 200


def test_retrieve_includes_matching_notes(tmp_path: Path) -> None:
    """P-f: the user's annotation is retrievable as an engine="note" citation."""
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    # "zqxj" appears in no doc content, so any hit can only be the note itself.
    add_note(client, vault_id, "notes/alpha.md", "Reminder: check the zqxj migration.", heading="Alpha")

    resp = client.post("/api/retrieve", params={"vault_id": vault_id}, json={"query": "zqxj", "top_k": 5})
    assert resp.status_code == 200
    notes = [c for c in resp.json()["citations"] if c["engine"] == "note"]
    assert len(notes) == 1
    assert notes[0]["path"] == "notes/alpha.md"
    assert "zqxj" in notes[0]["snippet"]
    assert notes[0]["heading_slug"] == "alpha"

    # A term in neither content nor notes still returns nothing.
    empty = client.post("/api/retrieve", params={"vault_id": vault_id}, json={"query": "zzzznope"})
    assert empty.json()["citations"] == []


def test_retrieve_merges_notes_above_body_hits(tmp_path: Path) -> None:
    """A note matching the query outranks body-level FTS hits (surfaces marginalia)."""
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    add_note(client, vault_id, "notes/beta.md", "Quokka field observations to follow up.", heading="Beta")

    resp = client.post("/api/retrieve", params={"vault_id": vault_id}, json={"query": "quokka", "top_k": 10})
    cites = resp.json()["citations"]
    engines = {c["engine"] for c in cites}
    assert "note" in engines and "fts" in engines
    # "quokka" only appears in alpha.md body (score band ~100s); the note (250)
    # ranks first, and ranks stay a clean 1..N over the merged set.
    assert cites[0]["engine"] == "note"
    assert cites[0]["path"] == "notes/beta.md"
    assert [c["rank"] for c in cites] == list(range(1, len(cites) + 1))


def test_retrieve_notes_respect_folder_scope(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "other" / "gamma.md", "# Gamma\n\nPlain content.\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    add_note(client, vault_id, "notes/alpha.md", "note-term-xyz here", heading="Alpha")

    # Scoped to a different folder → the notes/ annotation must not leak in.
    resp = client.post(
        "/api/retrieve",
        params={"vault_id": vault_id},
        json={"query": "note-term-xyz", "scope": "folder", "scope_folder": "other"},
    )
    assert resp.json()["citations"] == []


def test_retrieve_empty_query_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    resp = client.post(
        "/api/retrieve",
        params={"vault_id": vault_id},
        json={"query": "  "},
    )
    # min_length=1 lets a single space through validation; the index then
    # rejects a blank needle as a VaultError → 400.
    assert resp.status_code == 400
