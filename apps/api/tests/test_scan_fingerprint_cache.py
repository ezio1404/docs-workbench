from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main, vault as vault_module
from apps.api.docs_workbench_api.vault import Vault, scan_fingerprint


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "alpha.md", "# Alpha\n")
    return project


def test_ttl_cache_coalesces_then_expires(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Within the TTL a direct-disk change is NOT seen (coalesced); past it, it is."""
    monkeypatch.setattr(vault_module, "_FINGERPRINT_TTL_S", 60.0)
    vault_module.invalidate_scan_fingerprint()
    project = make_project(tmp_path)
    vault = Vault.from_input(str(project))

    first = scan_fingerprint(vault.root)
    # A change made directly on disk is hidden while the cached fingerprint is fresh.
    write(vault.root / "beta.md", "# Beta\n")
    assert scan_fingerprint(vault.root) == first

    # Simulating the TTL elapsing (clock moves past the window) reveals the change.
    base = vault_module.time.monotonic()
    monkeypatch.setattr(vault_module.time, "monotonic", lambda: base + 120.0)
    refreshed = scan_fingerprint(vault.root)
    assert refreshed != first
    assert any(rel == "beta.md" for rel, _, _ in refreshed)


def test_invalidate_forces_fresh_scan(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(vault_module, "_FINGERPRINT_TTL_S", 60.0)
    vault_module.invalidate_scan_fingerprint()
    project = make_project(tmp_path)
    vault = Vault.from_input(str(project))

    first = scan_fingerprint(vault.root)
    write(vault.root / "gamma.md", "# Gamma\n")
    assert scan_fingerprint(vault.root) == first  # still cached

    vault_module.invalidate_scan_fingerprint(vault.root)
    assert any(rel == "gamma.md" for rel, _, _ in scan_fingerprint(vault.root))


def test_write_endpoint_invalidates_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """A write through the API must surface immediately despite a long TTL."""
    monkeypatch.setattr(vault_module, "_FINGERPRINT_TTL_S", 60.0)
    vault_module.invalidate_scan_fingerprint()
    project = make_project(tmp_path)
    client = TestClient(main.app)
    vault_id = client.post("/api/scan", json={"path": str(project)}).json()["vault_id"]
    vault = Vault.from_input(str(project))

    scan_fingerprint(vault.root)  # warm the cache
    response = client.post(
        "/api/files/write",
        params={"vault_id": vault_id},
        json={"path": "delta.md", "content": "# Delta\n"},
    )
    assert response.status_code == 200
    # The write endpoint invalidated the cache, so the new file is visible at once.
    assert any(rel == "delta.md" for rel, _, _ in scan_fingerprint(vault.root))
