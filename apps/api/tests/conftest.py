from __future__ import annotations

from pathlib import Path

import pytest


@pytest.fixture(autouse=True)
def isolated_local_state(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET", raising=False)
    monkeypatch.setenv("DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE", str(tmp_path / "vault-token-secret"))
    monkeypatch.setenv("DOCS_WORKBENCH_REGISTRY_PATH", str(tmp_path / "valid-paths.json"))
    monkeypatch.setenv("DOCS_WORKBENCH_LAN_STATE_PATH", str(tmp_path / "lan-access.json"))

    from apps.api.docs_workbench_api import main, vault
    from apps.api.docs_workbench_api.path_registry import PathRegistry

    main.path_registry = PathRegistry(tmp_path / "valid-paths.json")
    # Phone access is made on first use and kept on the app; each test starts without one,
    # so none reads another test's state file.
    main.app.state.lan = None

    # Disable the scan-fingerprint TTL cache so tests see writes immediately
    # (deterministic freshness); the cache's own behavior is covered explicitly
    # in test_scan_fingerprint_cache. Also clear any residue between tests.
    monkeypatch.setattr(vault, "_FINGERPRINT_TTL_S", 0.0)
    vault.invalidate_scan_fingerprint()
