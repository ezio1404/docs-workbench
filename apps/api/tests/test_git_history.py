from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.git_history import git_log, git_blame, is_git_repo

pytestmark = pytest.mark.skipif(shutil.which("git") is None, reason="git not available")


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def git_env(tmp_path: Path) -> dict:
    return {
        "GIT_AUTHOR_NAME": "Test",
        "GIT_AUTHOR_EMAIL": "test@test.com",
        "GIT_COMMITTER_NAME": "Test",
        "GIT_COMMITTER_EMAIL": "test@test.com",
        "GIT_AUTHOR_DATE": "2026-01-01T00:00:00+00:00",
        "GIT_COMMITTER_DATE": "2026-01-01T00:00:00+00:00",
        "HOME": str(tmp_path),
    }


def make_git_project(tmp_path: Path) -> Path:
    """Create a git repo with two commits. vault root = project/ai_docs."""
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\nLine two.\n")
    write(project / "ai_docs" / "reads" / "beta.md", "# Beta\n")

    env = git_env(tmp_path)
    subprocess.run(["git", "init"], cwd=project, capture_output=True, env={**env})
    subprocess.run(["git", "config", "user.email", "test@test.com"], cwd=project, capture_output=True, env={**env})
    subprocess.run(["git", "config", "user.name", "Test"], cwd=project, capture_output=True, env={**env})
    subprocess.run(["git", "add", "-A"], cwd=project, capture_output=True, env={**env})
    subprocess.run(["git", "commit", "-m", "initial commit"], cwd=project, capture_output=True, env={**env})

    write(project / "ai_docs" / "reads" / "alpha.md", "# Alpha\nLine two.\nLine three.\n")
    subprocess.run(["git", "add", "-A"], cwd=project, capture_output=True, env={**env})
    subprocess.run(["git", "commit", "-m", "update alpha"], cwd=project, capture_output=True, env={**env})

    return project


def vault_from(project: Path):
    from apps.api.docs_workbench_api.vault import Vault
    return Vault.from_input(project)


def scan_project(client: TestClient, project: Path) -> str:
    response = client.post("/api/scan", json={"path": str(project)})
    assert response.status_code == 200
    return response.json()["vault_id"]


# ── is_git_repo unit tests ────────────────────────────────────────────────────

def test_is_git_repo_true(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    assert is_git_repo(vault.root) is True


def test_is_git_repo_false_for_plain_dir(tmp_path: Path) -> None:
    assert is_git_repo(tmp_path) is False


# ── git_log unit tests ────────────────────────────────────────────────────────

def test_git_log_returns_commits(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    # vault.root = project/ai_docs; vault-relative path is reads/alpha.md
    commits = git_log(vault.root, "reads/alpha.md")
    assert len(commits) == 2
    assert commits[0]["subject"] == "update alpha"
    assert commits[1]["subject"] == "initial commit"


def test_git_log_has_required_fields(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    commits = git_log(vault.root, "reads/alpha.md")
    for c in commits:
        assert "hash" in c
        assert "author_name" in c
        assert "author_email" in c
        assert "date" in c
        assert "subject" in c


def test_git_log_limit(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    commits = git_log(vault.root, "reads/alpha.md", limit=1)
    assert len(commits) == 1
    assert commits[0]["subject"] == "update alpha"


def test_git_log_no_commits_for_untracked_file(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    commits = git_log(vault.root, "reads/nosuchfile.md")
    assert commits == []


def test_git_log_empty_for_non_git_repo(tmp_path: Path) -> None:
    commits = git_log(tmp_path, "some/file.md")
    assert commits == []


# ── git_blame unit tests ──────────────────────────────────────────────────────

def test_git_blame_returns_lines(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    lines = git_blame(vault.root, "reads/alpha.md")
    assert len(lines) == 3
    assert lines[0]["line_number"] == 1
    assert lines[0]["content"] == "# Alpha"


def test_git_blame_has_required_fields(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    vault = vault_from(project)
    lines = git_blame(vault.root, "reads/alpha.md")
    for ln in lines:
        assert "line_number" in ln
        assert "commit_hash" in ln
        assert "author" in ln
        assert "date" in ln
        assert "content" in ln


def test_git_blame_empty_for_non_git_repo(tmp_path: Path) -> None:
    lines = git_blame(tmp_path, "some/file.md")
    assert lines == []


# ── GET /api/git/history ──────────────────────────────────────────────────────

def test_git_history_endpoint(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/history", params={"path": "reads/alpha.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/alpha.md"
    assert len(data["commits"]) == 2
    assert data["commits"][0]["subject"] == "update alpha"


def test_git_history_limit_param(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/history", params={"path": "reads/alpha.md", "vault_id": vault_id, "limit": 1})
    assert response.status_code == 200
    assert len(response.json()["commits"]) == 1


def test_git_history_empty_for_untracked(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/history", params={"path": "reads/ghost.md", "vault_id": vault_id})
    assert response.status_code == 200
    assert response.json()["commits"] == []


def test_git_history_schema(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/history", params={"path": "reads/alpha.md", "vault_id": vault_id})
    commit = response.json()["commits"][0]
    for field in ("hash", "author_name", "author_email", "date", "subject"):
        assert field in commit


# ── GET /api/git/blame ────────────────────────────────────────────────────────

def test_git_blame_endpoint(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/blame", params={"path": "reads/alpha.md", "vault_id": vault_id})
    assert response.status_code == 200
    data = response.json()
    assert data["path"] == "reads/alpha.md"
    assert len(data["lines"]) == 3


def test_git_blame_schema(tmp_path: Path) -> None:
    project = make_git_project(tmp_path)
    client = TestClient(main.app)
    vault_id = scan_project(client, project)

    response = client.get("/api/git/blame", params={"path": "reads/alpha.md", "vault_id": vault_id})
    line = response.json()["lines"][0]
    for field in ("line_number", "commit_hash", "author", "date", "content"):
        assert field in line
