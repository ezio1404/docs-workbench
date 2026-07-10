"""CORS preflight tolerates Vite's port fallback (5173 busy -> 5174/5175/...).

Regression: a stale dev server holds :5173, Vite binds :5174, the browser Origin
then misses the fixed allowlist and every preflight 400s. The localhost regex
fixes it; an explicit DOCS_WORKBENCH_CORS_ORIGINS opts back out (lock-down).
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def preflight(client: TestClient, origin: str):
    return client.options(
        "/api/paths",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        },
    )


def test_preflight_allows_vite_fallback_port() -> None:
    client = TestClient(main.app)
    resp = preflight(client, "http://127.0.0.1:5174")
    assert resp.status_code == 200
    assert resp.headers["access-control-allow-origin"] == "http://127.0.0.1:5174"


def test_preflight_allows_localhost_any_port() -> None:
    client = TestClient(main.app)
    resp = preflight(client, "http://localhost:5175")
    assert resp.status_code == 200


def test_preflight_rejects_non_local_origin() -> None:
    client = TestClient(main.app)
    resp = preflight(client, "http://evil.example.com")
    assert resp.status_code == 400


def test_explicit_origins_env_disables_localhost_regex(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DOCS_WORKBENCH_CORS_ORIGINS", "https://app.example.com")
    assert main.cors_origin_regex() is None
    monkeypatch.delenv("DOCS_WORKBENCH_CORS_ORIGINS", raising=False)
    assert main.cors_origin_regex() is not None
