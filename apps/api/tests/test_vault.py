from __future__ import annotations

import os
from pathlib import Path

import pytest

from apps.api.docs_workbench_api.vault import Vault, VaultError, normalize_input_path, resolve_ai_docs_root, scan_cached, scan_fingerprint


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def write_bytes(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "review.md", "# Review\n\nhello")
    write(project / "ai_docs" / "codex_reads" / "review.md", "# Review\n\n[[note]]")
    write(project / "ai_docs" / "notes" / "plain.txt", "first line\nsecond line")
    write(project / "outside.md", "# ignored")
    return project


def test_resolves_project_folder_to_ai_docs(tmp_path: Path) -> None:
    project = make_project(tmp_path)

    assert resolve_ai_docs_root(project) == project / "ai_docs"


def test_resolves_project_folder_to_selected_docs_root_when_ai_docs_not_preferred(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "README.md", "# Project docs\n")

    assert resolve_ai_docs_root(project, prefer_ai_docs=False) == project


def test_resolves_ai_docs_folder_directly(tmp_path: Path) -> None:
    project = make_project(tmp_path)

    assert resolve_ai_docs_root(project / "ai_docs") == project / "ai_docs"


def test_resolves_plain_docs_folder_without_ai_docs(tmp_path: Path) -> None:
    folder = tmp_path / "plain-docs"
    write(folder / "00-README.md", "# Plain docs\n")

    assert resolve_ai_docs_root(folder) == folder


def test_ignored_developer_folders_do_not_make_folder_scannable(tmp_path: Path) -> None:
    folder = tmp_path / "project"
    write(folder / "node_modules" / "package" / "README.md", "# Dependency docs\n")
    write(folder / ".venv" / "README.md", "# Virtualenv docs\n")

    with pytest.raises(VaultError):
        resolve_ai_docs_root(folder, prefer_ai_docs=False)


def test_normalizes_wsl_unc_paths() -> None:
    expected_project = (
        "//wsl.localhost/Ubuntu/home/ejanton/personal/projects/finance-suite"
        if os.name == "nt"
        else "/home/ejanton/personal/projects/finance-suite"
    )
    expected_ai_docs = (
        "//wsl$/Ubuntu/home/ejanton/personal/projects/finance-suite/ai_docs"
        if os.name == "nt"
        else "/home/ejanton/personal/projects/finance-suite/ai_docs"
    )

    assert (
        normalize_input_path(r"\\wsl.localhost\Ubuntu\home\ejanton\personal\projects\finance-suite")
        == expected_project
    )
    assert (
        normalize_input_path(r"\\wsl$\Ubuntu\home\ejanton\personal\projects\finance-suite\ai_docs")
        == expected_ai_docs
    )


def test_normalizes_windows_drive_paths_for_current_runtime() -> None:
    expected = (
        "C:/Users/Ezio/Documents/Monthly Personal Finance Tracking"
        if os.name == "nt"
        else "/mnt/c/Users/Ezio/Documents/Monthly Personal Finance Tracking"
    )

    assert normalize_input_path(r"C:\Users\Ezio\Documents\Monthly Personal Finance Tracking") == expected
    assert normalize_input_path("C:/Users/Ezio/Documents/Monthly Personal Finance Tracking") == expected


def test_normalizes_windows_file_urls_for_current_runtime() -> None:
    expected = (
        "C:/Users/Ezio/Documents/Monthly Personal Finance Tracking/ai_docs"
        if os.name == "nt"
        else "/mnt/c/Users/Ezio/Documents/Monthly Personal Finance Tracking/ai_docs"
    )

    assert normalize_input_path("file:///C:/Users/Ezio/Documents/Monthly%20Personal%20Finance%20Tracking/ai_docs") == expected


def test_rejects_folder_without_ai_docs_or_documents(tmp_path: Path) -> None:
    folder = tmp_path / "empty"
    folder.mkdir()

    with pytest.raises(VaultError):
        resolve_ai_docs_root(folder)


