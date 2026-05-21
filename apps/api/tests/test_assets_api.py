from __future__ import annotations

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


def test_read_endpoint_returns_backend_rendered_markdown_preview(tmp_path: Path) -> None:
    project = tmp_path / "project"
    write(
        project / "ai_docs" / "reads" / "note.md",
        "# Note\n\n[Other](other.md)\n\n![Diagram](diagram.png)\n",
    )
    write(project / "ai_docs" / "reads" / "other.md", "# Other")
    write_bytes(project / "ai_docs" / "reads" / "diagram.png", b"image-bytes")
    client = TestClient(main.app)

    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]
    read_response = client.get("/api/read", params={"path": "reads/note.md", "vault_id": vault_id})
    body = read_response.json()

    assert read_response.status_code == 200
    assert body["rendered_html_source"] == "backend-render"
    assert body["rendered_html_context_key"]
    assert 'id="heading-1-note"' in body["rendered_html"]
    assert 'data-doc-path="reads/other.md"' in body["rendered_html"]
    assert "path=reads%2Fdiagram.png" in body["rendered_html"]
    assert "read_rendered_html_render" in read_response.headers["server-timing"]
