from __future__ import annotations

import os
import stat
from pathlib import Path

import pytest

from apps.api.docs_workbench_api.vault import Vault, VaultError
from apps.api.docs_workbench_api.vault_tokens import ensure_token_secret, vault_for_signed_root, vault_from_id, vault_id_for


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "review.md", "# Review\n\nhello")
    return project


def test_vault_token_accepts_explicit_docs_folder_without_ai_docs(tmp_path: Path) -> None:
    folder = tmp_path / "plain-docs"
    write(folder / "notes.md", "# Notes\n")
    vault = Vault.from_input(folder)

    vault_id = vault_id_for(vault.root)

    assert vault_from_id(vault_id).root == folder.resolve()


def test_vault_token_secret_file_is_generated_with_private_permissions(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    secret_file = tmp_path / "data" / "secret"
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE", str(secret_file))
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    vault_id = vault_id_for(vault.root)

    assert secret_file.exists()
    assert ensure_token_secret()
    if os.name == "posix":
        assert stat.S_IMODE(secret_file.stat().st_mode) == 0o600
    assert vault_from_id(vault_id).root == vault.root


@pytest.mark.skipif(os.name != "posix", reason="POSIX file-mode check")
def test_vault_token_secret_rejects_group_or_other_readable_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    secret_file = tmp_path / "data" / "secret"
    write(secret_file, "not-private")
    secret_file.chmod(0o644)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE", str(secret_file))
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="permissions"):
        vault_id_for(vault.root)


@pytest.mark.skipif(os.name != "posix", reason="POSIX file-mode check")
def test_vault_token_secret_does_not_chmod_existing_parent(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    parent = tmp_path / "shared"
    parent.mkdir()
    parent.chmod(0o755)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE", str(parent / "secret"))

    ensure_token_secret()

    assert stat.S_IMODE(parent.stat().st_mode) == 0o755


def test_vault_token_uses_current_secret_for_validation(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET", "first-secret")
    vault_id = vault_id_for(vault.root)

    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET", "second-secret")

    with pytest.raises(VaultError, match="Invalid vault_id"):
        vault_from_id(vault_id)


def test_vault_from_id_reuses_signed_root_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET", "cache-secret")
    vault_id = vault_id_for(vault.root)
    vault_for_signed_root.cache_clear()

    assert vault_from_id(vault_id).root == vault.root
    first_info = vault_for_signed_root.cache_info()
    assert vault_from_id(vault_id).root == vault.root
    second_info = vault_for_signed_root.cache_info()

    assert second_info.hits == first_info.hits + 1
