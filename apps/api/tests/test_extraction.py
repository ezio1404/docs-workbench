"""Extraction lane (BE Phase A-4/A-5).

Covers the sidecar cache (key includes mtime/size so an edit invalidates it),
the process-isolated JobManager end states (succeeded / mixed-failure /
cancelled), and the HTTP surface (submit -> status -> cache -> SSE smoke).
"""
from __future__ import annotations

import time
from pathlib import Path

from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api.extraction.cache import cache_get, cache_put
from apps.api.docs_workbench_api.extraction.jobs import JobLedger, JobManager
from apps.api.docs_workbench_api.extraction.parsers import PassthroughParser

TERMINAL = {"succeeded", "failed", "cancelled"}


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def wait_terminal(ledger: JobLedger, job_id: str, timeout: float = 15.0) -> dict:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        snap = ledger.snapshot(job_id)
        if snap and snap["status"] in TERMINAL:
            return snap
        time.sleep(0.02)
    raise AssertionError(f"job {job_id} never finished: {ledger.snapshot(job_id)}")


# --- A-4 sidecar cache ---

def test_cache_miss_then_hit_then_invalidated_by_edit(tmp_path: Path) -> None:
    root = tmp_path / "vault"
    write(root / "note.md", "# One\n\nhello\n")
    parser = PassthroughParser()

    assert cache_get(root, "note.md", parser) is None  # cold miss
    put = cache_put(root, "note.md", parser, parser.extract(root / "note.md"))
    hit = cache_get(root, "note.md", parser)
    assert hit is not None
    assert hit.key == put.key
    assert hit.markdown == "# One\n\nhello\n"
    assert hit.parser_version == parser.version

    # Editing the source changes (mtime, size) -> key changes -> miss again.
    time.sleep(0.01)
    write(root / "note.md", "# One\n\nhello there, more text\n")
    assert cache_get(root, "note.md", parser) is None


# --- A-5 job control plane ---

def test_job_succeeds_and_writes_cache(tmp_path: Path) -> None:
    root = tmp_path / "vault"
    write(root / "a.md", "alpha\n")
    write(root / "b.txt", "beta\n")
    manager = JobManager(max_workers=2)
    try:
        job_id = manager.submit(root, ["a.md", "b.txt"])
        snap = wait_terminal(JobLedger(root), job_id)
    finally:
        manager.shutdown()
    assert snap["status"] == "succeeded"
    assert snap["done"] == 2
    assert snap["failed"] == 0
    assert cache_get(root, "a.md", PassthroughParser()) is not None


def test_job_mixed_failure(tmp_path: Path) -> None:
    root = tmp_path / "vault"
    write(root / "ok.md", "fine\n")
    write(root / "blob.bin", "no parser handles this\n")  # worker raises
    manager = JobManager(max_workers=2)
    try:
        job_id = manager.submit(root, ["ok.md", "blob.bin"])
        snap = wait_terminal(JobLedger(root), job_id)
    finally:
        manager.shutdown()
    assert snap["status"] == "failed"
    assert snap["done"] == 1
    assert snap["failed"] == 1
    statuses = {f["path"]: f["status"] for f in snap["files"]}
    assert statuses["ok.md"] == "succeeded"
    assert statuses["blob.bin"] == "failed"


def test_cancel_wins(tmp_path: Path) -> None:
    root = tmp_path / "vault"
    paths = [f"f{i}.md" for i in range(6)]
    for rel in paths:
        write(root / rel, f"content {rel}\n")
    manager = JobManager(max_workers=1)
    try:
        job_id = manager.submit(root, paths)
        cancelled = manager.cancel(root, job_id)
        snap = JobLedger(root).snapshot(job_id)
    finally:
        manager.shutdown()
    assert cancelled is True
    assert snap["status"] == "cancelled"


# --- HTTP surface ---

def scan(client: TestClient, project: Path) -> str:
    resp = client.post("/api/scan", json={"path": str(project), "prefer_ai_docs": False})
    assert resp.status_code == 200, resp.text
    return resp.json()["vault_id"]


