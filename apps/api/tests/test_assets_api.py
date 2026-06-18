from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def write_bytes(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def test_assets_endpoint_serves_only_vault_assets(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "note.md", "# Note\n\n![[diagram.png]]")
    write_bytes(project / "ai_docs" / "reads" / "diagram.png", b"image-bytes")
    write(project / "ai_docs" / "reads" / "site.css", "body { color: black; }")
    client = TestClient(main.app)

    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    asset_response = client.get("/api/assets", params={"path": "reads/diagram.png", "vault_id": vault_id})
    css_response = client.get("/api/assets", params={"path": "reads/site.css", "vault_id": vault_id})
    document_response = client.get("/api/assets", params={"path": "reads/note.md", "vault_id": vault_id})

    assert scan_response.status_code == 200
    assert asset_response.status_code == 200
    assert asset_response.content == b"image-bytes"
    assert css_response.status_code == 200
    assert css_response.text == "body { color: black; }"
    assert document_response.status_code == 400


def test_files_endpoint_serves_only_view_only_documents_inline(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "note.md", "# Note")
    write_bytes(project / "ai_docs" / "reads" / "diagram.png", b"image-bytes")
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    write_bytes(project / "ai_docs" / "reads" / "notes.docx", b"docx-bytes")
    write_bytes(project / "ai_docs" / "reads" / "budget.xlsx", b"xlsx-bytes")
    write(project / "ai_docs" / "reads" / "export.csv", "merchant,total\nMetro,12.34\n")
    write(project / "ai_docs" / "reads" / "report.html", "<!doctype html><h1>Report</h1><script>alert(1)</script>")
    write(project / "ai_docs" / "reads" / "summary.htm", "<!doctype html><h1>Summary</h1>")
    write(project / "ai_docs" / "reads" / "site.css", "body { color: black; }")
    write_bytes(project / "ai_docs" / "reads" / "legacy.doc", b"legacy-doc")
    write_bytes(project / "ai_docs" / "reads" / "legacy.xls", b"legacy-xls")
    write_bytes(project / "ai_docs" / "reads" / "slides.pptx", b"slides")
    client = TestClient(main.app)

    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    pdf_response = client.get("/api/files", params={"path": "reads/brief.pdf", "vault_id": vault_id})
    docx_response = client.get("/api/files", params={"path": "reads/notes.docx", "vault_id": vault_id})
    xlsx_response = client.get("/api/files", params={"path": "reads/budget.xlsx", "vault_id": vault_id})
    csv_response = client.get("/api/files", params={"path": "reads/export.csv", "vault_id": vault_id})
    html_response = client.get("/api/files", params={"path": "reads/report.html", "vault_id": vault_id})
    htm_response = client.get("/api/files", params={"path": "reads/summary.htm", "vault_id": vault_id})
    rejected_paths = [
        "reads/note.md",
        "reads/diagram.png",
        "reads/site.css",
        "reads/legacy.doc",
        "reads/legacy.xls",
        "reads/slides.pptx",
        "../brief.pdf",
    ]
    rejected_responses = [
        client.get("/api/files", params={"path": rejected_path, "vault_id": vault_id})
        for rejected_path in rejected_paths
    ]

    assert scan_response.status_code == 200
    assert pdf_response.status_code == 200
    assert pdf_response.content == b"%PDF-1.4\n%%EOF\n"
    assert pdf_response.headers["content-disposition"].startswith("inline")
    assert docx_response.status_code == 200
    assert xlsx_response.status_code == 200
    assert csv_response.status_code == 200
    assert csv_response.text == "merchant,total\nMetro,12.34\n"
    assert html_response.status_code == 200
    assert html_response.text == "<!doctype html><h1>Report</h1><script>alert(1)</script>"
    assert "script-src 'none'" in html_response.headers["content-security-policy"]
    assert htm_response.status_code == 200
    assert [response.status_code for response in rejected_responses] == [400, 400, 400, 400, 400, 400, 400]


def test_html_stylesheets_maps_snapshot_links_to_local_assets(tmp_path: Path) -> None:
    project = tmp_path / "project"
    snapshot = project / "ai_docs" / "snapshots"
    write(
        snapshot / "page.html",
        '<!doctype html><html><head>'
        '<link rel="stylesheet" href="/media/css/bootstrap.css">'
        '<link rel="stylesheet" href="https://cdn.example/remote.css">'
        "</head><body>hi</body></html>",
    )
    write(snapshot / "assets" / "style-001.css", "body{color:red}")
    write(snapshot / "assets" / "style-002.css", "body{color:blue}")
    index = [
        {"href": "/media/css/bootstrap.css", "local_path": "assets/style-001.css", "status": "downloaded"},
        {"href": "https://cdn.example/remote.css", "local_path": "assets/style-002.css", "status": "downloaded"},
        {"href": "/media/css/failed.css", "local_path": "assets/missing.css", "status": "failed"},
        {"href": "/media/logo.png", "local_path": "assets/logo.png", "status": "downloaded"},
    ]
    # The capture tool writes a UTF-8 BOM; the endpoint must tolerate it.
    (snapshot / "stylesheets.index.json").write_text("﻿" + json.dumps(index), encoding="utf-8")
    write(project / "ai_docs" / "reads" / "plain.md", "# Plain\n")
    client = TestClient(main.app)

    vault_id = client.post("/api/scan", json={"path": str(project)}).json()["vault_id"]
    mapped = client.get("/api/html-stylesheets", params={"path": "snapshots/page.html", "vault_id": vault_id})
    no_sidecar = client.get("/api/html-stylesheets", params={"path": "reads/plain.md", "vault_id": vault_id})
    css = client.get("/api/assets", params={"path": "snapshots/assets/style-001.css", "vault_id": vault_id})

    assert mapped.status_code == 200
    # Only downloaded .css entries, in index order; failed status + non-css excluded.
    assert mapped.json()["stylesheets"] == [
        {"href": "/media/css/bootstrap.css", "local_path": "assets/style-001.css"},
        {"href": "https://cdn.example/remote.css", "local_path": "assets/style-002.css"},
    ]
    # The mapped local asset is then fetchable through /api/assets.
    assert css.status_code == 200 and css.text == "body{color:red}"
    # A document without a sidecar returns an empty map (not an error).
    assert no_sidecar.status_code == 200
    assert no_sidecar.json()["stylesheets"] == []


def test_reader_endpoints_require_valid_vault_id(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "note.md", "# Note")
    client = TestClient(main.app)

    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]

    missing_response = client.get("/api/read", params={"path": "reads/note.md"})
    invalid_response = client.get("/api/read", params={"path": "reads/note.md", "vault_id": "not-valid"})
    read_response = client.get("/api/read", params={"path": "reads/note.md", "vault_id": vault_id})

    assert missing_response.status_code == 422
    assert invalid_response.status_code == 400
    assert read_response.status_code == 200
    assert read_response.json()["path"] == "reads/note.md"
