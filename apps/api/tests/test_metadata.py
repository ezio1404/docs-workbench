from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.metadata import (
    build_frontmatter_metadata,
    build_path_metadata,
)
from apps.api.docs_workbench_api.vault import Vault, is_metadata_doc


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def fields_by_key(fields: list) -> dict:
    return {f.key: f for f in fields}


# ── build_frontmatter_metadata unit tests ─────────────────────────────────────

def test_empty_frontmatter_yields_no_fields() -> None:
    assert build_frontmatter_metadata("") == []
    assert build_frontmatter_metadata("   \n") == []


def test_unknown_keys_preserved() -> None:
    """A key with no special handler is still emitted (open schema)."""
    fm = "client: acme\nreading_difficulty: hard\n"
    by_key = fields_by_key(build_frontmatter_metadata(fm))
    assert by_key["client"].values == ["acme"]
    assert by_key["reading_difficulty"].values == ["hard"]
    assert by_key["client"].source == "frontmatter"


def test_type_inference_by_value_shape() -> None:
    fm = (
        "title: Hello World\n"
        "created: 2026-06-08\n"
        "source_url: https://example.com/x\n"
        "priority: 3\n"
        "ratio: 1.5\n"
        "published: true\n"
    )
    by_key = fields_by_key(build_frontmatter_metadata(fm))
    assert by_key["title"].type == "text"
    assert by_key["created"].type == "date"
    assert by_key["source_url"].type == "url"
    assert by_key["priority"].type == "number"
    assert by_key["ratio"].type == "number"
    assert by_key["published"].type == "bool"


def test_list_forms_become_list_type() -> None:
    inline = fields_by_key(build_frontmatter_metadata("tags: [postgres, cron]\n"))
    assert inline["tags"].type == "list"
    assert inline["tags"].values == ["postgres", "cron"]

    block = fields_by_key(
        build_frontmatter_metadata("tags:\n  - postgres\n  - cron\n")
    )
    assert block["tags"].type == "list"
    assert block["tags"].values == ["postgres", "cron"]


def test_nested_keys_flattened_with_dotted_path() -> None:
    fm = "author:\n  name: EJ\n  handle: zuming\n"
    by_key = fields_by_key(build_frontmatter_metadata(fm))
    assert by_key["author.name"].values == ["EJ"]
    assert by_key["author.handle"].values == ["zuming"]


def test_empty_value_keeps_key_with_no_values() -> None:
    by_key = fields_by_key(build_frontmatter_metadata("draft_note:\n"))
    assert by_key["draft_note"].values == []
    assert by_key["draft_note"].type == "text"


def test_raw_round_trips_value() -> None:
    by_key = fields_by_key(build_frontmatter_metadata("status: 'in review'\n"))
    assert by_key["status"].raw == "in review"
    assert by_key["status"].values == ["in review"]


def test_malformed_yaml_falls_back_to_regex_scalars() -> None:
    """Invalid YAML still yields the scalar keys it can, none dropped silently."""
    fm = "title: Broken ][ : :\nstatus: draft\n  - stray\n"
    fields = build_frontmatter_metadata(fm)
    # The regex fallback path returns at least the well-formed scalar lines.
    keys = {f.key for f in fields}
    assert "title" in keys or "status" in keys


def test_order_preserved() -> None:
    fm = "z_first: 1\na_second: 2\nm_third: 3\n"
    keys = [f.key for f in build_frontmatter_metadata(fm)]
    assert keys == ["z_first", "a_second", "m_third"]


# ── Phase 2: path-encoded source ──────────────────────────────────────────────

def test_path_metadata_from_folder_date_slug() -> None:
    fields = build_path_metadata(
        "snapshots/2026-06-08-pg-cron-postgresql-job-scheduler/article.md"
    )
    by_key = fields_by_key(fields)
    assert by_key["date"].values == ["2026-06-08"]
    assert by_key["date"].type == "date"
    assert by_key["date"].source == "path"
    assert by_key["slug"].values == ["pg-cron-postgresql-job-scheduler"]
    assert by_key["slug"].source == "path"


def test_path_metadata_prefers_filename_stem() -> None:
    by_key = fields_by_key(build_path_metadata("notes/2026-06-08-my-note.md"))
    assert by_key["date"].values == ["2026-06-08"]
    assert by_key["slug"].values == ["my-note"]


def test_path_metadata_none_without_date_prefix() -> None:
    assert build_path_metadata("notes/plain-doc.md") == []


# ── endpoint + ReadResult integration ─────────────────────────────────────────

def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "notes" / "doc.md",
        "---\n"
        "title: Snapshot Doc\n"
        "tags: [postgres, cron]\n"
        "source_url: https://example.com/pg-cron\n"
        "created: 2026-06-08\n"
        "client: acme\n"
        "---\n"
        "# Snapshot Doc\n\nBody.\n",
    )
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


