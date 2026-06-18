from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault import (
    Vault,
    frontmatter_list_field,
    scan_fingerprint,
    tag_index_cached,
)


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_tagged_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "reads" / "alpha.md",
        "---\ntags: python, api\nauthor: alice\n---\n# Alpha\n",
    )
    write(
        project / "ai_docs" / "reads" / "beta.md",
        "---\ntags: [python, testing]\nauthor: bob\n---\n# Beta\n",
    )
    write(
        project / "ai_docs" / "reads" / "gamma.md",
        "---\ntags:\n  - api\n  - testing\nauthor: alice\n---\n# Gamma\n",
    )
    write(
        project / "ai_docs" / "reads" / "plain.md",
        "# Plain\n\nNo frontmatter.\n",
    )
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


# ── frontmatter_list_field unit tests ─────────────────────────────────────────

def test_list_field_scalar_comma_separated() -> None:
    fm = "tags: python, api, testing\n"
    assert frontmatter_list_field(fm, "tags") == ["python", "api", "testing"]


def test_list_field_inline_array() -> None:
    fm = "tags: [python, api]\n"
    assert frontmatter_list_field(fm, "tags") == ["python", "api"]


def test_list_field_block_sequence() -> None:
    fm = "tags:\n  - python\n  - api\n"
    assert frontmatter_list_field(fm, "tags") == ["python", "api"]


def test_list_field_missing_key_returns_empty() -> None:
    fm = "author: alice\n"
    assert frontmatter_list_field(fm, "tags") == []


def test_list_field_empty_frontmatter_returns_empty() -> None:
    assert frontmatter_list_field("", "tags") == []


# ── fingerprint-keyed aggregation cache ───────────────────────────────────────

