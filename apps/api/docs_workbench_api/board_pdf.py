"""Board PDF export — HTML print document in, vector PDF out.

The web client builds the document (one element per page, sized with CSS
`@page` rules, each page an SVG from tldraw's exporter) and also uses it for
the browser-print fallback. Here headless Chromium's own `--print-to-pdf`
prints it: no CDP session, no new dependency. Mixed page sizes (A4 portrait +
landscape + phone) come out as one PDF with per-page MediaBoxes.

The HTML is untrusted input. It is rendered from a file:// temp copy, so a
Content-Security-Policy is injected first (no scripts, no network or file
loads: only inline styles and data: fonts/images, which is all tldraw's SVG
export emits), and meta refreshes are refused (navigation isn't covered by
CSP, and a refresh to another file:// URL would print that file).
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

MAX_HTML_CHARS = 50 * 1024 * 1024
TIMEOUT_S = 120
_CSP = (
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '
    "style-src 'unsafe-inline'; img-src data: blob:; font-src data:\">"
)
_HEAD_RE = re.compile(r"<head(\s[^>]*)?>", re.IGNORECASE)
_REFRESH_RE = re.compile(r"http-equiv\s*=\s*[\"']?\s*refresh", re.IGNORECASE)


class PdfUnavailable(Exception):
    """No Chromium found (HTTP 503: the client falls back to browser print)."""


class PdfRejected(ValueError):
    """The document is malformed or not allowed (HTTP 400)."""


def find_chrome() -> str | None:
    """$DOCS_WORKBENCH_CHROME, a Chromium on PATH, or Playwright's headless shell."""
    if configured := os.environ.get("DOCS_WORKBENCH_CHROME"):
        return configured
    for name in ("chrome-headless-shell", "chromium", "chromium-browser", "google-chrome"):
        if found := shutil.which(name):
            return found
    cache = Path(os.environ.get("PLAYWRIGHT_BROWSERS_PATH") or Path.home() / ".cache" / "ms-playwright")
    # ponytail: lexical sort = newest build while revisions keep 4 digits.
    shells = sorted(cache.glob("chromium_headless_shell-*/*/chrome-headless-shell"))
    return str(shells[-1]) if shells else None


def render_pdf(html: str) -> bytes:
    if len(html) > MAX_HTML_CHARS:
        raise PdfRejected("Export document is too large")
    head = _HEAD_RE.search(html)
    if not head:
        raise PdfRejected("Export document has no <head>")
    if _REFRESH_RE.search(html):
        raise PdfRejected("Export document may not redirect")
    chrome = find_chrome()
    if not chrome:
        raise PdfUnavailable("PDF export needs Chromium (set DOCS_WORKBENCH_CHROME)")
    with tempfile.TemporaryDirectory(prefix="board-pdf-") as tmp:
        src, out = Path(tmp) / "board.html", Path(tmp) / "board.pdf"
        src.write_text(html[: head.end()] + _CSP + html[head.end() :], encoding="utf-8")
        try:
            result = subprocess.run(
                [
                    chrome,
                    "--headless",
                    "--no-pdf-header-footer",
                    "--no-first-run",
                    f"--user-data-dir={Path(tmp) / 'profile'}",
                    f"--print-to-pdf={out}",
                    src.as_uri(),
                ],
                capture_output=True,
                timeout=TIMEOUT_S,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise PdfUnavailable(f"Chromium failed: {exc}") from exc
        if not out.exists():
            tail = result.stderr.decode("utf-8", "replace").strip().splitlines()[-1:] or ["no output"]
            raise PdfUnavailable(f"Chromium produced no PDF: {tail[0][:300]}")
        return out.read_bytes()
