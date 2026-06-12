"""
G-29 Path-traversal regression suite.

vault.safe_path and file_ops._safe_write_path are the trust boundaries.
Every edge case that has historically bypassed path-validation in other
systems is represented here so a future refactor cannot silently regress.
"""
from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.file_ops import _safe_write_path
from apps.api.docs_workbench_api.vault import Vault, VaultError


# ── fixture helpers ───────────────────────────────────────────────────────────

def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_vault(tmp_path: Path) -> Vault:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n")
    return Vault.from_input(project)


def scan_project(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return resp.json()["vault_id"]


# ── vault.safe_path: traversal attempts that must raise VaultError ────────────

TRAVERSAL_PATHS = [
    # classic ..
    "../outside.md",
    "../../etc/passwd",
    "reads/../../../etc/passwd",
    "reads/../../outside.md",
    # leading slash (absolute path)
    "/etc/passwd",
    "//etc/passwd",
    # mixed separators (Windows-style)
    "reads\\..\\..\\outside.md",
    "..\\outside.md",
    # URL-encoded dot-dot (raw string; FastAPI decodes before reaching safe_path
    # but the function itself should also reject decoded variants)
    "%2e%2e/outside.md",
    "reads/%2e%2e/../../etc/passwd",
    # null bytes (common bypass in C-based systems; Python strips them too)
    "reads/alpha\x00.md",
    "reads/alpha.md\x00",
    # trailing slash tricks
    "..//outside.md",
]


@pytest.mark.parametrize("bad_path", TRAVERSAL_PATHS)
def test_safe_path_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    vault = make_vault(tmp_path)
    with pytest.raises(VaultError):
        vault.safe_path(bad_path)


# ── safe_path: airead sidecar paths must be rejected ─────────────────────────

AIREAD_PATHS = [
    ".airead/memory/reads/alpha.md.chat.md",
    ".airead/annotations/reads/alpha.md.annotations.json",
    ".airead/bookmarks/reads/alpha.md.bookmarks.json",
    ".airead/index/search.sqlite3",
    ".airead/recents.json",
    ".airead/pins.json",
    ".airead/../reads/alpha.md",   # resolves inside vault but starts with .airead
]


@pytest.mark.parametrize("sidecar_path", AIREAD_PATHS)
def test_safe_path_rejects_airead_sidecars(tmp_path: Path, sidecar_path: str) -> None:
    vault = make_vault(tmp_path)
    with pytest.raises(VaultError):
        vault.safe_path(sidecar_path)


# ── safe_path: empty / blank paths must be rejected ──────────────────────────

@pytest.mark.parametrize("blank", ["", "   ", "\t", "\n"])
def test_safe_path_rejects_blank(tmp_path: Path, blank: str) -> None:
    vault = make_vault(tmp_path)
    with pytest.raises(VaultError):
        vault.safe_path(blank)


# ── safe_path: symlinks pointing outside vault must be rejected ───────────────

def test_safe_path_rejects_symlink_escape(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    outside_file = tmp_path / "secret.md"
    outside_file.write_text("secret", encoding="utf-8")
    link = vault.root / "reads" / "escape_link.md"
    link.parent.mkdir(parents=True, exist_ok=True)
    link.symlink_to(outside_file)

    with pytest.raises(VaultError):
        vault.safe_path("reads/escape_link.md")


def test_safe_path_rejects_symlink_dir_escape(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    outside_dir = tmp_path / "outside_dir"
    outside_dir.mkdir()
    (outside_dir / "secret.md").write_text("secret", encoding="utf-8")
    link_dir = vault.root / "reads" / "escaped_dir"
    link_dir.symlink_to(outside_dir)

    with pytest.raises(VaultError):
        vault.safe_path("reads/escaped_dir/secret.md")


# ── safe_path: valid paths still work ────────────────────────────────────────

def test_safe_path_accepts_simple_relative_path(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    result = vault.safe_path("reads/alpha.md")
    assert result.name == "alpha.md"


def test_safe_path_accepts_nested_path(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    result = vault.safe_path("reads/beta.md")
    assert result.is_file()


def test_safe_path_strips_leading_slash(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    result = vault.safe_path("/reads/alpha.md")
    assert result.name == "alpha.md"


# ── _safe_write_path: same traversal patterns must be rejected ────────────────

@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    "../../etc/passwd",
    # Note: "/etc/passwd" normalises to "etc/passwd" (lstrip); safe inside vault.
    # Absolute paths with leading slash are NOT a traversal vector here.
    "reads\\..\\..\\outside.md",
    "reads/alpha\x00.md",
])
def test_safe_write_path_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    vault = make_vault(tmp_path)
    with pytest.raises(VaultError):
        _safe_write_path(vault, bad_path)


@pytest.mark.parametrize("sidecar_path", [
    ".airead/cache/reads/alpha.md.extracted.md",
    ".airead/memory/reads/alpha.md.chat.md",
])
def test_safe_write_path_rejects_airead(tmp_path: Path, sidecar_path: str) -> None:
    vault = make_vault(tmp_path)
    with pytest.raises(VaultError):
        _safe_write_path(vault, sidecar_path)


def test_safe_write_path_accepts_nonexistent_destination(tmp_path: Path) -> None:
    vault = make_vault(tmp_path)
    result = _safe_write_path(vault, "reads/new_file.md")
    assert result.parent == vault.root / "reads"


# ── API: path-touching endpoints reject traversal via HTTP ───────────────────

def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\n")
    return project


@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    "../../etc/passwd",
    ".airead/recents.json",
    "/etc/passwd",
])
def test_read_endpoint_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    response = client.get("/api/read", params={"path": bad_path, "vault_id": vault_id})
    assert response.status_code == 400, f"Expected 400 for {bad_path!r}, got {response.status_code}"


@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    ".airead/annotations/secret.json",
    "/etc/passwd",
])
def test_annotations_endpoint_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    response = client.get("/api/annotations", params={"path": bad_path, "vault_id": vault_id})
    assert response.status_code == 400


@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    ".airead/bookmarks/secret.json",
    "/etc/passwd",
])
def test_bookmarks_endpoint_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    response = client.get("/api/bookmarks", params={"path": bad_path, "vault_id": vault_id})
    assert response.status_code == 400


@pytest.mark.parametrize("bad_path,bad_new", [
    ("../outside.md", "reads/dest.md"),
    ("reads/alpha.md", "../outside.md"),
    ("reads/alpha.md", ".airead/injected.md"),
    ("/etc/passwd", "reads/dest.md"),
])
def test_file_move_rejects_traversal(tmp_path: Path, bad_path: str, bad_new: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    response = client.post("/api/files/move", params={"vault_id": vault_id}, json={
        "path": bad_path, "new_path": bad_new,
    })
    assert response.status_code == 400


@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    ".airead/recents.json",
    "/etc/passwd",
])
def test_file_delete_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    response = client.post("/api/files/delete", params={"vault_id": vault_id}, json={"path": bad_path})
    assert response.status_code == 400


@pytest.mark.parametrize("bad_path", [
    "../outside.md",
    ".airead/memory/secret.md",
    "/etc/passwd",
])
def test_git_history_rejects_traversal(tmp_path: Path, bad_path: str) -> None:
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)
    # git history degrades gracefully for missing files but must not escape vault
    response = client.get("/api/git/history", params={"path": bad_path, "vault_id": vault_id})
    # Either 400 (blocked at validation) or 200 with empty commits (graceful no-git)
    # The key invariant: no 500, and no filesystem escape
    assert response.status_code in (200, 400)
    if response.status_code == 200:
        assert response.json()["commits"] == []