def test_tag_index_caches_on_fingerprint_and_invalidates_on_edit(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    vault = Vault.from_input(project)

    first = vault.tag_index()
    # Same fingerprint → cache hit returns the very same object, no rebuild.
    assert vault.tag_index() is first
    assert tag_index_cached(str(vault.root), scan_fingerprint(vault.root)) is first
    assert sorted(first["python"]) == ["reads/alpha.md", "reads/beta.md"]

    # Editing a file changes the fingerprint, which self-invalidates the cache.
    (project / "ai_docs" / "reads" / "plain.md").write_text(
        "---\ntags: python\n---\n# Plain\n", encoding="utf-8"
    )
    updated = vault.tag_index()
    assert updated is not first
    assert sorted(updated["python"]) == ["reads/alpha.md", "reads/beta.md", "reads/plain.md"]


# ── F-25 health and readiness ─────────────────────────────────────────────────

def test_health_returns_ok() -> None:
    client = TestClient(main.app)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_ready_returns_ready() -> None:
    client = TestClient(main.app)
    response = client.get("/api/ready")
    assert response.status_code == 200
    assert response.json()["status"] == "ready"


# ── H-33 GET /api/tags ────────────────────────────────────────────────────────

def test_tags_returns_all_tags_with_counts(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/tags", params={"vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert "tags" in data
    tag_map = {t["tag"]: t["count"] for t in data["tags"]}
    assert tag_map["python"] == 2
    assert tag_map["api"] == 2
    assert tag_map["testing"] == 2


def test_tags_sorted_by_count_descending(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/tags", params={"vault_id": vault_id})
    counts = [t["count"] for t in response.json()["tags"]]
    assert counts == sorted(counts, reverse=True)


def test_tags_document_without_tags_not_included(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/tags", params={"vault_id": vault_id})
    all_paths: list[str] = []
    for t in response.json()["tags"]:
        tag = t["tag"]
        doc_resp = client.get("/api/tags/" + tag + "/documents", params={"vault_id": vault_id})
        all_paths.extend(doc_resp.json()["paths"])
    assert "reads/plain.md" not in all_paths


# ── H-33 GET /api/tags/{tag}/documents ───────────────────────────────────────

def test_tag_documents_returns_correct_paths(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/tags/python/documents", params={"vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["tag"] == "python"
    assert sorted(data["paths"]) == ["reads/alpha.md", "reads/beta.md"]


def test_tag_documents_case_insensitive(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    lower = client.get("/api/tags/api/documents", params={"vault_id": vault_id}).json()
    upper = client.get("/api/tags/API/documents", params={"vault_id": vault_id}).json()
    assert sorted(lower["paths"]) == sorted(upper["paths"])


def test_tag_documents_unknown_tag_returns_empty(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/tags/nosuchtagever/documents", params={"vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["paths"] == []


# ── H-33 GET /api/frontmatter/{field}/values ─────────────────────────────────

def test_frontmatter_field_values_returns_scalar_aggregation(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/frontmatter/author/values", params={"vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["field"] == "author"
    value_map = {v["value"]: v["count"] for v in data["values"]}
    assert value_map["alice"] == 2
    assert value_map["bob"] == 1


def test_frontmatter_field_values_sorted_by_count(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/frontmatter/author/values", params={"vault_id": vault_id})
    counts = [v["count"] for v in response.json()["values"]]
    assert counts == sorted(counts, reverse=True)


def test_frontmatter_field_values_unknown_field_returns_empty(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/frontmatter/nosuchfield/values", params={"vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["values"] == []


# ── Phase 6 — faceted filtering over any key (ADR-009) ────────────────────────

def test_facets_lists_every_key_with_doc_counts(tmp_path: Path) -> None:
    project = make_tagged_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/facets", params={"vault_id": vault_id})
    assert response.status_code == 200
    counts = {f["key"]: f["count"] for f in response.json()["facets"]}
    # Every key in the merged bag is a facet, zero per-key code; counts are the
    # number of documents carrying the key (alpha/beta/gamma; plain has none).
    assert counts["tags"] == 3
    assert counts["author"] == 3


def test_field_values_generalizes_to_list_valued_keys_with_provenance(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "reads" / "alpha.md",
        "---\ntopics:\n  - python\n  - api\n---\n# Alpha\n",
    )
    write(
        project / "ai_docs" / "reads" / "beta.md",
        "---\ntopics: [python, testing]\n---\n# Beta\n",
    )
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/frontmatter/topics/values", params={"vault_id": vault_id})
    assert response.status_code == 200
    values = response.json()["values"]
    value_map = {v["value"]: v["count"] for v in values}
    # Each list item is one value: python=alpha+beta, api=alpha, testing=beta.
    assert value_map == {"python": 2, "api": 1, "testing": 1}
    assert all(v["sources"] == ["frontmatter"] for v in values)


def test_field_values_reports_sidecar_provenance(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "snap" / "doc.md",
        "---\nproject: zen\n---\n# Doc\n",
    )
    write(
        project / "ai_docs" / "snap" / "metadata.md",
        "---\nproject: workbench\n---\n# Folder metadata\n",
    )
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/frontmatter/project/values", params={"vault_id": vault_id})
    assert response.status_code == 200
    sources_by_value = {v["value"]: v["sources"] for v in response.json()["values"]}
    # The doc owns project=zen (frontmatter) and inherits project=workbench from
    # the folded sibling metadata.md (sidecar); the folded doc itself is skipped.
    assert sources_by_value["zen"] == ["frontmatter"]
    assert sources_by_value["workbench"] == ["sidecar"]

    facets = client.get("/api/facets", params={"vault_id": vault_id}).json()["facets"]
    project_facet = next(f for f in facets if f["key"] == "project")
    assert project_facet["count"] == 1  # only doc.md; metadata.md is folded


def test_field_values_dedupes_same_value_from_two_sources(tmp_path: Path) -> None:
    # The same value reaches one doc from both its own frontmatter and the
    # folder sidecar; it is still one document — count/paths must not double.
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "snap" / "doc.md",
        "---\nproject: zen\n---\n# Doc\n",
    )
    write(
        project / "ai_docs" / "snap" / "metadata.md",
        "---\nproject: zen\n---\n# Folder metadata\n",
    )
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    values = client.get("/api/frontmatter/project/values", params={"vault_id": vault_id}).json()["values"]
    zen = next(v for v in values if v["value"] == "zen")
    assert zen["count"] == 1
    assert zen["paths"] == ["snap/doc.md"]
    assert zen["sources"] == ["frontmatter", "sidecar"]  # both provenances kept
