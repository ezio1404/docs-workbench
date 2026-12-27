from __future__ import annotations

import hashlib
import json
import os
import select
import subprocess
import threading
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .models import ReadResult
from .vault import Vault


MARKDOWN_PREVIEW_RENDERER_VERSION = "markdown-render-worker-v1"
MARKDOWN_PREVIEW_RENDERERS = {"markdown", "obsidian"}
MARKDOWN_PREVIEW_CACHE_LIMIT = 256
MARKDOWN_PREVIEW_TIMEOUT_MS = 1_000


class MarkdownPreviewError(RuntimeError):
    pass


@dataclass(frozen=True)
class MarkdownPreviewResult:
    document: ReadResult
    status: str


class MarkdownPreviewWorker:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._process: subprocess.Popen[str] | None = None
        self._request_id = 0

    @property
    def script_path(self) -> Path:
        repo_root = Path(__file__).resolve().parents[3]
        return repo_root / "apps" / "web" / "scripts" / "markdown-render-worker.mjs"

    @property
    def repo_root(self) -> Path:
        return Path(__file__).resolve().parents[3]

    def start(self) -> None:
        if self._process is not None and self._process.poll() is None:
            return
        script_path = self.script_path
        if not script_path.exists():
            raise MarkdownPreviewError(f"Markdown render worker not found: {script_path}")
        try:
            self._process = subprocess.Popen(
                ["node", str(script_path)],
                cwd=self.repo_root,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                encoding="utf-8",
                bufsize=1,
            )
        except OSError as exc:
            self._process = None
            raise MarkdownPreviewError(f"Could not start Markdown render worker: {exc}") from exc

    def stop(self) -> None:
        process = self._process
        self._process = None
        if process is None or process.poll() is not None:
            return
        process.terminate()
        try:
            process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=1)

    def render(self, payload: dict[str, Any], timeout_ms: int) -> str:
        with self._lock:
            self.start()
            process = self._process
            if process is None or process.stdin is None or process.stdout is None:
                raise MarkdownPreviewError("Markdown render worker is not available")
            self._request_id += 1
            request_id = self._request_id
            request = {"id": request_id, **payload}
            try:
                process.stdin.write(f"{json.dumps(request, separators=(',', ':'), ensure_ascii=False)}\n")
                process.stdin.flush()
            except (BrokenPipeError, OSError) as exc:
                self.stop()
                raise MarkdownPreviewError(f"Markdown render worker pipe failed: {exc}") from exc

            ready, _writable, _error = select.select([process.stdout], [], [], max(0.001, timeout_ms / 1000))
            if not ready:
                self.stop()
                raise MarkdownPreviewError("Markdown render worker timed out")

            line = process.stdout.readline()
            if not line:
                self.stop()
                raise MarkdownPreviewError("Markdown render worker exited without a response")
            try:
                response = json.loads(line)
            except json.JSONDecodeError as exc:
                self.stop()
                raise MarkdownPreviewError("Markdown render worker returned invalid JSON") from exc
            if response.get("id") != request_id:
                self.stop()
                raise MarkdownPreviewError("Markdown render worker returned an out-of-order response")
            if not response.get("ok"):
                raise MarkdownPreviewError(str(response.get("error") or "Markdown render worker failed"))
            html = response.get("html")
            if not isinstance(html, str):
                raise MarkdownPreviewError("Markdown render worker returned a non-string HTML payload")
            return html


_worker = MarkdownPreviewWorker()
_cache_lock = threading.Lock()
_render_cache: OrderedDict[str, str] = OrderedDict()


def markdown_preview_enabled() -> bool:
    value = os.getenv("DOCS_WORKBENCH_BACKEND_MARKDOWN_PREVIEW", "4").strip().lower()
    return value not in {"0", "false", "no", "off"}


def markdown_preview_timeout_ms() -> int:
    raw_value = os.getenv("DOCS_WORKBENCH_MARKDOWN_PREVIEW_TIMEOUT_MS", str(MARKDOWN_PREVIEW_TIMEOUT_MS)).strip()
    try:
        return max(10, int(raw_value))
    except ValueError:
        return MARKDOWN_PREVIEW_TIMEOUT_MS


