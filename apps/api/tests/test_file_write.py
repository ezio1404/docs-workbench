from __future__ import annotations

import json
from hashlib import sha256
from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nOriginal body text.\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n")
    return project


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


def mtime_ns(project: Path, rel_path: str) -> int:
    return (project / "ai_docs" / rel_path).stat().st_mtime_ns


def search_paths(client: TestClient, vault_id: str, query: str) -> list[str]:
    resp = client.get("/api/search", params={"vault_id": vault_id, "q": query})
    assert resp.status_code == 200
    return [m["path"] for m in resp.json()["items"]]


# ── POST /api/files/write — happy paths ──────────────────────────────────────

def test_write_creates_new_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/gamma.md", "content": "# Gamma\n\nFresh file.\n",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/gamma.md"
    assert data["created"] is True
    assert data["indexed"] is True
    assert data["mtime_ns"] > 0
    assert data["version_token"]
    assert (project / "ai_docs" / "reads" / "gamma.md").read_text(encoding="utf-8") == "# Gamma\n\nFresh file.\n"


def test_write_overwrites_with_fresh_mtime(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md",
        "content": "# Alpha\n\nEdited body text.\n",
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    assert response.status_code == 200
    data = response.json()
    assert data["created"] is False
    assert (project / "ai_docs" / "reads" / "alpha.md").read_text(encoding="utf-8") == "# Alpha\n\nEdited body text.\n"


def test_read_exposes_mtime_for_write_roundtrip(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    read = client.get("/api/read", params={"vault_id": vault_id, "path": "reads/alpha.md"})
    assert read.status_code == 200
    token = read.json()["mtime_ns"]
    assert token == mtime_ns(project, "reads/alpha.md")

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "content": "# Alpha v2\n", "expected_mtime_ns": token,
    })
    assert response.status_code == 200


# ── Conflicts ─────────────────────────────────────────────────────────────────

def test_write_stale_mtime_conflicts_with_current_state(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    stale = mtime_ns(project, "reads/alpha.md") - 1

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "content": "# Clobber\n", "expected_mtime_ns": stale,
    })
    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["conflict_kind"] == "file_modified"
    assert detail["current_mtime_ns"] == mtime_ns(project, "reads/alpha.md")
    expected_sha = sha256((project / "ai_docs" / "reads" / "alpha.md").read_bytes()).hexdigest()
    assert detail["current_sha256"] == expected_sha
    assert "Original body" in (project / "ai_docs" / "reads" / "alpha.md").read_text(encoding="utf-8")


def test_write_existing_file_without_mtime_conflicts(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "content": "# Clobber\n",
    })
    assert response.status_code == 409
    assert response.json()["detail"]["conflict_kind"] == "file_exists"


def test_write_missing_file_with_mtime_conflicts(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/ghost.md", "content": "# Ghost\n", "expected_mtime_ns": 12345,
    })
    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["conflict_kind"] == "file_missing"
    assert detail["current_mtime_ns"] is None


# ── Guards ────────────────────────────────────────────────────────────────────

def test_write_traversal_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "../outside.md", "content": "escape",
    })
    assert response.status_code == 400
    assert not (project / "outside.md").exists()


def test_write_absolute_path_never_escapes_vault(tmp_path: Path) -> None:
    """Absolute paths are normalized vault-relative (same as move/rename) — the
    write must never land outside the docs root."""
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    target = tmp_path / "absolute.md"
    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": str(target), "content": "escape",
    })
    assert not target.exists()
    if response.status_code == 200:
        written = project / "ai_docs" / response.json()["path"]
        assert written.resolve().is_relative_to((project / "ai_docs").resolve())


def test_write_symlink_escape_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    outside = tmp_path / "outside"
    outside.mkdir()
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    (project / "ai_docs" / "linked").symlink_to(outside, target_is_directory=True)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "linked/escape.md", "content": "escape",
    })
    assert response.status_code == 400
    assert not (outside / "escape.md").exists()


def test_write_view_only_format_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    for rel in ("reads/report.pdf", "reads/sheet.xlsx", "reads/page.html"):
        response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
            "path": rel, "content": "nope",
        })
        assert response.status_code == 400
        assert not (project / "ai_docs" / rel).exists()


def test_write_airead_sidecar_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": ".airead/notes.md", "content": "nope",
    })
    assert response.status_code == 400


# ── Incremental indexing ──────────────────────────────────────────────────────

def test_write_updates_search_index_incrementally(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    assert "reads/alpha.md" in search_paths(client, vault_id, "Original")

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md",
        "content": "# Alpha\n\nZanzibar replacement text.\n",
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    assert response.status_code == 200

    assert "reads/alpha.md" in search_paths(client, vault_id, "Zanzibar")
    assert "reads/alpha.md" not in search_paths(client, vault_id, "Original")


def test_write_new_file_is_searchable(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/gamma.md", "content": "# Gamma\n\nXylophone content.\n",
    })
    assert "reads/gamma.md" in search_paths(client, vault_id, "Xylophone")


def test_external_edit_after_write_still_indexed(tmp_path: Path) -> None:
    """A write must not pin the doc out of the fingerprint diff."""
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md",
        "content": "# Alpha\n\nFirst edit.\n",
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n\nQuixotic external edit.\n")

    assert "reads/alpha.md" in search_paths(client, vault_id, "Quixotic")


