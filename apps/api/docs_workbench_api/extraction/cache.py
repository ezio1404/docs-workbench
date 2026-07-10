"""Sidecar extraction cache (BE Phase A-4).

Keyed by ``(source_path, mtime_ns, size, parser_name, parser_version)`` so a
re-index is a cache hit and users can audit *what* was extracted and *by which
parser version*. Stored under ``<vault>/.airead/cache/`` as
``<key>.extracted.md`` (the text) + ``<key>.json`` (metadata + structured
blocks). Parser-version drift changes the key, so stale text is never served.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path

from .parsers import ExtractionResult, Parser

CACHE_DIRNAME = "cache"


@dataclass(frozen=True)
class CachedExtraction:
    key: str
    path: str
    parser_name: str
    parser_version: str
    engine: str
    confidence: float | None
    markdown: str
    blocks: list[dict]


def _cache_dir(root: Path) -> Path:
    return root / ".airead" / CACHE_DIRNAME


# ponytail: key = (path, mtime_ns, size, parser, version). Add a content-hash
# tiebreaker behind a config flag only if mtime-equal collisions bite (OQ-6) —
# no xxhash dependency until then.
def cache_key(rel_path: str, mtime_ns: int, size: int, parser_name: str, parser_version: str) -> str:
    token = f"{rel_path}\x00{mtime_ns}\x00{size}\x00{parser_name}\x00{parser_version}"
    return hashlib.sha256(token.encode("utf-8")).hexdigest()[:32]


def _paths(root: Path, key: str) -> tuple[Path, Path]:
    base = _cache_dir(root)
    return base / f"{key}.extracted.md", base / f"{key}.json"


def cache_get(root: Path, rel_path: str, parser: Parser) -> CachedExtraction | None:
    """Return the cached extraction for ``rel_path`` if the source's current
    (mtime, size) and the parser (name, version) still match the stored key."""
    source = root / rel_path
    try:
        st = source.stat()
    except OSError:
        return None
    key = cache_key(rel_path, st.st_mtime_ns, st.st_size, parser.name, parser.version)
    md_path, json_path = _paths(root, key)
    if not (md_path.exists() and json_path.exists()):
        return None
    try:
        meta = json.loads(json_path.read_text(encoding="utf-8"))
        markdown = md_path.read_text(encoding="utf-8")
    except (OSError, json.JSONDecodeError):
        return None
    return CachedExtraction(
        key=key,
        path=rel_path,
        parser_name=meta["parser_name"],
        parser_version=meta["parser_version"],
        engine=meta["engine"],
        confidence=meta.get("confidence"),
        markdown=markdown,
        blocks=meta.get("blocks", []),
    )


def fresh_cache_metas(root: Path, current: dict[str, tuple[int, int]]) -> dict[str, dict]:
    """rel_path -> cache meta whose stored (mtime_ns, size) matches the file's
    current stat from ``current``. Lets the search index ingest extractions
    without knowing which parser produced them (or having it installed).
    Newest sidecar wins when several parser versions are fresh."""
    try:
        sidecars = sorted(_cache_dir(root).glob("*.json"), key=lambda p: p.stat().st_mtime_ns)
    except OSError:
        return {}
    fresh: dict[str, dict] = {}
    for sidecar in sidecars:
        try:
            meta = json.loads(sidecar.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        path = meta.get("path")
        if path and current.get(path) == (meta.get("mtime_ns"), meta.get("size")):
            fresh[path] = meta  # sorted oldest -> newest, so the newest wins
    return fresh


def cache_put(root: Path, rel_path: str, parser: Parser, result: ExtractionResult) -> CachedExtraction:
    source = root / rel_path
    st = source.stat()
    key = cache_key(rel_path, st.st_mtime_ns, st.st_size, parser.name, parser.version)
    md_path, json_path = _paths(root, key)
    md_path.parent.mkdir(parents=True, exist_ok=True)
    meta = {
        "key": key,
        "path": rel_path,
        "mtime_ns": st.st_mtime_ns,
        "size": st.st_size,
        "parser_name": parser.name,
        "parser_version": parser.version,
        "engine": result.engine,
        "confidence": result.confidence,
        "blocks": result.blocks,
    }
    md_path.write_text(result.markdown, encoding="utf-8")
    json_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    return CachedExtraction(
        key=key,
        path=rel_path,
        parser_name=parser.name,
        parser_version=parser.version,
        engine=result.engine,
        confidence=result.confidence,
        markdown=result.markdown,
        blocks=result.blocks,
    )
