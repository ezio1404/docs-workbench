from __future__ import annotations

import json
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import Bookmark, BookmarkCreateRequest, BookmarkListResult, BookmarkUpdateRequest
from .vault import AIREAD_DIR, Vault, VaultConflictError, VaultError, compute_version_token


BOOKMARK_SCHEMA = "airead.bookmarks.v1"
BOOKMARK_COLORS = {"yellow", "green", "blue", "pink", "purple"}


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def doc_sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def bookmark_document_path(vault: Vault, rel_path: str) -> Path:
    try:
        return vault.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
    except VaultError as exc:
        if Path(str(rel_path).replace("\\", "/")).suffix.lower() not in TEXT_DOC_EXTENSIONS:
            raise VaultError("Bookmarks are available for Markdown and text files only") from exc
        raise


def bookmarks_root(vault: Vault) -> Path:
    return (vault.root / AIREAD_DIR / "bookmarks").resolve()


def bookmarks_path_for(vault: Vault, rel_path: str) -> Path:
    source = bookmark_document_path(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    root = bookmarks_root(vault)
    target = (root / f"{source_rel}.bookmarks.json").resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise VaultError(f"Invalid bookmark path: {rel_path}") from exc
    return target


def normalize_color(value: str | None) -> str:
    color = (value or "yellow").strip().lower()
    if color not in BOOKMARK_COLORS:
        raise VaultError(f"Unsupported bookmark color: {value}")
    return color


def empty_bookmark_data(vault: Vault, rel_path: str) -> dict:
    source = bookmark_document_path(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    return {
        "bookmark_schema": BOOKMARK_SCHEMA,
        "doc": source_rel,
        "doc_sha": doc_sha(source),
        "version_token": compute_version_token(source),
        "bookmarks": [],
    }


def read_bookmark_data(vault: Vault, rel_path: str) -> dict:
    path = bookmarks_path_for(vault, rel_path)
    if not path.exists():
        return empty_bookmark_data(vault, rel_path)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise VaultError(f"Invalid bookmark file: {rel_path}") from exc
    except OSError as exc:
        raise VaultError(f"Bookmark file is not readable: {rel_path}") from exc

    if not isinstance(data, dict):
        raise VaultError(f"Invalid bookmark file: {rel_path}")
    if data.get("bookmark_schema") != BOOKMARK_SCHEMA:
        raise VaultError(f"Unsupported bookmark schema: {rel_path}")

    expected_doc = bookmark_document_path(vault, rel_path).relative_to(vault.root).as_posix()
    if data.get("doc") != expected_doc:
        raise VaultError(f"Bookmark file does not match document: {rel_path}")
    if not isinstance(data.get("bookmarks"), list):
        raise VaultError(f"Invalid bookmark list: {rel_path}")

    source = bookmark_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    data["version_token"] = current_token
    for item in data["bookmarks"]:
        if not item.get("document_version"):
            item["document_version"] = current_token
    return data


def bookmark_result(data: dict) -> BookmarkListResult:
    return BookmarkListResult(
        bookmark_schema=str(data.get("bookmark_schema", BOOKMARK_SCHEMA)),
        doc=str(data.get("doc", "")),
        doc_sha=str(data.get("doc_sha", "")),
        version_token=str(data.get("version_token", "")),
        bookmarks=[Bookmark(**item) for item in data.get("bookmarks", [])],
    )


def write_bookmark_data(vault: Vault, rel_path: str, data: dict) -> BookmarkListResult:
    source = bookmark_document_path(vault, rel_path)
    data["doc"] = source.relative_to(vault.root).as_posix()
    data["doc_sha"] = doc_sha(source)
    data["bookmark_schema"] = BOOKMARK_SCHEMA
    data["version_token"] = compute_version_token(source)
    data["bookmarks"] = [Bookmark(**item).model_dump(mode="json") for item in data.get("bookmarks", [])]
    path = bookmarks_path_for(vault, rel_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return bookmark_result(data)


def validate_create_request(request: BookmarkCreateRequest) -> None:
    if request.end_offset <= request.start_offset:
        raise VaultError("Bookmark end_offset must be greater than start_offset")
    if not request.selected_text.strip():
        raise VaultError("Bookmark selected_text is required")
    if not request.message.strip():
        raise VaultError("Bookmark message is required")
    normalize_color(request.color)


def read_bookmarks(vault: Vault, rel_path: str) -> BookmarkListResult:
    return bookmark_result(read_bookmark_data(vault, rel_path))


def create_bookmark(vault: Vault, request: BookmarkCreateRequest) -> BookmarkListResult:
    validate_create_request(request)
    source = bookmark_document_path(vault, request.path)
    rel_path = source.relative_to(vault.root).as_posix()
    current_token = compute_version_token(source)
    if request.document_version is not None and request.document_version != current_token:
        raise VaultConflictError(current_token, current_token, "bookmark_version_mismatch")
    data = read_bookmark_data(vault, rel_path)
    now = utc_timestamp()
    bookmark = Bookmark(
        id=uuid4().hex,
        path=rel_path,
        message=request.message.strip(),
        color=normalize_color(request.color),
        selected_text=request.selected_text,
        start_offset=request.start_offset,
        end_offset=request.end_offset,
        prefix=request.prefix,
        suffix=request.suffix,
        heading_slug=request.heading_slug,
        heading_title=request.heading_title,
        created_at=now,
        updated_at=now,
        document_version=current_token,
    )
    data["bookmarks"] = [*data.get("bookmarks", []), bookmark.model_dump(mode="json")]
    return write_bookmark_data(vault, rel_path, data)


def patch_bookmark(vault: Vault, rel_path: str, bookmark_id: str, request: BookmarkUpdateRequest) -> BookmarkListResult:
    message = request.message.strip()
    if not message:
        raise VaultError("Bookmark message is required")
    color = normalize_color(request.color) if request.color is not None else None
    source = bookmark_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    if request.document_version is not None and request.document_version != current_token:
        raise VaultConflictError(current_token, current_token, "bookmark_version_mismatch")
    data = read_bookmark_data(vault, rel_path)
    updated = False
    bookmarks: list[dict] = []
    for item in data.get("bookmarks", []):
        bookmark = Bookmark(**item)
        if bookmark.id == bookmark_id:
            bookmark.message = message
            if color is not None:
                bookmark.color = color
            bookmark.updated_at = utc_timestamp()
            bookmark.document_version = current_token
            updated = True
        bookmarks.append(bookmark.model_dump(mode="json"))
    if not updated:
        raise VaultError(f"Bookmark not found: {bookmark_id}")
    data["bookmarks"] = bookmarks
    return write_bookmark_data(vault, rel_path, data)


def delete_bookmark(vault: Vault, rel_path: str, bookmark_id: str, document_version: str | None = None) -> BookmarkListResult:
    source = bookmark_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    if document_version is not None and document_version != current_token:
        raise VaultConflictError(current_token, current_token, "bookmark_version_mismatch")
    data = read_bookmark_data(vault, rel_path)
    bookmarks = [Bookmark(**item).model_dump(mode="json") for item in data.get("bookmarks", []) if item.get("id") != bookmark_id]
    if len(bookmarks) == len(data.get("bookmarks", [])):
        raise VaultError(f"Bookmark not found: {bookmark_id}")
    data["bookmarks"] = bookmarks
    return write_bookmark_data(vault, rel_path, data)
