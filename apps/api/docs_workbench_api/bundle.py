from __future__ import annotations

"""H-34 Share-bundle export.

POST /api/bundle  →  portable HTML page or zip archive containing:
  - source markdown / text for each requested path
  - inline annotations sidecar (read-only view)
  - sanitized: no script tags, no external resources in the HTML wrapper
"""

import html
import io
import json
import zipfile
from pathlib import Path

from .annotations import annotations_path_for
from .vault import AIREAD_DIR, Vault, VaultError

# Characters that are safe to include in the bundle meta comment
_SAFE_CHARS = frozenset("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_./: ")


def _sanitize_text(text: str) -> str:
    """Escape HTML entities so raw content cannot inject markup."""
    return html.escape(text, quote=False)


def _safe_filename(rel_path: str) -> str:
    """Convert vault-relative path to a safe filename for zip entries."""
    clean = rel_path.replace("\\", "/").lstrip("/")
    # collapse any remaining ..
    parts = []
    for part in clean.split("/"):
        if part in (".", ""):
            continue
        if part == "..":
            if parts:
                parts.pop()
        else:
            parts.append(part)
    return "/".join(parts) if parts else "document"


def _annotation_entries(vault: Vault, rel_path: str) -> list[dict]:
    """Return annotation list for a path; empty list on any error."""
    try:
        sidecar = annotations_path_for(vault, rel_path)
        if not sidecar.exists():
            return []
        data = json.loads(sidecar.read_text(encoding="utf-8"))
        return data.get("annotations", [])
    except (VaultError, OSError, json.JSONDecodeError, ValueError):
        return []


def _html_page(title: str, sections: list[tuple[str, str, list[dict]]]) -> bytes:
    """Build a self-contained HTML page from (path, content, annotations) sections."""
    body_parts: list[str] = []
    for rel_path, content, annotations in sections:
        safe_path = html.escape(rel_path)
        safe_content = _sanitize_text(content)
        body_parts.append(f'<section class="doc" data-path="{safe_path}">')
        body_parts.append(f'<h2 class="doc-path">{safe_path}</h2>')
        body_parts.append(f'<pre class="doc-content">{safe_content}</pre>')
        if annotations:
            body_parts.append('<div class="annotations">')
            for ann in annotations:
                color = html.escape(str(ann.get("color", "")))
                text = html.escape(str(ann.get("text", "")))
                note = html.escape(str(ann.get("note", "")))
                body_parts.append(
                    f'<div class="annotation" data-color="{color}">'
                    f'<span class="ann-text">{text}</span>'
                    + (f'<p class="ann-note">{note}</p>' if note else "")
                    + "</div>"
                )
            body_parts.append("</div>")
        body_parts.append("</section>")

    safe_title = html.escape(title)
    body_html = "\n".join(body_parts)
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';">
<title>{safe_title}</title>
<style>
body{{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#222}}
h1{{font-size:1.4rem;margin-bottom:2rem}}
.doc{{margin-bottom:3rem;border-top:1px solid #ddd;padding-top:1.5rem}}
.doc-path{{font-size:.9rem;color:#666;font-weight:normal;font-family:monospace}}
.doc-content{{white-space:pre-wrap;font-size:.875rem;background:#f8f8f8;padding:1rem;
  border-radius:4px;overflow-x:auto}}
.annotations{{margin-top:1rem;padding:.75rem;background:#fffbe6;border:1px solid #ffe58f;border-radius:4px}}
.annotation{{margin:.5rem 0;font-size:.85rem}}
.ann-text{{background:#fff3cd;padding:0 3px;border-radius:2px}}
.ann-note{{color:#555;margin:.25rem 0 0}}
</style>
</head>
<body>
<h1>{safe_title}</h1>
{body_html}
</body>
</html>"""
    return page.encode("utf-8")


def build_bundle_html(vault: Vault, paths: list[str], title: str = "Bundle") -> bytes:
    """Return a self-contained HTML page for the given vault-relative paths."""
    sections: list[tuple[str, str, list[dict]]] = []
    for rel_path in paths:
        try:
            doc_path = vault.safe_path(rel_path)
            content = doc_path.read_text(encoding="utf-8", errors="replace")
        except (VaultError, OSError):
            content = f"(could not read {rel_path})"
        annotations = _annotation_entries(vault, rel_path)
        sections.append((rel_path, content, annotations))
    return _html_page(title, sections)


def build_bundle_zip(vault: Vault, paths: list[str], title: str = "Bundle") -> bytes:
    """Return a zip archive: one file per path + annotations JSON sidecar + index.html."""
    buf = io.BytesIO()
    sections: list[tuple[str, str, list[dict]]] = []

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for rel_path in paths:
            safe_name = _safe_filename(rel_path)
            try:
                doc_path = vault.safe_path(rel_path)
                content = doc_path.read_bytes()
            except (VaultError, OSError):
                content = f"(could not read {rel_path})".encode()
            zf.writestr(f"sources/{safe_name}", content)

            annotations = _annotation_entries(vault, rel_path)
            if annotations:
                zf.writestr(
                    f"annotations/{safe_name}.annotations.json",
                    json.dumps({"path": rel_path, "annotations": annotations}, indent=2),
                )
            try:
                text = content.decode("utf-8", errors="replace")
            except Exception:
                text = "(binary file)"
            sections.append((rel_path, text, annotations))

        html_bytes = _html_page(title, sections)
        zf.writestr("index.html", html_bytes)
        zf.writestr(
            "bundle-meta.json",
            json.dumps({"title": title, "paths": paths, "vault_root": str(vault.root)}, indent=2),
        )

    return buf.getvalue()