def shutdown_markdown_preview_worker() -> None:
    _worker.stop()


def warm_markdown_preview_worker() -> None:
    if not markdown_preview_enabled():
        return
    try:
        _worker.start()
    except MarkdownPreviewError:
        return


def _base36(value: int) -> str:
    alphabet = "0123456789abcdefghijklmnopqrstuvwxyz"
    if value == 0:
        return "0"
    digits: list[str] = []
    while value:
        value, remainder = divmod(value, 36)
        digits.append(alphabet[remainder])
    return "".join(reversed(digits))


def _js_fnv1a(value: str) -> str:
    hash_value = 2166136261
    encoded = value.encode("utf-16-le", errors="surrogatepass")
    for index in range(0, len(encoded), 2):
        code_unit = encoded[index] | (encoded[index + 1] << 8)
        hash_value ^= code_unit
        hash_value = (hash_value * 16777619) & 0xFFFFFFFF
    return _base36(hash_value)


def _record_key_signature(keys: list[str]) -> str:
    sorted_keys = sorted(keys)
    return f"{len(sorted_keys)}:{_js_fnv1a(chr(0).join(sorted_keys))}"


def markdown_context_key(vault_id: str, current_path: str, document_paths: list[str], asset_paths: list[str]) -> str:
    return chr(1).join(
        [
            vault_id,
            current_path,
            _record_key_signature(document_paths),
            _record_key_signature(asset_paths),
        ],
    )


def _content_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8", errors="surrogatepass")).hexdigest()


def _cache_get(cache_key: str) -> str | None:
    with _cache_lock:
        html = _render_cache.get(cache_key)
        if html is None:
            return None
        _render_cache.move_to_end(cache_key)
        return html


def _cache_set(cache_key: str, html: str) -> None:
    with _cache_lock:
        _render_cache[cache_key] = html
        _render_cache.move_to_end(cache_key)
        while len(_render_cache) > MARKDOWN_PREVIEW_CACHE_LIMIT:
            _render_cache.popitem(last=False)


def render_markdown_preview(vault: Vault, vault_id: str, document: ReadResult) -> MarkdownPreviewResult:
    if not markdown_preview_enabled() or document.renderer not in MARKDOWN_PREVIEW_RENDERERS:
        return MarkdownPreviewResult(document=document, status="skipped")

    scan = vault.scan()
    document_paths = [item.path for item in scan.documents]
    asset_paths = [item.path for item in scan.assets]
    context_key = markdown_context_key(vault_id, document.path, document_paths, asset_paths)
    headings = [heading.model_dump() for heading in document.headings]
    cache_payload = {
        "content_hash": _content_hash(document.content),
        "context_key": context_key,
        "headings": headings,
        "renderer": document.renderer,
        "version": MARKDOWN_PREVIEW_RENDERER_VERSION,
    }
    cache_key = hashlib.sha256(
        json.dumps(cache_payload, separators=(",", ":"), sort_keys=True).encode("utf-8"),
    ).hexdigest()
    cached_html = _cache_get(cache_key)
    if cached_html is not None:
        return MarkdownPreviewResult(
            document=document.model_copy(
                update={
                    "rendered_html": cached_html,
                    "rendered_html_context_key": context_key,
                    "rendered_html_source": "backend-cache",
                },
            ),
            status="cache",
        )

    payload = {
        "content": document.content,
        "context": {
            "assetsByPath": {path: {"path": path} for path in asset_paths},
            "currentPath": document.path,
            "documentsByPath": {path: {"path": path} for path in document_paths},
            "vaultId": vault_id,
        },
        "headings": headings,
        "obsidian": document.renderer == "obsidian",
    }
    try:
        html = _worker.render(payload, timeout_ms=markdown_preview_timeout_ms())
    except MarkdownPreviewError:
        return MarkdownPreviewResult(document=document, status="fallback")

    _cache_set(cache_key, html)
    return MarkdownPreviewResult(
        document=document.model_copy(
            update={
                "rendered_html": html,
                "rendered_html_context_key": context_key,
                "rendered_html_source": "backend-render",
            },
        ),
        status="render",
    )