def test_extract_endpoint_flow(tmp_path: Path) -> None:
    project = tmp_path / "proj"
    write(project / "doc.md", "# Doc\n\ncontent\n")
    write(project / "other.md", "uncached\n")
    with TestClient(main.app) as client:
        vault_id = scan(client, project)

        submit = client.post("/api/extract", params={"vault_id": vault_id}, json={"paths": ["doc.md"]})
        assert submit.status_code == 200, submit.text
        job_id = submit.json()["job_id"]

        snap: dict = {}
        for _ in range(300):
            snap = client.get(f"/api/jobs/{job_id}", params={"vault_id": vault_id}).json()
            if snap["status"] in TERMINAL:
                break
            time.sleep(0.02)
        assert snap["status"] == "succeeded", snap

        cache = client.get("/api/cache", params={"vault_id": vault_id, "path": "doc.md"})
        assert cache.status_code == 200
        assert cache.json()["markdown"] == "# Doc\n\ncontent\n"
        assert cache.json()["engine"] == "markdown"

        # Unknown job and an un-extracted file both 404.
        assert client.get("/api/jobs/nope", params={"vault_id": vault_id}).status_code == 404
        assert client.get("/api/cache", params={"vault_id": vault_id, "path": "other.md"}).status_code == 404

        # Empty request rejected.
        assert client.post("/api/extract", params={"vault_id": vault_id}, json={"paths": []}).status_code == 400


def test_events_sse_reaches_terminal(tmp_path: Path) -> None:
    project = tmp_path / "proj"
    write(project / "doc.md", "# Doc\n\ncontent\n")
    with TestClient(main.app) as client:
        vault_id = scan(client, project)
        job_id = client.post("/api/extract", params={"vault_id": vault_id}, json={"paths": ["doc.md"]}).json()["job_id"]
        resp = client.get(f"/api/jobs/{job_id}/events", params={"vault_id": vault_id})
        assert resp.status_code == 200
        assert "event: done" in resp.text


# --- A-1 -> B-6: extracted view-only docs enter search + retrieve ---

class _StubPdfParser:
    """Stands in for docling so the index/retrieve seam tests run dep-light."""

    name = "docling"
    version = "test"

    def supports(self, suffix: str) -> bool:
        return suffix == ".pdf"

    def extract(self, path: Path):  # pragma: no cover - cache_put takes a result
        raise NotImplementedError


def _extraction_result(text: str, page: int, confidence: float | None = None):
    from apps.api.docs_workbench_api.extraction.parsers import ExtractionResult

    return ExtractionResult(
        markdown=text,
        blocks=[{"page": page, "label": "text", "text": text}],
        engine="docling",
        confidence=confidence,
    )


def test_extracted_pdf_is_searchable_and_cited_with_page(tmp_path: Path) -> None:
    """Job-driven lane: once a PDF has a fresh A-4 cache entry, its blocks are
    FTS-searchable and /api/retrieve cites them with page + engine filled."""
    project = tmp_path / "vault"
    write(project / "notes" / "context.md", "# Context\n\nMarkdown neighbor.\n")
    (project / "docs").mkdir(parents=True)
    pdf = project / "docs" / "report.pdf"
    pdf.write_bytes(b"%PDF-1.4 fake binary payload")
    cache_put(
        project, "docs/report.pdf", _StubPdfParser(),
        _extraction_result("Zanzibar revenue rose eleven percent.", page=2, confidence=0.97),
    )

    client = TestClient(main.app)
    vault_id = client.post("/api/scan", json={"path": str(project)}).json()["vault_id"]

    resp = client.post(
        "/api/retrieve", params={"vault_id": vault_id},
        json={"query": "zanzibar revenue", "top_k": 5},
    )
    assert resp.status_code == 200
    cites = resp.json()["citations"]
    assert any(
        c["path"] == "docs/report.pdf" and c["page"] == 2 and c["engine"] == "docling"
        and c["confidence"] == 0.97
        for c in cites
    ), f"expected a page-anchored docling citation with confidence, got {cites}"


