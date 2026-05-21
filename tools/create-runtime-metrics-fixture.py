#!/usr/bin/env python3
from __future__ import annotations

import argparse
import base64
import json
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path


MARKER = ".docs-workbench-runtime-fixture"


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.strip() + "\n", encoding="utf-8")


def write_binary(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def xml_escape(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def pdf_escape(value: str) -> str:
    return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def write_pdf(path: Path, page_count: int = 10) -> None:
    objects: list[bytes] = []
    kids = " ".join(f"{4 + index * 2} 0 R" for index in range(page_count))
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {page_count} >>".encode("ascii"))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    for index in range(page_count):
        page_id = 4 + index * 2
        content_id = page_id + 1
        label = pdf_escape(f"Docs Workbench runtime metrics PDF page {index + 1}")
        stream = f"BT /F1 18 Tf 72 720 Td ({label}) Tj ET\n".encode("ascii")
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>"
            ).encode("ascii")
        )
        objects.append(b"<< /Length " + str(len(stream)).encode("ascii") + b" >>\nstream\n" + stream + b"endstream")

    payload = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for object_id, body in enumerate(objects, start=1):
        offsets.append(len(payload))
        payload.extend(f"{object_id} 0 obj\n".encode("ascii"))
        payload.extend(body)
        payload.extend(b"\nendobj\n")
    xref_at = len(payload)
    payload.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    payload.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        payload.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    payload.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_at}\n%%EOF\n"
        ).encode("ascii")
    )
    write_binary(path, bytes(payload))


def write_docx(path: Path) -> None:
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "[Content_Types].xml",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>""",
        )
        archive.writestr(
            "_rels/.rels",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>""",
        )
        archive.writestr(
            "word/document.xml",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Docs Workbench runtime metrics DOCX</w:t></w:r></w:p>
    <w:p><w:r><w:t>This generated document exercises the Word view-only reader path.</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>""",
        )


def worksheet_xml(rows: list[list[str | int]]) -> str:
    row_xml = []
    for row_index, row in enumerate(rows, start=1):
        cells = []
        for column_index, value in enumerate(row):
            column = chr(ord("A") + column_index)
            cells.append(
                f'<c r="{column}{row_index}" t="inlineStr"><is><t>{xml_escape(str(value))}</t></is></c>'
            )
        row_xml.append(f'<row r="{row_index}">{"".join(cells)}</row>')
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(row_xml)}</sheetData>'
        "</worksheet>"
    )


def write_xlsx(path: Path) -> None:
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "[Content_Types].xml",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>""",
        )
        archive.writestr(
            "_rels/.rels",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>""",
        )
        archive.writestr(
            "xl/_rels/workbook.xml.rels",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>""",
        )
        archive.writestr(
            "xl/workbook.xml",
            """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Data" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>""",
        )
        archive.writestr("xl/worksheets/sheet1.xml", worksheet_xml([["Metric", "Value"], ["Rows", 3], ["runtime-marker", 1]]))
        archive.writestr("xl/worksheets/sheet2.xml", worksheet_xml([["Item", "Amount"], ["Alpha", 42], ["Beta", 84]]))


def write_fixture(root: Path) -> None:
    if root.exists():
        if not (root / MARKER).exists():
            raise SystemExit(f"Refusing to overwrite non-fixture directory: {root}")
        shutil.rmtree(root)
    root.mkdir(parents=True)
    write_text(root / MARKER, "Generated by tools/create-runtime-metrics-fixture.py")

    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII="
    )
    write_binary(root / "assets" / "sample.png", png)
    write_pdf(root / "view-only" / "sample-10-page.pdf")
    write_docx(root / "view-only" / "sample-word.docx")
    write_xlsx(root / "view-only" / "sample-workbook.xlsx")

    write_text(
        root / "guides" / "markdown-with-image.md",
        """
---
title: Runtime Metrics Markdown
---

# Runtime Metrics Markdown

This Markdown file contains the runtime-marker search phrase and an image.

![Tiny sample image](../assets/sample.png)

## Reader Timing

Open this file first for cold reader timing, then reopen it for warm-cache timing.
""",
    )
    write_text(
        root / "base" / "review.md",
        """
# Runtime Review

The base document includes runtime-marker language for search and compare timing.

| Area | State |
|---|---|
| Reader | Base |
| Compare | Ready |
""",
    )
    write_text(
        root / "codex" / "review.md",
        """
# Runtime Review

The comparison document includes runtime-marker language with a deliberate wording change.

| Area | State |
|---|---|
| Reader | Candidate |
| Compare | Ready |
""",
    )
    write_text(
        root / "README.md",
        """
# Docs Workbench Runtime Fixture

Synthetic mixed-format fixture for local runtime metric capture.
""",
    )

    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    session = {
        "session_schema": "airead.session.v1",
        "id": "runtime-fixture-session",
        "title": "Runtime fixture Ask session",
        "scope": "reader",
        "paths": ["guides/markdown-with-image.md"],
        "created_at": now,
        "updated_at": now,
        "message_count": 2,
        "messages": [
            {
                "id": "runtime-user",
                "role": "user",
                "text": "What should this fixture measure?",
                "created_at": now,
            },
            {
                "id": "runtime-assistant",
                "role": "assistant",
                "agent": "codex",
                "text": "It measures reader, search, compare, and view-only runtime paths.",
                "detail": "",
                "created_at": now,
                "included_paths": ["guides/markdown-with-image.md"],
                "current_section": "Reader Timing",
                "exit_code": 0,
                "duration_ms": 12,
            },
        ],
    }
    write_text(root / ".airead" / "sessions" / f"{session['id']}.json", json.dumps(session, indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a synthetic mixed-format runtime metrics vault.")
    parser.add_argument("target", nargs="?", default="/tmp/docs-workbench-runtime-vault")
    args = parser.parse_args()
    root = Path(args.target).expanduser().resolve()
    write_fixture(root)
    print(root)


if __name__ == "__main__":
    main()