def test_scan_reads_supported_files_only_inside_ai_docs(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "assets" / "diagram.png", b"png")
    write(project / "ai_docs" / "reads" / "assets" / "site.css", "body { color: black; }")
    write(project / "ai_docs" / "node_modules" / "ignored.md", "# Ignored")
    write(project / "ai_docs" / ".venv" / "ignored.md", "# Ignored")
    vault = Vault.from_input(project)

    result = vault.scan()

    assert sorted(document.path for document in result.documents) == [
        "codex_reads/review.md",
        "notes/plain.txt",
        "reads/review.md",
    ]
    assert {document.extension for document in result.documents} == {".md", ".txt"}
    assert [asset.path for asset in result.assets] == [
        "reads/assets/diagram.png",
        "reads/assets/site.css",
    ]


def test_scan_includes_view_only_documents_with_metadata_only_renderers(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    write_bytes(project / "ai_docs" / "reads" / "notes.docx", b"docx-bytes")
    write_bytes(project / "ai_docs" / "reads" / "budget.xlsx", b"xlsx-bytes")
    write(project / "ai_docs" / "reads" / "export.csv", "merchant,total\nMetro,12.34\n")
    write(project / "ai_docs" / "reads" / "report.html", "<!doctype html><title>Report</title><h1>Report</h1>")
    write(project / "ai_docs" / "reads" / "summary.htm", "<!doctype html><title>Summary</title>")
    vault = Vault.from_input(project)

    result = vault.scan()
    renderers = {document.path: document.renderer for document in result.documents}
    pdf = vault.read("reads/brief.pdf")
    html = vault.read("reads/report.html")

    assert renderers["reads/brief.pdf"] == "pdf"
    assert renderers["reads/notes.docx"] == "docx"
    assert renderers["reads/budget.xlsx"] == "spreadsheet"
    assert renderers["reads/export.csv"] == "spreadsheet"
    assert renderers["reads/report.html"] == "html"
    assert renderers["reads/summary.htm"] == "html"
    assert pdf.content == ""
    assert pdf.frontmatter == ""
    assert pdf.has_obsidian is False
    assert pdf.headings == []
    assert pdf.line_count == 0
    assert html.content == ""
    assert html.frontmatter == ""
    assert html.has_obsidian is False
    assert html.headings == []
    assert html.line_count == 0


def test_scan_result_reuses_cache_for_unchanged_tree(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    scan_cached.cache_clear()

    vault.scan()
    first_info = scan_cached.cache_info()
    vault.scan()
    second_info = scan_cached.cache_info()

    assert second_info.hits == first_info.hits + 1


def test_scan_cache_invalidates_when_file_metadata_changes(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    target = project / "ai_docs" / "reads" / "review.md"
    vault = Vault.from_input(project)
    first = vault.scan()
    first_heading = next(document.headings[0].title for document in first.documents if document.path == "reads/review.md")

    write(target, "# Changed Review\n\nhello changed")
    status = target.stat()
    os.utime(target, ns=(status.st_atime_ns, status.st_mtime_ns + 1_000_000_000))
    second = vault.scan()
    second_heading = next(document.headings[0].title for document in second.documents if document.path == "reads/review.md")

    assert first_heading == "Review"
    assert second_heading == "Changed Review"


def test_asset_path_allows_images_and_rejects_documents_or_traversal(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "assets" / "diagram.png", b"png")
    write(project / "ai_docs" / "reads" / "assets" / "site.css", "body { color: black; }")
    vault = Vault.from_input(project)

    assert vault.asset_path("reads/assets/diagram.png") == project / "ai_docs" / "reads" / "assets" / "diagram.png"
    assert vault.asset_path("reads/assets/site.css") == project / "ai_docs" / "reads" / "assets" / "site.css"
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.asset_path("reads/review.md")
    with pytest.raises(VaultError):
        vault.asset_path("../outside.png")


def test_document_file_path_allows_view_only_and_rejects_other_formats_or_traversal(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    write(project / "ai_docs" / "reads" / "report.html", "<!doctype html><h1>Report</h1>")
    write(project / "ai_docs" / "reads" / "summary.htm", "<!doctype html><h1>Summary</h1>")
    write(project / "ai_docs" / "reads" / "assets" / "site.css", "body { color: black; }")
    write_bytes(project / "ai_docs" / "reads" / "legacy.doc", b"doc")
    write_bytes(project / "ai_docs" / "reads" / "slides.pptx", b"pptx")
    write_bytes(project / "ai_docs" / "reads" / "assets" / "diagram.png", b"png")
    vault = Vault.from_input(project)

    assert vault.document_file_path("reads/brief.pdf") == project / "ai_docs" / "reads" / "brief.pdf"
    assert vault.document_file_path("reads/report.html") == project / "ai_docs" / "reads" / "report.html"
    assert vault.document_file_path("reads/summary.htm") == project / "ai_docs" / "reads" / "summary.htm"
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.document_file_path("reads/review.md")
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.document_file_path("reads/assets/diagram.png")
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.document_file_path("reads/assets/site.css")
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.document_file_path("reads/legacy.doc")
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.document_file_path("reads/slides.pptx")
    with pytest.raises(VaultError):
        vault.document_file_path("../brief.pdf")


def test_renderer_detection_is_gated_by_format_and_obsidian_syntax(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    normal = vault.read("reads/review.md")
    obsidian = vault.read("codex_reads/review.md")
    text = vault.read("notes/plain.txt")

    assert normal.renderer == "markdown"
    assert normal.has_obsidian is False
    assert obsidian.renderer == "obsidian"
    assert obsidian.has_obsidian is True
    assert text.renderer == "text"
    assert text.has_obsidian is False


def test_markdown_anchor_links_do_not_trigger_obsidian_renderer(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "anchor-links.md",
        "# Anchor Links\n\n"
        "[same-page](#anchor-links)\n"
        "[reference][section]\n\n"
        "[section]: #anchor-links\n",
    )
    vault = Vault.from_input(project)

    result = vault.read("reads/anchor-links.md")

    assert result.renderer == "markdown"
    assert result.has_obsidian is False


def test_markdown_tags_still_trigger_obsidian_renderer(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "tagged.md", "# Tagged\n\nRelated to #docs/workbench.\n")
    vault = Vault.from_input(project)

    result = vault.read("reads/tagged.md")

    assert result.renderer == "obsidian"
    assert result.has_obsidian is True


def test_markdown_frontmatter_is_metadata_not_body_content(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "metadata.md",
        "---\ntitle: Parser Notes\ntags:\n  - docs\n---\n# Body Heading\n\nVisible body",
    )
    vault = Vault.from_input(project)

    result = vault.read("reads/metadata.md")

    assert result.frontmatter == "title: Parser Notes\ntags:\n  - docs"
    assert result.content == "# Body Heading\n\nVisible body"
    assert result.headings[0].title == "Body Heading"
    assert result.headings[0].line == 6
    assert result.line_count == 8


def test_markdown_frontmatter_parses_with_leading_utf8_bom(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(
        project / "ai_docs" / "reads" / "bom.md",
        b"\xef\xbb\xbf---\ntitle: BOM Title\n---\n# Body Heading\n\nVisible body",
    )
    vault = Vault.from_input(project)

    result = vault.read("reads/bom.md")

    assert result.frontmatter == "title: BOM Title"
    assert result.content == "# Body Heading\n\nVisible body"
    assert "﻿" not in result.content
    assert (result.display_title, result.title_source) == ("BOM Title", "frontmatter.title")


def test_document_display_title_uses_metadata_heading_then_filename(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "sidebar.md",
        "---\nsidebar_label: Side Label\ntitle: Full Title\npagination_label: Page Label\n---\n# Body Heading\n",
    )
    write(project / "ai_docs" / "reads" / "frontmatter-title.md", "---\ntitle: Frontmatter Title\n---\n# Body Heading\n")
    write(project / "ai_docs" / "reads" / "pagination.md", "---\npagination_label: Pager Label\n---\n# Body Heading\n")
    write(project / "ai_docs" / "reads" / "heading.md", "# Heading Label\n\nBody")
    write(project / "ai_docs" / "reads" / "local-rag-docling-rapidocr-strategy.md", "Body only")
    write(project / "ai_docs" / "reads" / "2026-05-15-reader-highlight-readability-case-study.md", "Body only")
    write(project / "ai_docs" / "reads" / "001-api_json-uiCase.md", "Body only")
    vault = Vault.from_input(project)

    documents = {document.path: document for document in vault.scan().documents}

    assert (documents["reads/sidebar.md"].display_title, documents["reads/sidebar.md"].title_source) == (
        "Side Label",
        "frontmatter.sidebar_label",
    )
    assert (documents["reads/frontmatter-title.md"].display_title, documents["reads/frontmatter-title.md"].title_source) == (
        "Frontmatter Title",
        "frontmatter.title",
    )
    assert (documents["reads/pagination.md"].display_title, documents["reads/pagination.md"].title_source) == (
        "Pager Label",
        "frontmatter.pagination_label",
    )
    assert (documents["reads/heading.md"].display_title, documents["reads/heading.md"].title_source) == (
        "Heading Label",
        "heading",
    )
    assert documents["reads/local-rag-docling-rapidocr-strategy.md"].display_title == "Local RAG Docling RapidOCR Strategy"
    assert (
        documents["reads/2026-05-15-reader-highlight-readability-case-study.md"].display_title
        == "Reader Highlight Readability Case Study"
    )
    assert (documents["reads/001-api_json-uiCase.md"].display_title, documents["reads/001-api_json-uiCase.md"].title_source) == (
        "API JSON UI Case",
        "filename",
    )

    result = vault.read("reads/sidebar.md")
    assert result.display_title == documents["reads/sidebar.md"].display_title
    assert result.title_source == documents["reads/sidebar.md"].title_source


def test_document_display_title_does_not_change_raw_identity(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "2026-05-15-reader-highlight-readability-case-study.md", "Body only")
    vault = Vault.from_input(project)

    document = next(
        document
        for document in vault.scan().documents
        if document.path == "reads/2026-05-15-reader-highlight-readability-case-study.md"
    )

    assert document.name == "2026-05-15-reader-highlight-readability-case-study.md"
    assert document.path == "reads/2026-05-15-reader-highlight-readability-case-study.md"
    assert document.display_title == "Reader Highlight Readability Case Study"
    assert vault.read(document.path).name == document.name


def test_docusaurus_pagination_frontmatter_is_exposed(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "intro.md",
        "---\npagination_label: Start here\npagination_next: setup\npagination_prev: null\n---\n# Intro\n",
    )
    vault = Vault.from_input(project)

    summary = next(document for document in vault.scan().documents if document.path == "reads/intro.md")
    result = vault.read("reads/intro.md")

    assert summary.pagination is not None
    assert summary.pagination.label == "Start here"
    assert summary.pagination.next == "setup"
    assert summary.pagination.previous_disabled is True
    assert result.pagination == summary.pagination


def test_markdown_parser_ignores_fenced_headings_and_obsidian_syntax(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "fenced.md",
        "# Real\n\n```md\n# Not a Heading\n[[not-a-link]]\n```\n\nPlain body",
    )
    vault = Vault.from_input(project)

    result = vault.read("reads/fenced.md")

    assert result.renderer == "markdown"
    assert result.has_obsidian is False
    assert [heading.title for heading in result.headings] == ["Real"]


def test_markdown_parser_respects_fence_widths(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(
        project / "ai_docs" / "reads" / "nested-fences.md",
        "# Real\n\n````md\n```md\n# Still Not a Heading\n```\n````\n\n# After\n",
    )
    vault = Vault.from_input(project)

    result = vault.read("reads/nested-fences.md")

    assert [heading.title for heading in result.headings] == ["Real", "After"]


def test_path_traversal_is_rejected(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError):
        vault.read("../outside.md")


def test_compare_siblings_matches_same_filename_in_sibling_folders_only(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "nested" / "deep" / "review.md", "# Not a sibling")
    vault = Vault.from_input(project)

    result = vault.compare_siblings("reads/review.md")

    assert [pane.path for pane in result.panes] == [
        "reads/review.md",
        "codex_reads/review.md",
    ]
    assert [(item.source, item.expected_name) for item in result.missing] == [("notes", "review.md")]
    assert result.sync_scroll is True
    assert result.max_panes == 3
    assert result.eligible_count == 2


def test_compare_siblings_applies_requested_pane_limit(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "claude_reads" / "review.md", "# Review\n\nClaude")
    write(project / "ai_docs" / "gemini_reads" / "review.md", "# Review\n\nGemini")
    vault = Vault.from_input(project)

    result = vault.compare_siblings("reads/review.md", max_panes=2)

    assert [pane.path for pane in result.panes] == [
        "reads/review.md",
        "claude_reads/review.md",
    ]
    assert result.max_panes == 2
    assert result.eligible_count == 4


def test_compare_siblings_rejects_files_without_same_named_sibling(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="No sibling folder contains the same file name"):
        vault.compare_siblings("notes/plain.txt")


def test_compare_rejects_view_only_documents(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    write_bytes(project / "ai_docs" / "codex_reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.compare_siblings("reads/brief.pdf")
    with pytest.raises(VaultError, match="Unsupported file type"):
        vault.compare_selected(["reads/brief.pdf", "codex_reads/brief.pdf"])


def test_compare_selected_allows_chosen_same_name_sibling_files(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    result = vault.compare_selected(["codex_reads/review.md", "reads/review.md"], mode="headings")

    assert [pane.path for pane in result.panes] == ["codex_reads/review.md", "reads/review.md"]
    assert result.mode == "headings"
    assert result.name == "review.md"
    assert "Heading" in result.content
    assert "codex_reads/review.md" in result.content


def test_search_omits_view_only_documents(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "export.csv", "merchant,total\nview-only-needle,12.34\n")
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"view-only-needle")
    write(project / "ai_docs" / "reads" / "report.html", "<!doctype html><h1>view-only-needle</h1>")
    vault = Vault.from_input(project)

    assert vault.search("view-only-needle") == []


def test_search_returns_ranked_result_payloads(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "title.md", "---\ntitle: Worker Manual\n---\n# Intro\n\nNo body hit")
    write(project / "ai_docs" / "reads" / "heading.md", "# Worker Setup\n\nNo body hit")
    write(project / "ai_docs" / "reads" / "body.md", "# Notes\n\nThe worker process handles search payloads.")
    vault = Vault.from_input(project)

    results = vault.search("worker")

    first_three = results[:3]
    assert [match.match_kind for match in first_three] == ["title", "heading", "body"]
    assert first_three[0].path == "reads/title.md"
    assert first_three[0].score > first_three[1].score > first_three[2].score
    assert first_three[0].snippet == "Worker Manual"
    assert first_three[0].highlights[0].start == 0
    assert first_three[0].highlights[0].end == len("worker")
    assert first_three[1].heading == "Worker Setup"
    assert first_three[1].heading_slug == "worker-setup"
    assert first_three[1].heading_line == 1
    # body.md's body row appears somewhere in results (bm25 ordering within body matches varies)
    body_md_results = [m for m in results if m.path == "reads/body.md"]
    assert any(m.text == "The worker process handles search payloads." for m in body_md_results)


def test_search_snippet_highlights_are_relative_to_snippet(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    long_prefix = "alpha " * 40
    write(project / "ai_docs" / "reads" / "long.md", f"# Notes\n\n{long_prefix}needle inside a long line")
    vault = Vault.from_input(project)

    [result] = [match for match in vault.search("needle") if match.path == "reads/long.md"]

    assert result.match_kind == "body"
    assert result.snippet.startswith("...")
    assert "needle" in result.snippet
    highlighted = result.snippet[result.highlights[0].start:result.highlights[0].end]
    assert highlighted.lower() == "needle"


def test_search_rejects_blank_query(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="Search query is required"):
        vault.search("  ")


def test_search_page_returns_total_and_sliced_matches(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "a.md", "# A\n\nand one\nand two\nand three\n")
    write(project / "ai_docs" / "reads" / "b.md", "# B\n\nand four\nand five\n")
    vault = Vault.from_input(project)

    page = vault.search_page("and", limit=2, offset=1)

    assert page.total == 5
    assert page.limit == 2
    assert page.offset == 1
    assert [(match.path, match.line) for match in page.items] == [("reads/a.md", 4), ("reads/a.md", 5)]


def test_search_page_can_scope_to_document(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "a.md", "# A\n\nand one\n")
    write(project / "ai_docs" / "reads" / "b.md", "# B\n\nand two\n")
    vault = Vault.from_input(project)

    page = vault.search_page("and", limit=10, offset=0, scope_path="reads/b.md")

    assert page.total == 1
    assert [match.path for match in page.items] == ["reads/b.md"]


def test_search_index_incremental_update(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    assert vault.search("refresh-needle") == []

    write(project / "ai_docs" / "reads" / "new.md", "# New\n\nrefresh-needle")
    vault2 = Vault.from_input(project)
    assert [m.path for m in vault2.search("refresh-needle")] == ["reads/new.md"]

    (project / "ai_docs" / "reads" / "new.md").write_text("# New\n\nno match here", encoding="utf-8")
    vault3 = Vault.from_input(project)
    assert vault3.search("refresh-needle") == []

    write(project / "ai_docs" / "reads" / "new.md", "# New\n\nrefresh-needle")
    vault4 = Vault.from_input(project)
    assert [m.path for m in vault4.search("refresh-needle")] == ["reads/new.md"]

    (project / "ai_docs" / "reads" / "new.md").unlink()
    vault5 = Vault.from_input(project)
    assert vault5.search("refresh-needle") == []


def test_compare_selected_allows_different_file_names(tmp_path: Path) -> None:
    # Basket compare (P-d / D3): explicitly chosen files compare as-is, even with
    # different names or in the same folder — the old same-name gate is gone.
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    result = vault.compare_selected(["reads/review.md", "notes/plain.txt"])

    assert [pane.path for pane in result.panes] == ["reads/review.md", "notes/plain.txt"]
    assert result.name == "review.md"


def test_compare_selected_allows_non_sibling_folders(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "nested" / "deep" / "review.md", "# Nested")
    vault = Vault.from_input(project)

    result = vault.compare_selected(["reads/review.md", "nested/deep/review.md"])

    assert [pane.path for pane in result.panes] == ["reads/review.md", "nested/deep/review.md"]


def test_compare_selected_rejects_duplicate_and_too_few(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="distinct files"):
        vault.compare_selected(["reads/review.md", "reads/review.md"])
    with pytest.raises(VaultError, match="at least two"):
        vault.compare_selected(["reads/review.md"])


def test_compare_selected_diff_and_tables_modes(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "table.md", "| A |\n|---|\n| one |\n")
    write(project / "ai_docs" / "codex_reads" / "table.md", "| A |\n|---|\n| two |\n")
    vault = Vault.from_input(project)

    diff = vault.compare_selected(["reads/table.md", "codex_reads/table.md"], mode="diff")
    tables = vault.compare_selected(["reads/table.md", "codex_reads/table.md"], mode="tables")

    assert "--- reads/table.md" in diff.content
    assert "+++ codex_reads/table.md" in diff.content
    assert "# Tables: reads/table.md" in tables.content
    assert "| one |" in tables.content


def test_compare_siblings_keeps_frontmatter_separate(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "reads" / "notes.md", "---\ntitle: Human\n---\n# Body")
    write(project / "ai_docs" / "codex_reads" / "notes.md", "---\ntitle: Codex\n---\n# Body")
    vault = Vault.from_input(project)

    result = vault.compare_siblings("reads/notes.md")

    assert [pane.frontmatter for pane in result.panes] == ["title: Human", "title: Codex"]
    assert [pane.content for pane in result.panes] == ["# Body", "# Body"]