def test_stale_extraction_cache_drops_pdf_from_index(tmp_path: Path) -> None:
    """Editing the PDF invalidates its cache key, so the old text stops
    surfacing — no stale citations from a superseded extraction."""
    project = tmp_path / "vault"
    write(project / "notes" / "context.md", "# Context\n\nMarkdown neighbor.\n")
    (project / "docs").mkdir(parents=True)
    pdf = project / "docs" / "report.pdf"
    pdf.write_bytes(b"%PDF-1.4 fake binary payload")
    cache_put(
        project, "docs/report.pdf", _StubPdfParser(),
        _extraction_result("Zanzibar revenue rose eleven percent.", page=2),
    )

    client = TestClient(main.app)
    vault_id = client.post("/api/scan", json={"path": str(project)}).json()["vault_id"]
    search = client.get(
        "/api/search", params={"vault_id": vault_id, "q": "zanzibar", "limit": 10}
    ).json()
    assert any(m["path"] == "docs/report.pdf" for m in search["items"])

    time.sleep(0.01)
    pdf.write_bytes(b"%PDF-1.4 fake binary payload, now edited longer")

    search = client.get(
        "/api/search", params={"vault_id": vault_id, "q": "zanzibar", "limit": 10}
    ).json()
    assert not any(m["path"] == "docs/report.pdf" for m in search["items"])


# --- A-1 Docling lane (skips until the [docling] extra is installed) ---

def test_docling_registered_and_extracts_via_cache(tmp_path: Path) -> None:
    """Real Docling extraction through the same registry + A-4 cache the worker
    uses. HTML keeps it binary-free and model-free (no OCR), so it verifies the
    seam — registration, markdown, blocks, version-keyed cache — without a 2GB
    model download. The PDF page-number criterion is the test below."""
    import pytest

    pytest.importorskip("docling")
    from apps.api.docs_workbench_api.extraction.parsers import parser_by_name, parser_for_suffix

    parser = parser_by_name("docling")
    assert parser is not None, "DoclingParser must register once [docling] is installed"
    assert parser_for_suffix(".pdf") is parser

    root = tmp_path / "vault"
    write(root / "page.html", "<h1>Quarterly Report</h1><p>Revenue rose.</p>")
    result = parser.extract(root / "page.html")
    assert result.engine == "docling"
    assert result.markdown.strip()
    assert any("Revenue" in b["text"] for b in result.blocks)

    # A-4 contract: version-keyed, so a cache hit round-trips through docling's version.
    put = cache_put(root, "page.html", parser, result)
    hit = cache_get(root, "page.html", parser)
    assert hit is not None and hit.key == put.key
    assert hit.parser_version == parser.version


def test_docling_pdf_blocks_carry_pages(tmp_path: Path) -> None:
    """Exit criterion from BE-PLAN A-1: a real PDF yields page-numbered blocks.
    Skipped until both docling is installed and a real PDF fixture is dropped at
    tests/fixtures/sample.pdf — kept runnable rather than silently omitted."""
    import pytest

    pytest.importorskip("docling")
    fixture = Path(__file__).parent / "fixtures" / "sample.pdf"
    if not fixture.exists():
        pytest.skip(f"drop a real PDF at {fixture} to run the A-1 page-number check")

    from apps.api.docs_workbench_api.extraction.parsers import parser_by_name

    result = parser_by_name("docling").extract(fixture)
    assert result.markdown.strip()
    assert any(b["page"] is not None for b in result.blocks), "blocks must be page-anchored"


def test_docling_ocr_reads_scanned_pdf_with_confidence(tmp_path: Path) -> None:
    """Exit criterion from BE-PLAN A-2: a scanned (image-only) PDF yields OCR'd
    text plus a doc-level confidence score. Rides docling's bundled rapidocr —
    no [ocr] extra. Slow (~30s: OCR model load + inference)."""
    import pytest

    pytest.importorskip("docling")
    fixture = Path(__file__).parent / "fixtures" / "scanned.pdf"
    if not fixture.exists():
        pytest.skip(f"drop a scanned PDF at {fixture} to run the A-2 OCR check")

    from apps.api.docs_workbench_api.extraction.parsers import parser_by_name

    result = parser_by_name("docling").extract(fixture)
    text = result.markdown.lower()
    assert "invoice" in text and "4711" in text, f"OCR missed the fixture text: {result.markdown!r}"
    assert result.confidence is not None and 0.5 < result.confidence <= 1.0
    assert any(b["page"] == 1 for b in result.blocks)
