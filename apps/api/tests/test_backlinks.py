from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.file_parsers import extract_wikilink_targets


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_linked_project(tmp_path: Path) -> Path:
    """
    reads/alpha.md  links to beta and gamma
    reads/beta.md   links to alpha
    reads/gamma.md  no outgoing links
    reads/orphan.md no links at all
    """
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "reads" / "alpha.md",
        "# Alpha\n\nSee [[beta]] and [[gamma]].\n",
    )
    write(
        project / "ai_docs" / "reads" / "beta.md",
        "# Beta\n\nBack to [[alpha]].\n",
    )
    write(
        project / "ai_docs" / "reads" / "gamma.md",
        "# Gamma\n\nNo outgoing links.\n",
    )
    write(
        project / "ai_docs" / "reads" / "orphan.md",
        "# Orphan\n\nNo links.\n",
    )
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


# ── extract_wikilink_targets unit tests ───────────────────────────────────────

def test_extract_simple_link() -> None:
    assert extract_wikilink_targets("See [[Alpha]].\n") == ["Alpha"]


def test_extract_link_with_alias() -> None:
    assert extract_wikilink_targets("See [[Alpha|display text]].\n") == ["Alpha"]


def test_extract_link_with_heading_anchor() -> None:
    assert extract_wikilink_targets("See [[Alpha#Section]].\n") == ["Alpha"]


def test_extract_embedded_image_skipped() -> None:
    assert extract_wikilink_targets("![[image.png]]\n") == []


def test_extract_multiple_links_deduplicated() -> None:
    content = "[[Alpha]] and [[Beta]] and [[Alpha]] again.\n"
    targets = extract_wikilink_targets(content)
    assert targets == ["Alpha", "Beta"]


def test_extract_links_in_fenced_block_skipped() -> None:
    content = "```\n[[ShouldBeSkipped]]\n```\n[[RealLink]]\n"
    assert extract_wikilink_targets(content) == ["RealLink"]


def test_extract_empty_content() -> None:
    assert extract_wikilink_targets("") == []


# ── resolve_wikilink unit tests via /api/links/resolve ────────────────────────

def test_resolve_simple_link(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links/resolve", params={"link": "alpha", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["link"] == "alpha"
    assert data["resolved"] == "reads/alpha.md"


def test_resolve_case_insensitive(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links/resolve", params={"link": "ALPHA", "vault_id": vault_id})
    assert response.json()["resolved"] == "reads/alpha.md"


def test_resolve_unknown_link_returns_null(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links/resolve", params={"link": "nosuchfile", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["resolved"] is None


def test_resolve_with_extension(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links/resolve", params={"link": "alpha.md", "vault_id": vault_id})
    assert response.json()["resolved"] == "reads/alpha.md"


def test_resolve_prefers_same_folder(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "sub" / "note.md", "# Note A\n")
    write(project / "ai_docs" / "reads" / "note.md", "# Note B\n")
    write(project / "ai_docs" / "reads" / "linker.md", "[[note]]\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get(
        "/api/links/resolve",
        params={"link": "note", "vault_id": vault_id, "from_path": "reads/linker.md"},
    )
    assert response.json()["resolved"] == "reads/note.md"


# ── GET /api/backlinks ────────────────────────────────────────────────────────

def test_backlinks_returns_incoming_links(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/alpha.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/alpha.md"
    assert data["backlinks"] == ["reads/beta.md"]


def test_backlinks_multiple_sources(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/beta.md", "vault_id": vault_id})
    assert response.json()["backlinks"] == ["reads/alpha.md"]


def test_backlinks_gamma_linked_from_alpha(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/gamma.md", "vault_id": vault_id})
    assert response.json()["backlinks"] == ["reads/alpha.md"]


def test_backlinks_orphan_returns_empty(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/orphan.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["backlinks"] == []


# ── Phase 3: links to a folded metadata doc resolve to the folder-entity ──────

def test_backlink_to_metadata_doc_resolves_to_folder_entity(tmp_path: Path) -> None:
    project = tmp_path / "project"
    folder = "snapshots/2026-06-08-pg-cron"
    write(project / "ai_docs" / folder / "metadata.md", "---\nkind: metadata\n---\n# Meta\n")
    write(project / "ai_docs" / folder / "article.md", "# Article\n\nBody.\n")
    write(project / "ai_docs" / "reads" / "note.md", "# Note\n\nSee [[metadata]].\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    # The link resolves to the folder-entity, not to the folded metadata doc.
    response = client.get("/api/backlinks", params={"path": folder, "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["backlinks"] == ["reads/note.md"]

    folded = client.get(
        "/api/backlinks", params={"path": f"{folder}/metadata.md", "vault_id": vault_id}
    )
    assert folded.json()["backlinks"] == []


def test_backlinks_unknown_path_returns_empty(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/doesnotexist.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["backlinks"] == []


def test_backlinks_sorted(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "target.md", "# Target\n")
    write(project / "ai_docs" / "reads" / "z_linker.md", "[[target]]\n")
    write(project / "ai_docs" / "reads" / "a_linker.md", "[[target]]\n")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/backlinks", params={"path": "reads/target.md", "vault_id": vault_id})
    bl = response.json()["backlinks"]
    assert bl == sorted(bl)


# ── cache behavior: the index is built once per fingerprint ───────────────────

def test_backlink_index_cached_reuses_build_until_files_change(tmp_path: Path) -> None:
    """Repeat backlinks requests reuse one whole-vault build; a file edit rebuilds it."""
    from apps.api.docs_workbench_api.vault import (
        Vault,
        backlink_index_cached,
        scan_fingerprint,
    )

    project = make_linked_project(tmp_path)
    vault = Vault.from_input(str(project))
    backlink_index_cached.cache_clear()

    fp1 = scan_fingerprint(vault.root)
    first = backlink_index_cached(str(vault.root), fp1)
    assert first["reads/alpha.md"] == ["reads/beta.md"]
    assert backlink_index_cached.cache_info().misses == 1

    # Same fingerprint → served from cache (same object), no rebuild.
    second = backlink_index_cached(str(vault.root), scan_fingerprint(vault.root))
    assert second is first
    info = backlink_index_cached.cache_info()
    assert info.hits == 1 and info.misses == 1

    # Edit a file → fingerprint changes → rebuild reflects the new link graph.
    write(project / "ai_docs" / "reads" / "gamma.md", "# Gamma\n\nNow links [[alpha]].\n")
    fp2 = scan_fingerprint(vault.root)
    assert fp2 != fp1
    third = backlink_index_cached(str(vault.root), fp2)
    assert backlink_index_cached.cache_info().misses == 2
    assert third["reads/alpha.md"] == ["reads/beta.md", "reads/gamma.md"]


# ── GET /api/links (outgoing links with resolution) ───────────────────────────

def test_links_resolved_and_unresolved(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "mixed.md",
        "[[alpha]] and [[missing-note]].\n",
    )
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links", params={"path": "reads/mixed.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/mixed.md"
    assert data["links"] == [
        {"link": "alpha", "resolved": "reads/alpha.md"},
        {"link": "missing-note", "resolved": None},
    ]


def test_links_document_without_links(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links", params={"path": "reads/orphan.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["links"] == []


def test_links_missing_document_is_client_error(tmp_path: Path) -> None:
    project = make_linked_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/links", params={"path": "reads/nope.md", "vault_id": vault_id})
    assert response.status_code in (400, 404)
