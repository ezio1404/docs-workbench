"""H-34 Share-bundle export tests."""
from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def make_vault(tmp_path: Path) -> tuple[Path, str]:
    project = tmp_path / "project"
    write(project / "ai_docs" / "docs" / "alpha.md", "# Alpha\n\nHello world.\n")
    write(project / "ai_docs" / "docs" / "beta.md", "# Beta\n\nAnother doc.\n")
    write(project / "ai_docs" / "docs" / "xss.md", '<script>alert(1)</script>\n')
    client = TestClient(main.app)
    resp = client.post("/api/scan", json={"path": str(project)})
    assert resp.status_code == 200
    return project, resp.json()["vault_id"]


# ── HTML format ───────────────────────────────────────────────────────────────

def test_bundle_html_returns_html_content(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md"], "format": "html"},
    )
    assert resp.status_code == 200
    assert "text/html" in resp.headers["content-type"]
    body = resp.text
    assert "<!DOCTYPE html>" in body
    assert "docs/alpha.md" in body
    assert "Hello world." in body


def test_bundle_html_contains_all_requested_paths(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md", "docs/beta.md"], "format": "html"},
    )
    assert resp.status_code == 200
    body = resp.text
    assert "docs/alpha.md" in body
    assert "Hello world." in body
    assert "docs/beta.md" in body
    assert "Another doc." in body


def test_bundle_html_sanitizes_script_tags(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/xss.md"], "format": "html"},
    )
    assert resp.status_code == 200
    body = resp.text
    assert "<script>" not in body
    assert "alert" in body  # content preserved but escaped


def test_bundle_html_includes_csp_header_in_page(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md"], "format": "html"},
    )
    assert resp.status_code == 200
    assert "Content-Security-Policy" in resp.text


def test_bundle_html_custom_title(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md"], "title": "My Export", "format": "html"},
    )
    assert resp.status_code == 200
    assert "My Export" in resp.text


# ── ZIP format ────────────────────────────────────────────────────────────────

def test_bundle_zip_returns_valid_zip(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md"], "format": "zip"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/zip"
    zf = zipfile.ZipFile(io.BytesIO(resp.content))
    names = zf.namelist()
    assert any("alpha.md" in n for n in names)
    assert "index.html" in names
    assert "bundle-meta.json" in names


def test_bundle_zip_contains_source_content(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md", "docs/beta.md"], "format": "zip"},
    )
    assert resp.status_code == 200
    zf = zipfile.ZipFile(io.BytesIO(resp.content))
    alpha = next(n for n in zf.namelist() if "alpha.md" in n and n.startswith("sources/"))
    content = zf.read(alpha).decode()
    assert "Hello world." in content


def test_bundle_zip_index_html_sanitizes_script_tags(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/xss.md"], "format": "zip"},
    )
    assert resp.status_code == 200
    zf = zipfile.ZipFile(io.BytesIO(resp.content))
    index_html = zf.read("index.html").decode()
    assert "<script>" not in index_html


def test_bundle_zip_meta_contains_paths_list(tmp_path: Path) -> None:
    import json
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md", "docs/beta.md"], "format": "zip"},
    )
    assert resp.status_code == 200
    zf = zipfile.ZipFile(io.BytesIO(resp.content))
    meta = json.loads(zf.read("bundle-meta.json"))
    assert set(meta["paths"]) == {"docs/alpha.md", "docs/beta.md"}


# ── token enforcement ─────────────────────────────────────────────────────────

def test_bundle_missing_vault_id_returns_422(tmp_path: Path) -> None:
    client = TestClient(main.app)
    resp = client.post("/api/bundle", json={"paths": ["docs/alpha.md"]})
    assert resp.status_code == 422


def test_bundle_tampered_vault_id_returns_400(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    bad = vault_id[:-1] + ("A" if vault_id[-1] != "A" else "B")
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": bad},
        json={"paths": ["docs/alpha.md"]},
    )
    assert resp.status_code == 400


# ── invalid input ─────────────────────────────────────────────────────────────

def test_bundle_invalid_format_returns_422(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["docs/alpha.md"], "format": "pdf"},
    )
    assert resp.status_code == 422


def test_bundle_traversal_path_gracefully_handled(tmp_path: Path) -> None:
    _, vault_id = make_vault(tmp_path)
    client = TestClient(main.app)
    # traversal paths should either be rejected (400) or produce safe content
    resp = client.post(
        "/api/bundle",
        params={"vault_id": vault_id},
        json={"paths": ["../etc/passwd"], "format": "html"},
    )
    assert resp.status_code in (200, 400)
    if resp.status_code == 200:
        # if accepted, content must be the fallback message, not actual /etc/passwd
        assert "root:" not in resp.text
