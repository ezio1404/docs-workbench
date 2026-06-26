"""Version-aware Compare (BE H-30).

Covers the slug/label heuristic (date prefix/suffix, vN, (N)), same-folder
grouping, the opt-in config gate, ``Vault.compare_versions``, and the
``/api/documents/{id}/versions`` + ``/api/compare?version_pair`` routes.
"""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.vault import Vault, VaultError
from apps.api.docs_workbench_api.vault_tokens import document_id_for
from apps.api.docs_workbench_api.versions import discover_versions, slug_key, split_version


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def enable_versions(root: Path) -> None:
    write(root / ".airead" / "config.yaml", "versions:\n  enabled: true\n")


def make_versioned_project(tmp_path: Path) -> Path:
    """A folder holding one logical doc 'spec' in four version forms, plus an
    unrelated file that must never be grouped with it."""
    project = tmp_path / "project"
    write(project / "ai_docs" / "specs" / "spec.md", "# Spec\n\noriginal\n")
    write(project / "ai_docs" / "specs" / "2026-05-17-spec.md", "# Spec\n\nday 17\n")
    write(project / "ai_docs" / "specs" / "2026-05-18-spec.md", "# Spec\n\nday 18\n")
    write(project / "ai_docs" / "specs" / "spec-v2.md", "# Spec\n\nv2\n")
    write(project / "ai_docs" / "specs" / "roadmap.md", "# Roadmap\n\nunrelated\n")
    return project


# ── heuristic units ───────────────────────────────────────────────────────────

@pytest.mark.parametrize(
    "stem,slug,label",
    [
        ("2026-05-18-foo", "foo", "2026-05-18"),  # date prefix
        ("foo-2026-05-18", "foo", "2026-05-18"),  # date suffix
        ("foo-v2", "foo", "v2"),  # explicit version
        ("foo (1)", "foo", "(1)"),  # copy marker
        ("foo", "foo", ""),  # base, no marker
        ("2026-05-18", "2026-05-18", ""),  # bare date = its own slug, never grouped
    ],
)
def test_split_version(stem: str, slug: str, label: str) -> None:
    assert split_version(stem) == (slug, label)


def test_slug_key_is_case_and_separator_insensitive() -> None:
    assert slug_key("Release Notes") == slug_key("release-notes") == "release-notes"


# ── grouping ──────────────────────────────────────────────────────────────────

def test_discover_versions_groups_same_folder_slug_only(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    vault = Vault.from_input(project)

    group = discover_versions(vault.scan().documents, "specs/spec.md")

    # base first, then dates ascending, then vN — roadmap.md excluded.
    assert [doc.path for doc in group] == [
        "specs/spec.md",
        "specs/2026-05-17-spec.md",
        "specs/2026-05-18-spec.md",
        "specs/spec-v2.md",
    ]


def test_discover_versions_does_not_cross_folders(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    write(project / "ai_docs" / "other" / "2026-05-18-spec.md", "# Spec\n\nelsewhere\n")
    vault = Vault.from_input(project)

    group = discover_versions(vault.scan().documents, "specs/spec.md")

    assert "other/2026-05-18-spec.md" not in {doc.path for doc in group}


# ── compare_versions ──────────────────────────────────────────────────────────

def test_compare_versions_requires_opt_in(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="versions.enabled"):
        vault.compare_versions("specs/spec.md")


def test_compare_versions_base_first_then_newest(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    vault = Vault.from_input(project)
    enable_versions(vault.root)

    result = vault.compare_versions("specs/spec.md", max_panes=2)

    assert [pane.path for pane in result.panes] == ["specs/spec.md", "specs/spec-v2.md"]
    assert result.max_panes == 2
    assert result.eligible_count == 4


def test_compare_versions_rejects_lone_document(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "specs" / "spec.md", "# Spec\n")
    vault = Vault.from_input(project)
    enable_versions(vault.root)

    with pytest.raises(VaultError, match="No other versions"):
        vault.compare_versions("specs/spec.md")


# ── routes ────────────────────────────────────────────────────────────────────

def scan(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


def test_versions_route_off_by_default_returns_self_only(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan(client, project)

    doc_id = document_id_for(vault_id, "specs/spec.md")
    body = client.get(f"/api/documents/{doc_id}/versions").json()

    assert body["enabled"] is False
    assert [v["path"] for v in body["versions"]] == ["specs/spec.md"]
    assert body["versions"][0]["is_current"] is True


def test_versions_route_lists_history_when_enabled(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    enable_versions(project / "ai_docs")
    client = TestClient(main.app)
    vault_id = scan(client, project)

    doc_id = document_id_for(vault_id, "specs/2026-05-17-spec.md")
    body = client.get(f"/api/documents/{doc_id}/versions").json()

    assert body["enabled"] is True
    assert body["slug"] == "spec"
    labels = {v["path"]: v["version_label"] for v in body["versions"]}
    assert labels["specs/spec.md"] == ""
    assert labels["specs/2026-05-18-spec.md"] == "2026-05-18"
    assert labels["specs/spec-v2.md"] == "v2"
    current = [v["path"] for v in body["versions"] if v["is_current"]]
    assert current == ["specs/2026-05-17-spec.md"]


def test_compare_route_version_pair_mode(tmp_path: Path) -> None:
    project = make_versioned_project(tmp_path)
    enable_versions(project / "ai_docs")
    client = TestClient(main.app)
    vault_id = scan(client, project)

    resp = client.get(
        "/api/compare",
        params={"vault_id": vault_id, "path": "specs/spec.md", "version_pair": "true", "max_panes": 4},
    )

    assert resp.status_code == 200
    assert [pane["path"] for pane in resp.json()["panes"]] == [
        "specs/spec.md",
        "specs/spec-v2.md",
        "specs/2026-05-18-spec.md",
        "specs/2026-05-17-spec.md",
    ]
