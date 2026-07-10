from __future__ import annotations

import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING

from .extraction.cache import fresh_cache_metas
from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import IndexingStatus, SearchMatch, SearchResultPage
from .vault import (
    document_summary_for,
    nearest_heading,
    parse_document_cached,
    scan_fingerprint,
    search_title_for,
    snippet_for_match,
    source_for,
)

if TYPE_CHECKING:
    from .vault import Vault

SCHEMA_VERSION = 4


def _optional_int(value: object) -> int | None:
    if value is None or value == "":
        return None
    return int(value)


def _parent_folder(path: str) -> str:
    parts = path.split("/")
    parts.pop()
    return "/".join(parts) or "."


def _normalize_filter(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = value.strip()
    if not normalized or normalized == "all":
        return None
    return normalized


def _fts5_phrase(needle: str) -> str:
    return '"' + needle.replace('"', '""') + '"'


def _db_path(root: Path) -> Path:
    return root / ".airead" / "index" / "search.sqlite3"


def _create_schema(con: sqlite3.Connection) -> None:
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA foreign_keys=ON")
    con.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
    con.execute("""
        CREATE TABLE IF NOT EXISTS documents (
            rel_path    TEXT PRIMARY KEY,
            mtime_ns    INTEGER NOT NULL,
            size        INTEGER NOT NULL,
            pinned      INTEGER NOT NULL DEFAULT 0
        )
    """)
    con.execute("""
        CREATE TABLE IF NOT EXISTS chunks (
            id           INTEGER PRIMARY KEY,
            rel_path     TEXT NOT NULL REFERENCES documents(rel_path) ON DELETE CASCADE,
            chunk_index  INTEGER NOT NULL,
            line         INTEGER,
            heading      TEXT,
            heading_slug TEXT,
            heading_line INTEGER,
            text         TEXT NOT NULL,
            source       TEXT NOT NULL,
            extension    TEXT NOT NULL,
            folder       TEXT NOT NULL,
            match_kind   TEXT NOT NULL,
            page         INTEGER,
            engine       TEXT,
            confidence   REAL,
            UNIQUE(rel_path, chunk_index)
        )
    """)
    con.execute("""
        CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
            text,
            content='chunks',
            content_rowid='id',
            tokenize='porter unicode61'
        )
    """)
    con.execute("""
        CREATE TRIGGER IF NOT EXISTS chunks_fts_ai AFTER INSERT ON chunks BEGIN
            INSERT INTO chunks_fts(rowid, text) VALUES(new.id, new.text);
        END
    """)
    con.execute("""
        CREATE TRIGGER IF NOT EXISTS chunks_fts_ad AFTER DELETE ON chunks BEGIN
            INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES('delete', old.id, old.text);
        END
    """)
    con.execute("""
        CREATE TRIGGER IF NOT EXISTS chunks_fts_au AFTER UPDATE ON chunks BEGIN
            INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES('delete', old.id, old.text);
            INSERT INTO chunks_fts(rowid, text) VALUES(new.id, new.text);
        END
    """)
    con.commit()


def _open_db(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(db_path), check_same_thread=False)
    con.row_factory = sqlite3.Row
    version = con.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        _create_schema(con)
    elif version != SCHEMA_VERSION:
        con.executescript("DROP TABLE IF EXISTS chunks; DROP TABLE IF EXISTS documents;")
        con.execute("DROP TABLE IF EXISTS chunks_fts")
        _create_schema(con)
    else:
        con.execute("PRAGMA foreign_keys=ON")
    return con


def _index_file(
    con: sqlite3.Connection,
    root: Path,
    rel_path: str,
    mtime_ns: int,
    size: int,
) -> None:
    path = root / rel_path
    try:
        parsed = parse_document_cached(str(path), mtime_ns, size)
    except Exception:
        return

    summary = document_summary_for(root, path, parsed, mtime_ns)
    source = summary.source
    extension = path.suffix.lower()
    folder = _parent_folder(rel_path)

    con.execute(
        "INSERT INTO documents(rel_path, mtime_ns, size, pinned) VALUES(?, ?, ?, 0)",
        (rel_path, mtime_ns, size),
    )

    chunks: list[tuple[object, ...]] = []
    chunk_index = 0

    title = search_title_for(summary, parsed)
    if title.strip():
        first_heading = summary.headings[0] if summary.headings else None
        chunks.append((
            rel_path, chunk_index,
            first_heading.line if first_heading else 1,
            first_heading.title if first_heading else None,
            first_heading.slug if first_heading else None,
            first_heading.line if first_heading else None,
            title, source, extension, folder, "title", None, None, None,
        ))
        chunk_index += 1

    headings_by_line = {heading.line: heading for heading in summary.headings}
    for line_number, line in enumerate(parsed.raw_content.splitlines(), start=1):
        heading = headings_by_line.get(line_number) or nearest_heading(summary.headings, line_number)
        match_kind = "heading" if line_number in headings_by_line else "body"
        chunks.append((
            rel_path, chunk_index,
            line_number,
            heading.title if heading else None,
            heading.slug if heading else None,
            heading.line if heading else None,
            line, source, extension, folder, match_kind, None, None, None,
        ))
        chunk_index += 1

    _insert_chunks(con, chunks)


_INSERT_CHUNKS_SQL = """INSERT INTO chunks(
    rel_path, chunk_index, line, heading, heading_slug, heading_line,
    text, source, extension, folder, match_kind, page, engine, confidence
) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"""


def _insert_chunks(con: sqlite3.Connection, chunks: list[tuple[object, ...]]) -> None:
    con.executemany(_INSERT_CHUNKS_SQL, chunks)


def _index_extracted_file(
    con: sqlite3.Connection,
    rel_path: str,
    mtime_ns: int,
    size: int,
    meta: dict,
) -> None:
    """Index a view-only doc (PDF/DOCX/...) from its fresh A-4 extraction cache.

    Chunks are the extractor's page-anchored blocks, not markdown lines —
    `line` is just the block ordinal (jumps use the view-only viewer, not a
    line anchor), while `page` and `engine` flow through to citations."""
    engine = meta.get("engine") or meta.get("parser_name")
    confidence = meta.get("confidence")  # A-2: doc-level OCR score, None when no OCR ran
    source = source_for(rel_path)
    extension = Path(rel_path).suffix.lower()
    folder = _parent_folder(rel_path)

    con.execute(
        "INSERT INTO documents(rel_path, mtime_ns, size, pinned) VALUES(?, ?, ?, 0)",
        (rel_path, mtime_ns, size),
    )

    chunks: list[tuple[object, ...]] = [(
        rel_path, 0, 1, None, None, None,
        Path(rel_path).stem, source, extension, folder, "title", None, engine, confidence,
    )]
    for ordinal, block in enumerate(
        (b for b in meta.get("blocks", []) if str(b.get("text", "")).strip()), start=1
    ):
        chunks.append((
            rel_path, ordinal, ordinal, None, None, None,
            str(block["text"]), source, extension, folder, "body",
            block.get("page"), engine, confidence,
        ))
    _insert_chunks(con, chunks)


def _update_index(root: Path, con: sqlite3.Connection) -> None:
    existing: dict[str, tuple[int, int]] = {
        row[0]: (row[1], row[2])
        for row in con.execute("SELECT rel_path, mtime_ns, size FROM documents WHERE pinned = 0").fetchall()
    }

    current, extracted_metas = _current_indexable_docs(root)

    removed = set(existing) - set(current)
    for rel_path in removed:
        con.execute("DELETE FROM documents WHERE rel_path = ? AND pinned = 0", (rel_path,))

    changed = {
        rel_path
        for rel_path, stats in current.items()
        if rel_path in existing and existing[rel_path] != stats
    }
    for rel_path in changed:
        con.execute("DELETE FROM documents WHERE rel_path = ?", (rel_path,))

    for rel_path in (set(current) - set(existing)) | changed:
        mtime_ns, size = current[rel_path]
        if rel_path in extracted_metas:
            _index_extracted_file(con, rel_path, mtime_ns, size, extracted_metas[rel_path])
        else:
            _index_file(con, root, rel_path, mtime_ns, size)

    con.commit()


def _search_match_from_row(row: sqlite3.Row, needle: str) -> SearchMatch:
    text = str(row["text"])
    snippet, highlights = snippet_for_match(text, needle)
    return SearchMatch(
        path=str(row["rel_path"]),
        source=str(row["source"]),
        line=int(row["line"]),
        heading=str(row["heading"]) if row["heading"] else None,
        heading_slug=str(row["heading_slug"]) if row["heading_slug"] else None,
        heading_line=_optional_int(row["heading_line"]),
        text=text.strip(),
        snippet=snippet,
        highlights=highlights,
        match_kind=str(row["match_kind"]),
        score=int(row["score"]),
        page=_optional_int(row["page"]),
        engine=str(row["engine"]) if row["engine"] else None,
        confidence=float(row["confidence"]) if row["confidence"] is not None else None,
    )


_SCORE_EXPR = """(
    CASE c.match_kind WHEN 'title' THEN 300 WHEN 'heading' THEN 200 ELSE 100 END
    + CAST(MIN(CAST(-bm25(chunks_fts) * 10 AS INTEGER), 99) AS INTEGER)
)"""


@dataclass
class SearchIndex:
    connection: sqlite3.Connection
    lock: threading.Lock

    def search_page(
        self,
        query: str,
        *,
        limit: int,
        offset: int,
        scope_path: str | None = None,
        scope_folder: str | None = None,
        paths: list[str] | None = None,
        source: str | None = None,
        extension: str | None = None,
        match_kind: str | None = None,
    ) -> SearchResultPage:
        needle = query.strip()
        if not needle:
            from .vault import VaultError
            raise VaultError("Search query is required")

        fts_query = _fts5_phrase(needle)
        extra_where: list[str] = []
        extra_params: list[object] = []

        normalized_paths = [p for p in (paths or []) if _normalize_filter(p)]
        if normalized_paths:
            placeholders = ", ".join("?" for _ in normalized_paths)
            extra_where.append(f"c.rel_path IN ({placeholders})")
            extra_params.extend(normalized_paths)
        elif _normalize_filter(scope_path):
            extra_where.append("c.rel_path = ?")
            extra_params.append(_normalize_filter(scope_path))
        elif _normalize_filter(scope_folder):
            extra_where.append("c.folder = ?")
            extra_params.append(_normalize_filter(scope_folder))

        if _normalize_filter(source):
            extra_where.append("c.source = ?")
            extra_params.append(_normalize_filter(source))
        if _normalize_filter(extension):
            extra_where.append("c.extension = ?")
            extra_params.append(_normalize_filter(extension))
        if _normalize_filter(match_kind):
            extra_where.append("c.match_kind = ?")
            extra_params.append(_normalize_filter(match_kind))

        extra_sql = (" AND " + " AND ".join(extra_where)) if extra_where else ""
        base_from = f"""
            FROM chunks_fts
            JOIN chunks c ON chunks_fts.rowid = c.id
            WHERE chunks_fts MATCH ?{extra_sql}
        """
        page_limit = max(1, limit)
        page_offset = max(0, offset)

        with self.lock:
            total = int(
                self.connection.execute(
                    f"SELECT COUNT(*) {base_from}",
                    [fts_query, *extra_params],
                ).fetchone()[0]
            )
            rows = self.connection.execute(
                f"""
                SELECT c.rel_path, c.source, c.line, c.heading, c.heading_slug, c.heading_line,
                       c.text, c.match_kind, c.page, c.engine, c.confidence, {_SCORE_EXPR} AS score
                {base_from}
                ORDER BY score DESC, c.rel_path ASC, c.line ASC, c.match_kind ASC
                LIMIT ? OFFSET ?
                """,
                [fts_query, *extra_params, page_limit, page_offset],
            ).fetchall()

        return SearchResultPage(
            items=[_search_match_from_row(row, needle) for row in rows],
            total=total,
            limit=page_limit,
            offset=page_offset,
        )

    def search(self, query: str) -> list[SearchMatch]:
        return self.search_page(query, limit=100_000, offset=0).items


def index_single_file(root: Path, rel_path: str, *, pin: bool = True) -> bool:
    """Add or update one file in the search index. Returns True if indexed.

    `pin=True` keeps the row out of the fingerprint diff in `_update_index`
    (for files outside the normal scan, e.g. AI memory). Regular vault writes
    must pass `pin=False` so later external edits are still picked up.
    """
    path = root / rel_path
    if not path.exists() or not path.is_file():
        return False
    if path.suffix.lower() not in TEXT_DOC_EXTENSIONS:
        return False
    db_path = _db_path(root)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = _open_db(db_path)
    try:
        stat = path.stat()
        con.execute("DELETE FROM documents WHERE rel_path = ?", (rel_path,))
        _index_file(con, root, rel_path, stat.st_mtime_ns, stat.st_size)
        if pin:
            con.execute("UPDATE documents SET pinned = 1 WHERE rel_path = ?", (rel_path,))
        con.commit()
        return True
    except Exception:
        return False
    finally:
        con.close()


def remove_file_from_index(root: Path, rel_path: str) -> bool:
    """Drop one document (pinned or not) from the search index. Returns True if removed."""
    db_path = _db_path(root)
    if not db_path.exists():
        return False
    con = _open_db(db_path)
    try:
        cursor = con.execute("DELETE FROM documents WHERE rel_path = ?", (rel_path,))
        con.commit()
        return cursor.rowcount > 0
    except Exception:
        return False
    finally:
        con.close()


def _current_text_docs(root: Path) -> dict[str, tuple[int, int]]:
    return {
        rel_path: (mtime_ns, size)
        for rel_path, mtime_ns, size in scan_fingerprint(root)
        if (root / rel_path).suffix.lower() in TEXT_DOC_EXTENSIONS
    }


def _current_indexable_docs(root: Path) -> tuple[dict[str, tuple[int, int]], dict[str, dict]]:
    """Text docs plus view-only docs with a fresh extraction cache (A-1/A-4).

    Extraction is job-driven (`POST /api/extract`), never triggered here — a
    PDF enters the index only after its cache sidecar exists and still matches
    the file's (mtime_ns, size). Returns (rel_path -> stats, rel_path -> meta
    for the extracted subset)."""
    docs = _current_text_docs(root)
    other = {
        rel_path: (mtime_ns, size)
        for rel_path, mtime_ns, size in scan_fingerprint(root)
        if rel_path not in docs and not rel_path.endswith("/")
    }
    extracted_metas = fresh_cache_metas(root, other)
    docs.update({rel_path: other[rel_path] for rel_path in extracted_metas})
    return docs, extracted_metas


def index_status(root: Path) -> IndexingStatus:
    """Read-only snapshot of the durable Search-4 index (Phase 1.2).

    Does NOT open via ``_open_db`` (which rebuilds the schema on a version
    mismatch) and does NOT call ``_update_index`` — it must not mutate or rebuild
    the index. Reports what's on disk vs the current scan so ``/indexing`` can
    show healthy / missing / stale without side effects.
    """
    current, _ = _current_indexable_docs(root)
    db_path = _db_path(root)
    if not db_path.exists():
        return IndexingStatus(
            durable=False,
            indexed_count=0,
            document_count=len(current),
            stale=len(current) > 0,  # files exist but nothing is indexed yet
            schema_version=SCHEMA_VERSION,
        )

    built_at = _iso_from_ns(db_path.stat().st_mtime_ns)
    try:
        con = sqlite3.connect(str(db_path), check_same_thread=False)
        try:
            version = con.execute("PRAGMA user_version").fetchone()[0]
            if version != SCHEMA_VERSION:
                # stale schema; a search would rebuild it. Don't read possibly
                # divergent tables and don't rebuild here.
                return IndexingStatus(
                    durable=True, indexed_count=0, document_count=len(current),
                    stale=True, last_built_at=built_at, schema_version=SCHEMA_VERSION,
                )
            indexed_count = int(con.execute("SELECT COUNT(*) FROM documents").fetchone()[0])
            indexed_scan = {
                row[0]: (row[1], row[2])
                for row in con.execute(
                    "SELECT rel_path, mtime_ns, size FROM documents WHERE pinned = 0"
                ).fetchall()
            }
        finally:
            con.close()
    except sqlite3.Error:
        # corrupt/unreadable index file → present but needs a rebuild
        return IndexingStatus(
            durable=True, indexed_count=0, document_count=len(current),
            stale=True, last_built_at=built_at, schema_version=SCHEMA_VERSION,
        )

    return IndexingStatus(
        durable=True,
        indexed_count=indexed_count,
        document_count=len(current),
        stale=indexed_scan != current,
        last_built_at=built_at,
        schema_version=SCHEMA_VERSION,
    )


def _iso_from_ns(mtime_ns: int) -> str:
    return datetime.fromtimestamp(mtime_ns / 1_000_000_000, tz=timezone.utc).isoformat()


def get_search_index(root: Path) -> SearchIndex:
    con = _open_db(_db_path(root))
    _update_index(root, con)
    return SearchIndex(connection=con, lock=threading.Lock())


def search_vault(vault: Vault, query: str) -> list[SearchMatch]:
    return get_search_index(vault.root).search(query)


def search_vault_page(
    vault: Vault,
    query: str,
    *,
    limit: int,
    offset: int,
    scope_path: str | None = None,
    scope_folder: str | None = None,
    paths: list[str] | None = None,
    source: str | None = None,
    extension: str | None = None,
    match_kind: str | None = None,
) -> SearchResultPage:
    return get_search_index(vault.root).search_page(
        query,
        limit=limit,
        offset=offset,
        scope_path=scope_path,
        scope_folder=scope_folder,
        paths=paths,
        source=source,
        extension=extension,
        match_kind=match_kind,
    )
