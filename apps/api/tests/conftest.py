from __future__ import annotations

from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def isolated_local_state(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET", raising=False)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE", str(tmp_path / "vault-token-secret"))
    monkeypatch.setenv("DOCS_WORKBENCH_REGISTRY_PATH", str(tmp_path / "valid-paths.json"))

    from apps.api.docs_workbench_api import main
    from apps.api.docs_workbench_api.path_registry import PathRegistry

    main.path_registry = PathRegistry(tmp_path / "valid-paths.json")
