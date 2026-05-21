from __future__ import annotations

import sqlite3
import threading
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING

from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import SearchMatch, SearchResultPage
from .vault import (
    ScanFingerprint,
    document_summary_for,
    match_score,
    nearest_heading,
    parse_document_cached,
    scan_fingerprint,
    search_title_for,
    snippet_for_match,
)

if TYPE_CHECKING:
    from .vault import Vault


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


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


def _search_match_from_row(row: sqlite3.Row, needle: str) -> SearchMatch:
    text = str(row["text"])
    snippet, highlights = snippet_for_match(text, needle)
    match_kind = str(row["match_kind"])
    return SearchMatch(
        path=str(row["path"]),
        source=str(row["source"]),
        line=int(row["line"]),
        heading=str(row["heading"]) if row["heading"] else None,
        heading_slug=str(row["heading_slug"]) if row["heading_slug"] else None,
        heading_line=_optional_int(row["heading_line"]),
        text=text.strip(),
        snippet=snippet,
        highlights=highlights,
        match_kind=match_kind,
        score=int(row["score"]) if "score" in row.keys() else match_score(match_kind, text, needle),
    )


@dataclass
class SearchIndex:
    connection: sqlite3.Connection
    lock: threading.Lock

    def _where_clause(
        self,
        needle: str,
        *,
        scope_path: str | None = None,
        scope_folder: str | None = None,
        paths: list[str] | None = None,
        source: str | None = None,
        extension: str | None = None,
        match_kind: str | None = None,
    ) -> tuple[str, list[object]]:
        where = ["lower(text) LIKE ? ESCAPE '\\'"]
        params: list[object] = [f"%{_escape_like(needle.lower())}%"]

        normalized_scope_path = _normalize_filter(scope_path)
        normalized_scope_folder = _normalize_filter(scope_folder)
        normalized_paths = [path for path in (paths or []) if _normalize_filter(path)]
        normalized_source = _normalize_filter(source)
        normalized_extension = _normalize_filter(extension)
        normalized_match_kind = _normalize_filter(match_kind)

        if normalized_paths:
            placeholders = ", ".join("?" for _ in normalized_paths)
            where.append(f"path IN ({placeholders})")
            params.extend(normalized_paths)
        elif normalized_scope_path:
            where.append("path = ?")
            params.append(normalized_scope_path)
        elif normalized_scope_folder:
            where.append("folder = ?")
            params.append(normalized_scope_folder)

        if normalized_source:
            where.append("source = ?")
            params.append(normalized_source)
        if normalized_extension:
            where.append("extension = ?")
            params.append(normalized_extension)
        if normalized_match_kind:
            where.append("match_kind = ?")
            params.append(normalized_match_kind)

        return f"WHERE {' AND '.join(where)}", params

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

        needle_lower = needle.lower()
        page_limit = max(1, limit)
        page_offset = max(0, offset)
        where_sql, params = self._where_clause(
            needle,
            scope_path=scope_path,
            scope_folder=scope_folder,
            paths=paths,
            source=source,
            extension=extension,
            match_kind=match_kind,
        )
        score_sql = """
            CASE match_kind
              WHEN 'title' THEN 300
              WHEN 'heading' THEN 200
              ELSE 100
            END
            + CASE
                WHEN lower(trim(text)) = ? THEN 40
                WHEN substr(lower(trim(text)), 1, length(?)) = ? THEN 25
                ELSE 10
              END
            + min(
                CAST((length(lower(text)) - length(replace(lower(text), ?, ''))) / max(1, length(?)) AS INTEGER),
                10
              )
        """
        score_params = [needle_lower, needle_lower, needle_lower, needle_lower, needle_lower]
        with self.lock:
            total = int(
                self.connection.execute(
                    f"SELECT COUNT(*) FROM search_rows {where_sql}",
                    params,
                ).fetchone()[0]
            )
            rows = self.connection.execute(
                f"""
                SELECT path, source, line, heading, heading_slug, heading_line, text, match_kind, ({score_sql}) AS score
                FROM search_rows
                {where_sql}
                ORDER BY score DESC, path ASC, line ASC, match_kind ASC
                LIMIT ? OFFSET ?
                """,
                [*score_params, *params, page_limit, page_offset],
            ).fetchall()

        return SearchResultPage(
            items=[_search_match_from_row(row, needle) for row in rows],
            total=total,
            limit=page_limit,
            offset=page_offset,
        )

    def search(self, query: str) -> list[SearchMatch]:
        return self.search_page(query, limit=100_000, offset=0).items


@lru_cache(maxsize=32)
def build_search_index(root_value: str, fingerprint: ScanFingerprint) -> SearchIndex:
    root = Path(root_value)
    connection = sqlite3.connect(":memory:", check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute(
        """
        CREATE VIRTUAL TABLE search_rows USING fts5(
          path UNINDEXED,
          source UNINDEXED,
          extension UNINDEXED,
          folder UNINDEXED,
          line UNINDEXED,
          heading UNINDEXED,
          heading_slug UNINDEXED,
          heading_line UNINDEXED,
          text,
          match_kind UNINDEXED,
          tokenize='trigram'
        )
        """
    )

    rows: list[tuple[str, str, str, str, int, str, str, int | None, str, str]] = []
    for rel_path, mtime_ns, size in fingerprint:
        path = root / rel_path
        if path.suffix.lower() not in TEXT_DOC_EXTENSIONS:
            continue
        parsed = parse_document_cached(str(path), mtime_ns, size)
        summary = document_summary_for(root, path, parsed)
        first_heading = summary.headings[0] if summary.headings else None
        title = search_title_for(summary, parsed)
        if title.strip():
            rows.append(
                (
                    summary.path,
                    summary.source,
                    summary.extension,
                    _parent_folder(summary.path),
                    first_heading.line if first_heading else 1,
                    first_heading.title if first_heading else "",
                    first_heading.slug if first_heading else "",
                    first_heading.line if first_heading else None,
                    title,
                    "title",
                )
            )

        headings_by_line = {heading.line: heading for heading in summary.headings}
        for line_number, line in enumerate(parsed.raw_content.splitlines(), start=1):
            heading = headings_by_line.get(line_number) or nearest_heading(summary.headings, line_number)
            match_kind = "heading" if line_number in headings_by_line else "body"
            rows.append(
                (
                    summary.path,
                    summary.source,
                    summary.extension,
                    _parent_folder(summary.path),
                    line_number,
                    heading.title if heading else "",
                    heading.slug if heading else "",
                    heading.line if heading else None,
                    line,
                    match_kind,
                )
            )

    connection.executemany(
        """
        INSERT INTO search_rows(path, source, extension, folder, line, heading, heading_slug, heading_line, text, match_kind)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        rows,
    )
    connection.commit()
    return SearchIndex(connection=connection, lock=threading.Lock())


def search_vault(vault: Vault, query: str) -> list[SearchMatch]:
    return build_search_index(str(vault.root), scan_fingerprint(vault.root)).search(query)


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
    return build_search_index(str(vault.root), scan_fingerprint(vault.root)).search_page(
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


def clear_search_index_cache() -> None:
    build_search_index.cache_clear()