def test_metadata_endpoint_returns_open_bag(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get(
        "/api/metadata", params={"path": "notes/doc.md", "vault_id": vault_id}
    )
    assert response.status_code == 200
    body = response.json()
    by_key = {f["key"]: f for f in body["fields"]}
    assert by_key["title"]["type"] == "text"
    assert by_key["tags"]["type"] == "list"
    assert by_key["tags"]["values"] == ["postgres", "cron"]
    assert by_key["source_url"]["type"] == "url"
    assert by_key["created"]["type"] == "date"
    assert by_key["client"]["values"] == ["acme"]  # unknown key still surfaced


def test_read_result_includes_metadata(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get(
        "/api/read", params={"path": "notes/doc.md", "vault_id": vault_id}
    )
    assert response.status_code == 200
    keys = {f["key"] for f in response.json()["metadata"]}
    assert {"title", "tags", "source_url", "created", "client"} <= keys


# ── Phase 2: sidecar + path merged into one bag ───────────────────────────────

def make_snapshot_project(tmp_path: Path) -> Path:
    """A snapshot folder: a captured article beside a sidecar metadata.md."""
    project = tmp_path / "project"
    folder = project / "ai_docs" / "snapshots" / "2026-06-08-pg-cron"
    write(
        folder / "article.md",
        "---\ntitle: PG Cron\ntags: [postgres]\n---\n# PG Cron\n\nBody.\n",
    )
    write(
        folder / "metadata.md",
        "---\nsource_url: https://example.com/pg-cron\ntags: [cron]\n---\nCapture.\n",
    )
    return project


def test_metadata_merges_sidecar_and_path_sources(tmp_path: Path) -> None:
    project = make_snapshot_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get(
        "/api/metadata",
        params={"path": "snapshots/2026-06-08-pg-cron/article.md", "vault_id": vault_id},
    )
    assert response.status_code == 200
    fields = response.json()["fields"]
    # Frontmatter tag and sidecar tag share the `tags` namespace, each keeping source.
    tag_sources = {f["source"] for f in fields if f["key"] == "tags"}
    assert tag_sources == {"frontmatter", "sidecar"}
    # Sidecar-only key surfaces, tagged as sidecar.
    sidecar_url = next(f for f in fields if f["key"] == "source_url")
    assert sidecar_url["source"] == "sidecar"
    # Path-encoded date/slug derived from the folder name.
    by_key = {f["key"]: f for f in fields if f["source"] == "path"}
    assert by_key["date"]["values"] == ["2026-06-08"]
    assert by_key["slug"]["values"] == ["pg-cron"]


def test_metadata_md_is_not_its_own_sidecar(tmp_path: Path) -> None:
    """Reading the sidecar itself must not duplicate its keys as `sidecar`."""
    project = make_snapshot_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get(
        "/api/metadata",
        params={"path": "snapshots/2026-06-08-pg-cron/metadata.md", "vault_id": vault_id},
    )
    assert response.status_code == 200
    sources = [f["source"] for f in response.json()["fields"] if f["key"] == "tags"]
    assert sources == ["frontmatter"]


def test_tag_index_reconciles_frontmatter_and_sidecar(tmp_path: Path) -> None:
    project = make_snapshot_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    article = "snapshots/2026-06-08-pg-cron/article.md"
    # The frontmatter tag and the sidecar tag both resolve to the article.
    for tag in ("postgres", "cron"):
        response = client.get(
            f"/api/tags/{tag}/documents", params={"vault_id": vault_id}
        )
        assert response.status_code == 200
        assert article in response.json()["paths"]


# ── Phase 3: entity model — fold metadata.md onto the folder-entity ───────────

def test_is_metadata_doc_rule_and_override() -> None:
    # Name match: metadata.md is a folder-entity facet.
    assert is_metadata_doc("snapshots/x/metadata.md", "---\ntags: [a]\n---\n")
    # kind: metadata folds a doc under any name.
    assert is_metadata_doc("snapshots/x/info.md", "---\nkind: metadata\n---\n")
    # A plain doc is its own (file-)entity.
    assert not is_metadata_doc("snapshots/x/article.md", "---\ntitle: A\n---\n")
    # fold: false overrides a false positive, keeping the doc visible.
    assert not is_metadata_doc(
        "snapshots/x/metadata.md", "---\nfold: false\ntags: [a]\n---\n"
    )


def test_scan_folds_metadata_doc_out_of_tree(tmp_path: Path) -> None:
    project = make_snapshot_project(tmp_path)
    client = TestClient(main.app)
    scan_project(client, project)

    response = client.post("/api/scan", json={"path": str(project)})
    paths = {doc["path"] for doc in response.json()["documents"]}
    # The captured article stays in the readable tree; metadata.md is folded out.
    assert "snapshots/2026-06-08-pg-cron/article.md" in paths
    assert "snapshots/2026-06-08-pg-cron/metadata.md" not in paths


def test_metadata_doc_not_its_own_tagged_document(tmp_path: Path) -> None:
    project = make_snapshot_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    metadata_doc = "snapshots/2026-06-08-pg-cron/metadata.md"
    response = client.get("/api/tags/cron/documents", params={"vault_id": vault_id})
    assert response.status_code == 200
    paths = response.json()["paths"]
    # The sidecar tag attaches to the sibling article, not to metadata.md itself.
    assert "snapshots/2026-06-08-pg-cron/article.md" in paths
    assert metadata_doc not in paths


def test_entity_metadata_returns_folder_owned_bag(tmp_path: Path) -> None:
    project = make_snapshot_project(tmp_path)
    vault = Vault.from_input(project)

    fields = vault.entity_metadata("snapshots/2026-06-08-pg-cron")
    by_key = {f.key: f for f in fields}
    # The folder-entity owns its metadata.md keys ...
    assert by_key["source_url"].values == ["https://example.com/pg-cron"]
    assert by_key["tags"].values == ["cron"]
    # ... and the date/slug encoded in the folder name.
    assert by_key["date"].values == ["2026-06-08"]
    assert by_key["date"].source == "path"
    assert by_key["slug"].values == ["pg-cron"]