def test_write_updates_tags(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/tagged.md",
        "content": "---\ntags: [evolution]\n---\n\n# Tagged\n",
    })
    resp = client.get("/api/tags", params={"vault_id": vault_id})
    tags = {t["tag"]: t["count"] for t in resp.json()["tags"]}
    assert tags.get("evolution") == 1

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/tagged.md",
        "content": "---\ntags: [revolution]\n---\n\n# Tagged\n",
        "expected_mtime_ns": mtime_ns(project, "reads/tagged.md"),
    })
    assert response.status_code == 200
    resp = client.get("/api/tags", params={"vault_id": vault_id})
    tags = {t["tag"]: t["count"] for t in resp.json()["tags"]}
    assert "evolution" not in tags
    assert tags.get("revolution") == 1


def test_delete_removes_document_from_search(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    assert "reads/alpha.md" in search_paths(client, vault_id, "Original")

    response = client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": "reads/alpha.md"})
    assert response.status_code == 200
    assert "reads/alpha.md" not in search_paths(client, vault_id, "Original")


# ── Annotation anchor revalidation ────────────────────────────────────────────

def annotation_sidecar(project: Path, rel_path: str) -> Path:
    return project / "ai_docs" / ".airead" / "annotations" / f"{rel_path}.annotations.json"


def create_annotation(client: TestClient, vault_id: str, path: str, selected: str, start: int) -> str:
    resp = client.post("/api/annotations", params={"vault_id": vault_id}, json={
        "path": path, "comment": "anchor test", "selected_text": selected,
        "start_offset": start, "end_offset": start + len(selected),
    })
    assert resp.status_code == 200
    return resp.json()["annotations"][-1]["id"]


def test_orphaned_anchor_flagged_stale_not_deleted(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    content = (project / "ai_docs" / "reads" / "alpha.md").read_text(encoding="utf-8")
    start = content.index("Original")
    annotation_id = create_annotation(client, vault_id, "reads/alpha.md", "Original", start)

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md",
        "content": "# Alpha\n\nCompletely different now.\n",
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    assert response.status_code == 200

    resp = client.get("/api/annotations", params={"vault_id": vault_id, "path": "reads/alpha.md"})
    annotations = resp.json()["annotations"]
    assert len(annotations) == 1
    assert annotations[0]["id"] == annotation_id
    assert annotations[0]["stale"] is True


def test_surviving_anchor_rebased_not_stale(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    content = (project / "ai_docs" / "reads" / "alpha.md").read_text(encoding="utf-8")
    start = content.index("Original")
    create_annotation(client, vault_id, "reads/alpha.md", "Original", start)

    new_content = "# Alpha\n\nA new opening line.\n\nOriginal body text.\n"
    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "content": new_content,
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    assert response.status_code == 200

    resp = client.get("/api/annotations", params={"vault_id": vault_id, "path": "reads/alpha.md"})
    annotation = resp.json()["annotations"][0]
    assert annotation["stale"] is False
    assert new_content[annotation["start_offset"]:annotation["end_offset"]] == "Original"


def test_untouched_anchor_unchanged(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    content = (project / "ai_docs" / "reads" / "alpha.md").read_text(encoding="utf-8")
    start = content.index("Original")
    create_annotation(client, vault_id, "reads/alpha.md", "Original", start)
    sidecar_before = json.loads(annotation_sidecar(project, "reads/alpha.md").read_text(encoding="utf-8"))

    response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/alpha.md", "content": content,
        "expected_mtime_ns": mtime_ns(project, "reads/alpha.md"),
    })
    assert response.status_code == 200

    resp = client.get("/api/annotations", params={"vault_id": vault_id, "path": "reads/alpha.md"})
    annotation = resp.json()["annotations"][0]
    assert annotation["stale"] is False
    assert annotation["start_offset"] == sidecar_before["annotations"][0]["start_offset"]


# ── Vault log ─────────────────────────────────────────────────────────────────

def test_write_emits_vault_log_entry(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/gamma.md", "content": "# Gamma\n",
    })
    log_file = project / "ai_docs" / ".airead" / "log" / "events.jsonl"
    entries = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
    writes = [e for e in entries if e["event"] == "write"]
    assert writes and writes[-1]["path"] == "reads/gamma.md"
    assert writes[-1]["detail"]["created"] is True


# ── GET /api/files/content — raw read for the Editor workspace ───────────────

def test_files_content_returns_raw_text_with_frontmatter(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    raw = "---\ntitle: Delta\n---\n# Delta\n\nBody.\n"
    write(project / "ai_docs" / "reads" / "delta.md", raw)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/files/content", params={"vault_id": vault_id, "path": "reads/delta.md"})
    assert response.status_code == 200
    data = response.json()
    assert data["content"] == raw
    assert data["mtime_ns"] == mtime_ns(project, "reads/delta.md")
    assert data["size"] == len(raw.encode("utf-8"))

    # The mtime token round-trips into a clean write.
    write_response = client.post("/api/files/write", params={"vault_id": vault_id}, json={
        "path": "reads/delta.md", "content": raw + "More.\n", "expected_mtime_ns": data["mtime_ns"],
    })
    assert write_response.status_code == 200


def test_files_content_rejects_view_only_formats(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "doc.pdf", "%PDF-fake")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/files/content", params={"vault_id": vault_id, "path": "reads/doc.pdf"})
    assert response.status_code == 400


def test_files_content_rejects_vault_escape(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(tmp_path / "outside.md", "outside")
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/files/content", params={"vault_id": vault_id, "path": "../outside.md"})
    assert response.status_code in (400, 404)
