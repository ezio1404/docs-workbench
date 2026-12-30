from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import threading
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

from .agents import AgentRun, AgentStreamEvent, list_agents, run_agent, stream_agent
from .agents import token_usage_dict
from .ai_context import build_context_pack
from .ai_memory import append_memory_turn, memory_path_for, read_memory, should_save_memory, source_document as memory_source_document
from .ai_sessions import append_session_turn, create_session, list_sessions, read_session
from .annotations import annotation_document_path, annotations_path_for, create_annotation, delete_annotation, patch_annotation, read_annotations, read_vault_annotations, revalidate_annotations
from .bookmarks import bookmark_document_path, bookmarks_path_for, create_bookmark, delete_bookmark, patch_bookmark, read_bookmarks
from .models import (
    AgentInfo,
    AnnotationCreateRequest,
    BundleRequest,
    VaultLogResult,
    AnnotationListResult,
    AnnotationUpdateRequest,
    BoardDoc,
    BoardListResult,
    BoardPdfRequest,
    BoardRestoreRequest,
    BoardSaveRequest,
    BoardSaveResult,
    BoardVersion,
    BoardVersionCreate,
    BoardVersionList,
    BookmarkCreateRequest,
    BookmarkListResult,
    BookmarkUpdateRequest,
    AIMemoryAppendRequest,
    AIMemoryAppendResult,
    AIMemoryPromoteResult,
    AIMemoryReadResult,
    AISessionCreateRequest,
    AISessionListResult,
    AISessionReadResult,
    AIPackRequest,
    AIPackResult,
    AIRunRequest,
    AIRunResult,
    CompareResult,
    FileOpenRequest,
    FileOpenResult,
    FolderOpenRequest,
    FolderOpenResult,
    FolderPickRequest,
    FolderPickResult,
    BacklinkResult,
    DocumentDetail,
    DocumentVersion,
    DocumentVersionsResult,
    DocumentLinksResult,
    FacetKey,
    FacetListResult,
    FrontmatterFieldValuesResult,
    FrontmatterValueCount,
    IndexingStatus,
    MetadataResult,
    LinkResolveResult,
    HtmlStylesheetAsset,
    HtmlStylesheetMapResult,
    OutgoingLink,
    PathRegistryResult,
    ReadResult,
    ScanRequest,
    PinRequest,
    PinsResult,
    RecentEntry,
    RecentRequest,
    GitBlameResult,
    GitBlameLine,
    GitCommit,
    GitHistoryResult,
    RecentsResult,
    FileDeleteRequest,
    FileDeleteResult,
    FileMoveRequest,
    FileMoveResult,
    FolderCreateRequest,
    FolderCreateResult,
    FileWriteRequest,
    FileWriteResult,
    FileContentResult,
    VaultAnnotation,
    VaultAnnotationListResult,
    RetrieveRequest,
    RetrieveResult,
    Notebook,
    NotebookCreateRequest,
    NotebookListResult,
    NotebookUpdateRequest,
    ScanResult,
    SearchResultPage,
    TagCount,
    TagDocumentsResult,
    TagListResult,
    VaultFingerprintResult,
)
from .file_opener import open_file
from .folder_opener import open_folder
from .folder_picker import FolderPickCancelled, pick_folder
from .path_registry import PathRegistry
from .bundle import build_bundle_html, build_bundle_zip
from .vault_log import emit as log_emit, read_log
from .file_ops import WriteConflictError, copy_file, create_directory, delete_file, move_file, read_text_file, write_file
from .search_index import index_single_file, index_status, remove_file_from_index
from .retrieve import retrieve
from .rg_search import RgUnavailable, rg_available, rg_search
from .git_history import git_blame, git_log, is_git_repo
from .recents import RECENTS_MAX, add_pin, read_pins, read_recents, record_recent, remove_pin
from . import board_history
from .board_pdf import PdfRejected, PdfUnavailable, render_pdf
from .board_history import VersionNotFound
from .boards import BoardConflict, BoardNotFound, BoardTooLarge, delete_board, get_board, list_boards, save_board
from .notebooks import create_notebook, delete_notebook, list_notebooks, update_notebook
from .vault import (
    TEXT_DOC_EXTENSIONS,
    Vault,
    VaultConflictError,
    VaultError,
    compute_version_token,
    invalidate_scan_fingerprint,
    normalize_input_path,
    scan_fingerprint,
)
from .versions import discover_versions, slug_key, split_version, versions_enabled
from .extraction.jobs import JobManager
from .extraction.router import router as extraction_router
from .lan import device_scope
from .lan.device_scope import FolderNotShared
from .lan.router import router as lan_router
from .lan.service import LanAccess
from .vault_tokens import (
    document_from_id,
    document_id_for,
    ensure_token_secret,
    vault_from_id,
    vault_id_for,
)


DEFAULT_CORS_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]


def cors_origins() -> list[str]:
    raw = os.getenv("DOCS_WORKBENCH_CORS_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_CORS_ORIGINS
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def cors_origin_regex() -> str | None:
    """Default dev: allow any localhost / 127.0.0.1 port.

    Vite falls back to 5174, 5175, ... when 5173 is already held (a stale dev
    server), and the browser's Origin then misses the fixed allowlist, so every
    preflight 400s. An explicit ``DOCS_WORKBENCH_CORS_ORIGINS`` opts out, so a
    locked-down deployment is still respected.
    """
    if os.getenv("DOCS_WORKBENCH_CORS_ORIGINS", "").strip():
        return None
    return r"https?://(localhost|127\.0\.0\.1)(:\d+)?"


async def resume_phone_access(access: LanAccess) -> None:
    """Reopen access for phones and tablets if it was on. A failure here must not stop the app."""
    try:
        await access.resume()
    except Exception:
        logging.getLogger(__name__).exception("Could not reopen access for phones and tablets")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    ensure_token_secret()
    # Extraction job pool (BE A-5): process-isolated, created once per process.
    _app.state.job_manager = JobManager()
    _app.state.lan = LanAccess(_app)
    await resume_phone_access(_app.state.lan)
    try:
        yield
    finally:
        await _app.state.lan.shutdown()
        _app.state.job_manager.shutdown()


app = FastAPI(title="Docs Workbench API", version="0.1.0", lifespan=lifespan)
app.include_router(extraction_router)
app.include_router(lan_router)


@app.exception_handler(FolderNotShared)
async def folder_not_shared(_request: Request, exc: FolderNotShared) -> JSONResponse:
    """A phone or tablet asked for a folder the PC has not shared."""
    return JSONResponse(status_code=403, content={"detail": str(exc)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_origin_regex=cors_origin_regex(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["ETag", "Server-Timing"],
)


READER_CACHE_CONTROL = "private, max-age=0, must-revalidate"


def set_server_timing(response: Response, name: str, started_at: float) -> None:
    duration_ms = max(0.0, (time.perf_counter() - started_at) * 1000)
    response.headers["Server-Timing"] = f"{name};dur={duration_ms:.2f}"


def reader_file_token_from_stat(
    label: str, path: Path, status: os.stat_result | None
) -> dict[str, int | str | bool]:
    if status is None:
        return {"label": label, "path": path.as_posix(), "exists": False}
    return {
        "label": label,
        "path": path.as_posix(),
        "exists": True,
        "mtime_ns": status.st_mtime_ns,
        "size": status.st_size,
    }


def reader_file_token(label: str, path: Path) -> dict[str, int | str | bool]:
    try:
        status: os.stat_result | None = path.stat()
    except FileNotFoundError:
        status = None
    return reader_file_token_from_stat(label, path, status)


def reader_read_etag(rel_path: str, source: Path, status: os.stat_result | None) -> str:
    """ETag for /api/read built from an already-taken stat (no extra filesystem
    hit). Must stay byte-identical to ``reader_resource_etag(..., "read")``, which
    delegates here — the cold read and the revalidation must agree or the 304
    path breaks."""
    payload = {
        "resource": "read",
        "path": rel_path,
        "files": [reader_file_token_from_stat("source", source, status)],
    }
    digest = hashlib.sha256(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")).hexdigest()
    return f'"reader-read-{digest}"'


def reader_resource_etag(vault: Vault, rel_path: str, resource: str) -> str:
    if resource == "read":
        source = vault.document_path(rel_path)
        try:
            status: os.stat_result | None = source.stat()
        except FileNotFoundError:
            status = None
        return reader_read_etag(rel_path, source, status)
    elif resource == "annotations":
        files = [
            reader_file_token("source", annotation_document_path(vault, rel_path)),
            reader_file_token("sidecar", annotations_path_for(vault, rel_path)),
        ]
    elif resource == "bookmarks":
        files = [
            reader_file_token("source", bookmark_document_path(vault, rel_path)),
            reader_file_token("sidecar", bookmarks_path_for(vault, rel_path)),
        ]
    elif resource == "ai_memory":
        files = [
            reader_file_token("source", memory_source_document(vault, rel_path)),
            reader_file_token("sidecar", memory_path_for(vault, rel_path)),
        ]
    else:
        raise ValueError(f"Unsupported reader resource: {resource}")
    payload = {"resource": resource, "path": rel_path, "files": files}
    digest = hashlib.sha256(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")).hexdigest()
    return f'"reader-{resource}-{digest}"'


def etag_matches(if_none_match: str | None, etag: str) -> bool:
    if not if_none_match:
        return False
    return "*" in {tag.strip() for tag in if_none_match.split(",")} or etag in {
        tag.strip() for tag in if_none_match.split(",")
    }


def set_reader_cache_headers(response: Response, etag: str) -> None:
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = READER_CACHE_CONTROL


def not_modified_response(etag: str, timing_name: str, started_at: float) -> Response:
    response = Response(status_code=304)
    set_reader_cache_headers(response, etag)
    set_server_timing(response, timing_name, started_at)
    return response


def reader_resource_fingerprint(root: str) -> tuple[tuple[str, int, int], ...]:
    root_path = Path(root)
    entries = list(scan_fingerprint(root_path))
    sidecar_root = root_path / ".airead"
    if not sidecar_root.exists():
        return tuple(sorted(entries))
    for path in sidecar_root.rglob("*"):
        if not path.is_file():
            continue
        if not (
            path.name.endswith(".annotations.json")
            or path.name.endswith(".bookmarks.json")
            or path.name.endswith(".chat.md")
        ):
            continue
        try:
            rel_path = path.relative_to(root_path).as_posix()
            status = path.stat()
        except OSError:
            continue
        entries.append((rel_path, status.st_mtime_ns, status.st_size))
    return tuple(sorted(entries))


path_registry = PathRegistry()


VIEW_ONLY_MEDIA_TYPES = {
    ".csv": "text/csv; charset=utf-8",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".htm": "text/html; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".pdf": "application/pdf",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}

HTML_VIEW_ONLY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'none'; "
        "img-src 'self' data: blob:; "
        "style-src 'self' 'unsafe-inline'; "
        "font-src 'self' data:; "
        "script-src 'none'; "
        "connect-src 'none'; "
        "frame-src 'none'; "
        "form-action 'none'; "
        "base-uri 'none'; "
        "object-src 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
}


def vault_error(exc: VaultError) -> HTTPException:
    return HTTPException(status_code=400, detail=str(exc))


def get_vault(vault_id: str = Query(..., min_length=1)) -> Vault:
    try:
        return vault_from_id(vault_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


VaultDep = Annotated[Vault, Depends(get_vault)]


def conflict_error(exc: VaultConflictError) -> HTTPException:
    return HTTPException(status_code=409, detail={
        "current_version_token": exc.current_version_token,
        "current_etag": exc.current_etag,
        "conflict_kind": exc.conflict_kind,
    })


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "regex_search": "available" if rg_available() else "unavailable"}


@app.get("/api/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.get("/api/tags", response_model=TagListResult)
def tags(vault: VaultDep) -> TagListResult:
    try:
        index = vault.tag_index()
        return TagListResult(
            tags=sorted(
                [TagCount(tag=tag, count=len(paths)) for tag, paths in index.items()],
                key=lambda tc: (-tc.count, tc.tag),
            )
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/tags/{tag}/documents", response_model=TagDocumentsResult)
def tag_documents(tag: str, vault: VaultDep) -> TagDocumentsResult:
    try:
        index = vault.tag_index()
        return TagDocumentsResult(tag=tag, paths=index.get(tag.lower(), []))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/facets", response_model=FacetListResult)
def facets(vault: VaultDep) -> FacetListResult:
    try:
        counts = vault.facet_keys()
        return FacetListResult(
            facets=sorted(
                [FacetKey(key=key, count=count) for key, count in counts.items()],
                key=lambda fk: (-fk.count, fk.key),
            )
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/frontmatter/{field}/values", response_model=FrontmatterFieldValuesResult)
def frontmatter_field_values(field: str, vault: VaultDep) -> FrontmatterFieldValuesResult:
    try:
        index = vault.frontmatter_field_values(field)
        return FrontmatterFieldValuesResult(
            field=field,
            values=sorted(
                [
                    FrontmatterValueCount(
                        value=v,
                        count=len(data["paths"]),
                        sources=data["sources"],
                        paths=data["paths"],
                    )
                    for v, data in index.items()
                ],
                key=lambda vc: (-vc.count, vc.value),
            ),
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/metadata", response_model=MetadataResult)
def metadata(vault: VaultDep, path: str = Query(..., min_length=1)) -> MetadataResult:
    try:
        return MetadataResult(path=path, fields=vault.document_metadata(path))
    except VaultError as exc:
        raise vault_error(exc) from exc


def build_document_detail(vault: Vault, vault_id: str, rel_path: str) -> DocumentDetail:
    summary, version_token, size = vault.document_detail(rel_path)
    return DocumentDetail(
        id=document_id_for(vault_id, rel_path),
        vault_id=vault_id,
        version_token=version_token,
        size=size,
        summary=summary,
    )


@app.get("/api/documents", response_model=DocumentDetail)
def document_by_path(vault: VaultDep, path: str = Query(..., min_length=1)) -> DocumentDetail:
    """Document detail by path; returns the stable ``id`` so the FE can mint
    ``/documents/$id`` links from a scan list it already holds."""
    try:
        return build_document_detail(vault, vault_id_for(vault.root), path)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/documents/{document_id}", response_model=DocumentDetail)
def document_by_id(document_id: str) -> DocumentDetail:
    """Document detail by stable id (self-contained: the id carries the signed
    vault identity, so this route takes no ``vault_id`` query param)."""
    try:
        vault, vault_id, rel_path = document_from_id(document_id)
        return build_document_detail(vault, vault_id, rel_path)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/documents/{document_id}/versions", response_model=DocumentVersionsResult)
def document_versions(document_id: str) -> DocumentVersionsResult:
    """Version history for a document (BE H-30). Opt-in per vault; when off, a
    document is simply its own only version."""
    try:
        vault, vault_id, rel_path = document_from_id(document_id)
        base_summary = vault.document_summary(vault.safe_path(rel_path, TEXT_DOC_EXTENSIONS))
        enabled = versions_enabled(vault.root)
        group = discover_versions(vault.scan().documents, base_summary.path) if enabled else [base_summary]
        versions = [
            DocumentVersion(
                id=document_id_for(vault_id, doc.path),
                path=doc.path,
                name=doc.name,
                version_label=split_version(Path(doc.path).stem)[1],
                is_current=doc.path == base_summary.path,
            )
            for doc in group
        ]
        return DocumentVersionsResult(
            document_id=document_id,
            slug=slug_key(split_version(Path(base_summary.path).stem)[0]),
            enabled=enabled,
            versions=versions,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/backlinks", response_model=BacklinkResult)
def backlinks(
    vault: VaultDep,
    path: str = Query(..., min_length=1),
) -> BacklinkResult:
    try:
        index = vault.backlink_index()
        return BacklinkResult(path=path, backlinks=index.get(path, []))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/links", response_model=DocumentLinksResult)
def document_links(
    vault: VaultDep,
    path: str = Query(..., min_length=1),
) -> DocumentLinksResult:
    try:
        links = vault.outgoing_links(path)
        return DocumentLinksResult(
            path=path,
            links=[OutgoingLink(link=link, resolved=resolved) for link, resolved in links],
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/links/resolve", response_model=LinkResolveResult)
def resolve_link(
    vault: VaultDep,
    link: str = Query(..., min_length=1),
    from_path: str | None = Query(default=None),
) -> LinkResolveResult:
    try:
        resolved = vault.resolve_wikilink(link, from_path=from_path)
        return LinkResolveResult(link=link, resolved=resolved)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/recents", response_model=RecentsResult)
def recents(
    vault: VaultDep,
    limit: int = Query(20, ge=1, le=RECENTS_MAX),
) -> RecentsResult:
    try:
        entries = read_recents(vault, limit=limit)
        return RecentsResult(entries=[RecentEntry(**e) for e in entries])
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/recents", response_model=RecentEntry)
def record_recent_document(request: RecentRequest, vault: VaultDep) -> RecentEntry:
    """Record that a document was opened. GET /api/read does not record it,
    because clients also read documents they only prefetch."""
    try:
        vault.document_path(request.path)
        return RecentEntry(**record_recent(vault, request.path))
    except VaultError as exc:
        raise vault_error(exc) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not record recent document: {exc}") from exc


@app.get("/api/pins", response_model=PinsResult)
def list_pins(vault: VaultDep) -> PinsResult:
    try:
        return PinsResult(pins=read_pins(vault))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/pins", response_model=PinsResult)
def pin(request: PinRequest, vault: VaultDep) -> PinsResult:
    try:
        return PinsResult(pins=add_pin(vault, request.path))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/pins", response_model=PinsResult)
def unpin(vault: VaultDep, path: str = Query(..., min_length=1)) -> PinsResult:
    try:
        return PinsResult(pins=remove_pin(vault, path))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/notebooks", response_model=NotebookListResult)
def notebooks_list(vault: VaultDep) -> NotebookListResult:
    try:
        return NotebookListResult(notebooks=list_notebooks(vault))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/notebooks", response_model=Notebook)
def notebooks_create(request: NotebookCreateRequest, vault: VaultDep) -> Notebook:
    try:
        return create_notebook(vault, request.name, request.paths)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.patch("/api/notebooks/{notebook_id}", response_model=Notebook)
def notebooks_update(notebook_id: str, request: NotebookUpdateRequest, vault: VaultDep) -> Notebook:
    try:
        return update_notebook(vault, notebook_id, name=request.name, paths=request.paths)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/notebooks/{notebook_id}", response_model=NotebookListResult)
def notebooks_delete(notebook_id: str, vault: VaultDep) -> NotebookListResult:
    try:
        delete_notebook(vault, notebook_id)
        return NotebookListResult(notebooks=list_notebooks(vault))
    except VaultError as exc:
        raise vault_error(exc) from exc


def board_error(exc: VaultError) -> HTTPException:
    if isinstance(exc, (BoardNotFound, VersionNotFound)):
        return HTTPException(status_code=404, detail=str(exc))
    if isinstance(exc, BoardConflict):
        return HTTPException(status_code=409, detail=str(exc))
    if isinstance(exc, BoardTooLarge):
        return HTTPException(status_code=413, detail=str(exc))
    return vault_error(exc)


@app.get("/api/boards", response_model=BoardListResult)
def boards_list(vault: VaultDep) -> BoardListResult:
    try:
        return BoardListResult(boards=list_boards(vault))
    except VaultError as exc:
        raise board_error(exc) from exc


@app.get("/api/boards/{name}", response_model=BoardDoc)
def boards_get(name: str, vault: VaultDep) -> BoardDoc:
    try:
        return get_board(vault, name)
    except VaultError as exc:
        raise board_error(exc) from exc


@app.put("/api/boards/{name}", response_model=BoardSaveResult)
def boards_save(name: str, request: BoardSaveRequest, vault: VaultDep) -> BoardSaveResult:
    try:
        result = save_board(vault, name, request.snapshot, request.base_revision)
        board_history.checkpoint_if_due(vault, name, request.snapshot)
        return result
    except VaultError as exc:
        raise board_error(exc) from exc


@app.delete("/api/boards/{name}", response_model=BoardListResult)
def boards_delete(name: str, vault: VaultDep) -> BoardListResult:
    try:
        delete_board(vault, name)
        board_history.delete_history(vault, name)
        return BoardListResult(boards=list_boards(vault))
    except VaultError as exc:
        raise board_error(exc) from exc


@app.get("/api/boards/{name}/versions", response_model=BoardVersionList)
def boards_versions(name: str, vault: VaultDep) -> BoardVersionList:
    try:
        get_board(vault, name)
        return BoardVersionList(versions=board_history.list_versions(vault, name))
    except VaultError as exc:
        raise board_error(exc) from exc


@app.post("/api/boards/{name}/versions", response_model=BoardVersion)
def boards_version_create(name: str, request: BoardVersionCreate, vault: VaultDep) -> BoardVersion:
    """Name the board's current saved state as a version (never pruned)."""
    try:
        board = get_board(vault, name)
        version = board_history.commit(vault, name, board.snapshot, "named", request.message.strip())
        assert version is not None  # named versions are always recorded
        return version
    except VaultError as exc:
        raise board_error(exc) from exc


@app.post("/api/boards/{name}/versions/{version_id}/restore", response_model=BoardDoc)
def boards_version_restore(name: str, version_id: int, request: BoardRestoreRequest, vault: VaultDep) -> BoardDoc:
    """Make an old version current. The state being replaced is checkpointed
    first, so a restore can itself be undone from history."""
    try:
        current = get_board(vault, name)
        document = board_history.load_version(vault, name, version_id)
        board_history.commit(vault, name, current.snapshot, "auto", f"Before restoring version {version_id}")
        snapshot = {"document": document}
        save_board(vault, name, snapshot, request.base_revision)
        board_history.commit(vault, name, snapshot, "restore", f"Restored version {version_id}")
        return get_board(vault, name)
    except VaultError as exc:
        raise board_error(exc) from exc


@app.post("/api/export/pdf", response_class=Response, responses={200: {"content": {"application/pdf": {}}}})
def export_pdf(request: BoardPdfRequest) -> Response:
    """Print a board export document (HTML with CSS @page sizes) to a vector PDF."""
    try:
        return Response(content=render_pdf(request.html), media_type="application/pdf")
    except PdfRejected as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PdfUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/git/history", response_model=GitHistoryResult)
def git_history_route(
    vault: VaultDep,
    path: str = Query(..., min_length=1),
    limit: int = Query(default=50, ge=1, le=500),
) -> GitHistoryResult:
    commits = git_log(vault.root, path, limit=limit)
    return GitHistoryResult(
        path=path,
        commits=[GitCommit(**c) for c in commits],
    )


@app.get("/api/git/blame", response_model=GitBlameResult)
def git_blame_route(
    vault: VaultDep,
    path: str = Query(..., min_length=1),
) -> GitBlameResult:
    raw_lines = git_blame(vault.root, path)
    return GitBlameResult(
        path=path,
        lines=[
            GitBlameLine(
                line_number=ln["line_number"],
                commit_hash=ln["commit_hash"],
                author=ln.get("author", ""),
                date=ln.get("date", ""),
                content=ln["content"],
            )
            for ln in raw_lines
        ],
    )


@app.post("/api/files/move", response_model=FileMoveResult)
def files_move(request: FileMoveRequest, vault: VaultDep) -> FileMoveResult:
    try:
        result = move_file(vault, request.path, request.new_path)
        invalidate_scan_fingerprint(vault.root)
        log_emit(vault.root, "move", path=request.path, detail={"new_path": request.new_path})
        return FileMoveResult(**result)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/files/rename", response_model=FileMoveResult)
def files_rename(request: FileMoveRequest, vault: VaultDep) -> FileMoveResult:
    try:
        result = move_file(vault, request.path, request.new_path)
        invalidate_scan_fingerprint(vault.root)
        log_emit(vault.root, "rename", path=request.path, detail={"new_path": request.new_path})
        return FileMoveResult(**result)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/files/copy", response_model=FileMoveResult)
def files_copy(request: FileMoveRequest, vault: VaultDep) -> FileMoveResult:
    try:
        result = copy_file(vault, request.path, request.new_path)
        invalidate_scan_fingerprint(vault.root)
        log_emit(vault.root, "copy", path=request.path, detail={"new_path": request.new_path})
        return FileMoveResult(**result)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/folders/create", response_model=FolderCreateResult)
def folders_create(request: FolderCreateRequest, vault: VaultDep) -> FolderCreateResult:
    try:
        result = create_directory(vault, request.path)
        invalidate_scan_fingerprint(vault.root)
        log_emit(vault.root, "mkdir", path=request.path)
        return FolderCreateResult(**result)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/files/delete", response_model=FileDeleteResult)
def files_delete(request: FileDeleteRequest, vault: VaultDep) -> FileDeleteResult:
    try:
        result = delete_file(vault, request.path)
        invalidate_scan_fingerprint(vault.root)
        remove_file_from_index(vault.root, result["path"])
        log_emit(vault.root, "delete", path=request.path)
        return FileDeleteResult(**result)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/files/content", response_model=FileContentResult)
def files_content(vault: VaultDep, path: str = Query(..., min_length=1)) -> FileContentResult:
    """Raw text read for the Editor workspace (no frontmatter split)."""
    try:
        return FileContentResult(**read_text_file(vault, path))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/files/write", response_model=FileWriteResult)
def files_write(request: FileWriteRequest, vault: VaultDep) -> FileWriteResult:
    try:
        result = write_file(vault, request.path, request.content, request.expected_mtime_ns)
    except WriteConflictError as exc:
        raise HTTPException(status_code=409, detail={
            "conflict_kind": exc.conflict_kind,
            "current_mtime_ns": exc.current_mtime_ns,
            "current_sha256": exc.current_sha256,
        }) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc
    rel_path = result["path"]
    invalidate_scan_fingerprint(vault.root)
    revalidate_annotations(vault, rel_path, request.content)
    indexed = index_single_file(vault.root, rel_path, pin=False)
    log_emit(vault.root, "write", path=rel_path, detail={
        "size": result["size"], "created": result["created"], "indexed": indexed,
    })
    return FileWriteResult(
        **result,
        version_token=compute_version_token(vault.root / rel_path),
        indexed=indexed,
    )


@app.post("/api/scan", response_model=ScanResult)
def scan(request: ScanRequest) -> ScanResult:
    from_device = device_scope.current() is not None
    try:
        vault = Vault.from_input(request.path, prefer_ai_docs=request.prefer_ai_docs)
        # Signed before the folder is walked: for a phone or tablet this refuses a
        # folder the PC does not share.
        vault_id = vault_id_for(vault.root)
        result = vault.scan().model_copy(update={"vault_id": vault_id})
        if not from_device:
            # The list of saved folders is the PC's own; a device's scan leaves it alone.
            path_registry.record(
                path=request.path,
                normalized_path=normalize_input_path(request.path),
                vault_root=str(vault.root),
                prefer_ai_docs=request.prefer_ai_docs,
            )
        return result
    except VaultError as exc:
        if from_device:
            # The same answer as for a folder that is not shared, so a device cannot
            # learn which other paths exist on the PC.
            raise FolderNotShared() from exc
        raise vault_error(exc) from exc


@app.get("/api/paths", response_model=PathRegistryResult)
def paths() -> PathRegistryResult:
    """The saved folders. A phone or tablet sees only the ones the PC shares."""
    saved = path_registry.list()
    if device_scope.current() is None:
        return saved
    return PathRegistryResult(paths=[entry for entry in saved.paths if device_scope.is_shared(entry.vault_root)])


@app.delete("/api/paths", response_model=PathRegistryResult)
def remove_path(path: str = Query(..., min_length=1), vault_root: str | None = None) -> PathRegistryResult:
    return path_registry.remove(path, vault_root)


@app.post("/api/folders/open", response_model=FolderOpenResult)
def folder_open(request: FolderOpenRequest) -> FolderOpenResult:
    try:
        result = open_folder(request.path)
        return FolderOpenResult(path=result.path, opener=result.opener)
    except VaultError as exc:
        raise vault_error(exc) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not open folder: {exc}") from exc


@app.post("/api/folders/pick", response_model=FolderPickResult)
def folder_pick(request: FolderPickRequest) -> FolderPickResult:
    try:
        result = pick_folder(request.start_path)
        return FolderPickResult(path=result.path, picker=result.picker)
    except FolderPickCancelled as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not pick folder: {exc}") from exc


@app.get("/api/tree", response_model=ScanResult)
def tree(vault: VaultDep) -> ScanResult:
    try:
        return vault.scan().model_copy(update={"vault_id": vault_id_for(vault.root)})
    except VaultError as exc:
        raise vault_error(exc) from exc


def vault_fingerprint_digest(root: str) -> tuple[str, list[dict[str, object]]]:
    """One fingerprint formula shared by /api/fingerprint and /api/indexing so
    the two endpoints report the same `fingerprint` string for the same state."""
    files: list[dict[str, object]] = [
        {"path": path, "mtime_ns": mtime_ns, "size": size}
        for path, mtime_ns, size in reader_resource_fingerprint(root)
    ]
    digest = hashlib.sha256(
        json.dumps(files, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ).hexdigest()
    return digest, files


@app.get("/api/fingerprint", response_model=VaultFingerprintResult)
def fingerprint(vault: VaultDep) -> VaultFingerprintResult:
    try:
        digest, files = vault_fingerprint_digest(str(vault.root))
        return VaultFingerprintResult(fingerprint=digest, files=files)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/indexing", response_model=IndexingStatus)
def indexing(vault: VaultDep) -> IndexingStatus:
    """Read-only Search-4 index status for the `/indexing` page (Phase 1.2).
    No extraction jobs, no rebuild — reports healthy / missing / stale."""
    try:
        status = index_status(vault.root)
        digest, _ = vault_fingerprint_digest(str(vault.root))
        return status.model_copy(update={"fingerprint": digest})
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/read", response_model=ReadResult)
def read(
    vault: VaultDep,
    response: Response,
    path: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> ReadResult | Response:
    started_at = time.perf_counter()
    try:
        source = vault.document_path(path)
        try:
            status = source.stat()
        except FileNotFoundError as exc:  # deleted between resolve and stat (TOCTOU)
            raise VaultError(f"File not found: {path}") from exc
        etag = reader_read_etag(path, source, status)
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "read", started_at)
        result = vault.read(path, source=source, stat=status)
        set_reader_cache_headers(response, etag)
        set_server_timing(response, "read", started_at)
        # No recents write here: a read is also what a prefetch does. A client
        # that opens a document says so with POST /api/recents.
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/assets")
def asset(vault: VaultDep, path: str = Query(..., min_length=1)) -> FileResponse:
    try:
        return FileResponse(vault.asset_path(path))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/html-stylesheets", response_model=HtmlStylesheetMapResult)
def html_stylesheets(vault: VaultDep, path: str = Query(..., min_length=1)) -> HtmlStylesheetMapResult:
    return HtmlStylesheetMapResult(
        path=path,
        stylesheets=[
            HtmlStylesheetAsset(href=href, local_path=local_path)
            for href, local_path in vault.html_stylesheet_map(path)
        ],
    )


@app.get("/api/files")
def file(vault: VaultDep, path: str = Query(..., min_length=1)) -> FileResponse:
    try:
        target = vault.document_file_path(path)
        suffix = target.suffix.lower()
        return FileResponse(
            target,
            media_type=VIEW_ONLY_MEDIA_TYPES.get(suffix),
            filename=target.name,
            content_disposition_type="inline",
            headers=HTML_VIEW_ONLY_HEADERS if suffix in {".html", ".htm"} else None,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/files/open", response_model=FileOpenResult)
def file_open(request: FileOpenRequest, vault: VaultDep) -> FileOpenResult:
    try:
        target = vault.document_path(request.path)
        result = open_file(target)
        return FileOpenResult(path=result.path, opener=result.opener)
    except VaultError as exc:
        raise vault_error(exc) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not open file: {exc}") from exc


@app.get("/api/search", response_model=SearchResultPage)
def search(
    vault: VaultDep,
    q: str = Query(..., min_length=1),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    scope: str = Query("vault", pattern="^(vault|folder|document|saved-set)$"),
    scope_path: str | None = Query(default=None, min_length=1),
    scope_folder: str | None = Query(default=None, min_length=1),
    paths: list[str] | None = Query(default=None),
    source: str | None = Query(default=None, min_length=1),
    extension: str | None = Query(default=None, min_length=1),
    match_kind: str | None = Query(default=None, pattern="^(title|heading|body|all)$"),
    mode: str = Query("fts", pattern="^(fts|exact|regex)$"),
) -> SearchResultPage:
    try:
        scope_path_filter = scope_path if scope == "document" else None
        scope_folder_filter = scope_folder if scope == "folder" else None
        path_filters = paths if scope == "saved-set" else None
        if mode in ("exact", "regex"):
            try:
                return rg_search(
                    vault.root,
                    q,
                    limit=limit,
                    offset=offset,
                    mode=mode,
                    scope_path=scope_path_filter,
                    scope_folder=scope_folder_filter,
                    extension=extension,
                )
            except RgUnavailable as exc:
                raise HTTPException(status_code=501, detail=str(exc)) from exc
        return vault.search_page(
            q,
            limit=limit,
            offset=offset,
            scope_path=scope_path_filter,
            scope_folder=scope_folder_filter,
            paths=path_filters,
            source=source,
            extension=extension,
            match_kind=match_kind,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/retrieve", response_model=RetrieveResult)
def retrieve_route(request: RetrieveRequest, vault: VaultDep) -> RetrieveResult:
    """B-6 — FTS-backed ranked passages as the stable Citation contract."""
    try:
        return retrieve(vault, request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/annotations/vault", response_model=VaultAnnotationListResult)
def annotations_vault(vault: VaultDep) -> VaultAnnotationListResult:
    try:
        return read_vault_annotations(vault)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/annotations/by-tag", response_model=VaultAnnotationListResult)
def annotations_by_tag(
    vault: VaultDep,
    tag: str = Query(..., min_length=1),
) -> VaultAnnotationListResult:
    try:
        tag_map = vault.tag_index()
        paths = tag_map.get(tag.lower(), [])
        return read_vault_annotations(vault, paths=paths)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/annotations", response_model=AnnotationListResult)
def annotations(
    vault: VaultDep,
    response: Response,
    path: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> AnnotationListResult | Response:
    started_at = time.perf_counter()
    try:
        etag = reader_resource_etag(vault, path, "annotations")
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "annotations", started_at)
        result = read_annotations(vault, path)
        set_reader_cache_headers(response, etag)
        set_server_timing(response, "annotations", started_at)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/annotations", response_model=AnnotationListResult)
def annotation_create(request: AnnotationCreateRequest, vault: VaultDep) -> AnnotationListResult:
    try:
        return create_annotation(vault, request)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.patch("/api/annotations/{annotation_id}", response_model=AnnotationListResult)
def annotation_patch(
    annotation_id: str,
    request: AnnotationUpdateRequest,
    vault: VaultDep,
    path: str = Query(..., min_length=1),
) -> AnnotationListResult:
    try:
        return patch_annotation(vault, path, annotation_id, request)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/annotations/{annotation_id}", response_model=AnnotationListResult)
def annotation_delete(
    annotation_id: str,
    vault: VaultDep,
    path: str = Query(..., min_length=1),
    document_version: str | None = Query(default=None),
) -> AnnotationListResult:
    try:
        return delete_annotation(vault, path, annotation_id, document_version)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/bookmarks", response_model=BookmarkListResult)
def bookmarks(
    vault: VaultDep,
    response: Response,
    path: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> BookmarkListResult | Response:
    started_at = time.perf_counter()
    try:
        etag = reader_resource_etag(vault, path, "bookmarks")
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "bookmarks", started_at)
        result = read_bookmarks(vault, path)
        set_reader_cache_headers(response, etag)
        set_server_timing(response, "bookmarks", started_at)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/bookmarks", response_model=BookmarkListResult)
def bookmark_create(request: BookmarkCreateRequest, vault: VaultDep) -> BookmarkListResult:
    try:
        return create_bookmark(vault, request)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.patch("/api/bookmarks/{bookmark_id}", response_model=BookmarkListResult)
def bookmark_patch(
    bookmark_id: str,
    request: BookmarkUpdateRequest,
    vault: VaultDep,
    path: str = Query(..., min_length=1),
) -> BookmarkListResult:
    try:
        return patch_bookmark(vault, path, bookmark_id, request)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/bookmarks/{bookmark_id}", response_model=BookmarkListResult)
def bookmark_delete(
    bookmark_id: str,
    vault: VaultDep,
    path: str = Query(..., min_length=1),
    document_version: str | None = Query(default=None),
) -> BookmarkListResult:
    try:
        return delete_bookmark(vault, path, bookmark_id, document_version)
    except VaultConflictError as exc:
        raise conflict_error(exc) from exc
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/compare", response_model=CompareResult)
def compare(
    vault: VaultDep,
    path: str | None = Query(default=None, min_length=1),
    files: list[str] | None = Query(default=None),
    mode: str = "side-by-side",
    sync_scroll: bool = True,
    max_panes: int = Query(3, ge=2, le=12),
    version_pair: bool = False,
) -> CompareResult:
    try:
        if files:
            return vault.compare_selected(files, mode=mode, sync_scroll=sync_scroll)
        if not path:
            raise VaultError("Path or files are required")
        if version_pair:
            return vault.compare_versions(path, sync_scroll=sync_scroll, max_panes=max_panes, mode=mode)
        return vault.compare_siblings(path, sync_scroll=sync_scroll, max_panes=max_panes, mode=mode)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/agents", response_model=list[AgentInfo])
def ai_agents() -> list[AgentInfo]:
    return list_agents()


@app.post("/api/ai/pack", response_model=AIPackResult)
def ai_pack(request: AIPackRequest, vault: VaultDep) -> AIPackResult:
    try:
        return build_context_pack(vault, request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/sessions", response_model=AISessionListResult)
def ai_sessions(vault: VaultDep) -> AISessionListResult:
    try:
        return list_sessions(vault)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/sessions", response_model=AISessionReadResult)
def ai_session_create(request: AISessionCreateRequest, vault: VaultDep) -> AISessionReadResult:
    try:
        return create_session(vault, request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/sessions/{session_id}", response_model=AISessionReadResult)
def ai_session_read(session_id: str, vault: VaultDep) -> AISessionReadResult:
    try:
        return read_session(vault, session_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/memory", response_model=AIMemoryReadResult)
def ai_memory(
    vault: VaultDep,
    response: Response,
    path: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> AIMemoryReadResult | Response:
    started_at = time.perf_counter()
    try:
        etag = reader_resource_etag(vault, path, "ai_memory")
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "ai_memory", started_at)
        result = read_memory(vault, path)
        set_reader_cache_headers(response, etag)
        set_server_timing(response, "ai_memory", started_at)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/memory/promote", response_model=AIMemoryPromoteResult)
def ai_memory_promote(request: AIMemoryAppendRequest, vault: VaultDep) -> AIMemoryPromoteResult:
    try:
        saved = append_memory_turn(
            vault,
            request.path,
            request.agent,
            request.user_prompt,
            request.assistant_response,
            request.current_section,
        )
        indexed = index_single_file(vault.root, saved.memory_path)
        log_emit(vault.root, "memory_promote", path=request.path, detail={"indexed": indexed})
        return AIMemoryPromoteResult(
            path=saved.path,
            memory_path=saved.memory_path,
            saved=saved.saved,
            indexed=indexed,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/memory", response_model=AIMemoryAppendResult)
def ai_memory_append(request: AIMemoryAppendRequest, vault: VaultDep) -> AIMemoryAppendResult:
    try:
        return append_memory_turn(
            vault,
            request.path,
            request.agent,
            request.user_prompt,
            request.assistant_response,
            request.current_section,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/run", response_model=AIRunResult)
def ai_run(request: AIRunRequest, vault: VaultDep) -> AIRunResult:
    try:
        pack = build_context_pack(vault, request)
        result = run_agent(request.agent, pack.context_markdown, cwd=str(vault.root))
        log_emit(vault.root, "ask", detail={"agent": request.agent, "mode": pack.mode})
        return finalize_run(vault, request, pack, result)
    except VaultError as exc:
        raise vault_error(exc) from exc


def finalize_run(vault: Vault, request: AIRunRequest, pack: AIPackResult, final_result: AgentRun) -> AIRunResult:
    memory_saved = False
    memory_path = None
    session_saved = False
    session_id = None
    session_path = None
    if should_save_memory(
        save_requested=request.save_memory,
        mode=pack.mode,
        included_paths=pack.included_paths,
        timed_out=final_result.timed_out,
        exit_code=final_result.exit_code,
    ):
        saved = append_memory_turn(
            vault,
            pack.included_paths[0],
            request.agent,
            request.prompt,
            final_result.stdout,
            request.current_section,
        )
        memory_saved = saved.saved
        memory_path = saved.memory_path
    if request.save_session and not final_result.timed_out:
        session = append_session_turn(
            vault,
            session_id=request.session_id,
            scope=pack.mode,
            paths=pack.included_paths,
            agent=request.agent,
            user_prompt=request.prompt,
            assistant_response=final_result.stdout or final_result.stderr or "(no output)",
            current_section=request.current_section,
            exit_code=final_result.exit_code,
            duration_ms=final_result.duration_ms,
            token_usage=final_result.token_usage,
        )
        session_saved = True
        session_id = session.id
        session_path = session.session_path
    return AIRunResult(
        agent=request.agent,
        mode=pack.mode,
        included_paths=pack.included_paths,
        stdout=final_result.stdout,
        stderr=final_result.stderr,
        exit_code=final_result.exit_code,
        timed_out=final_result.timed_out,
        duration_ms=final_result.duration_ms,
        memory_saved=memory_saved,
        memory_path=memory_path,
        session_saved=session_saved,
        session_id=session_id,
        session_path=session_path,
        context_markdown=pack.context_markdown,
        token_usage=token_usage_dict(final_result.token_usage),
    )


def sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def sse_keepalive() -> str:
    return ": keepalive\n\n"


async def stream_agent_async(alias: str, context_markdown: str, cwd: str) -> AsyncIterator[AgentStreamEvent]:
    queue: asyncio.Queue[object] = asyncio.Queue()
    loop = asyncio.get_running_loop()

    def worker() -> None:
        try:
            for event in stream_agent(alias, context_markdown, cwd=cwd):
                loop.call_soon_threadsafe(queue.put_nowait, event)
        except BaseException as exc:
            loop.call_soon_threadsafe(queue.put_nowait, exc)
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()
    while True:
        item = await queue.get()
        if item is None:
            thread.join(timeout=0.1)
            break
        if isinstance(item, BaseException):
            raise item
        yield item


@app.post("/api/ai/run/stream")
async def ai_run_stream(request: AIRunRequest, vault: VaultDep) -> StreamingResponse:
    async def events():
        try:
            pack = build_context_pack(vault, request)
            yield sse_event("pack", pack.model_dump(mode="json"))
            final_result = None
            async for event in stream_agent_async(request.agent, pack.context_markdown, cwd=str(vault.root)):
                if event.stream == "keepalive":
                    yield sse_keepalive()
                    continue
                if event.result is None:
                    yield sse_event(event.stream, {"text": event.text})
                    continue
                final_result = event.result
            if final_result is None:
                raise VaultError("AI agent stream ended without a result")

            result = finalize_run(vault, request, pack, final_result)
            yield sse_event("result", result.model_dump(mode="json"))
        except VaultError as exc:
            yield sse_event("error", {"detail": str(exc)})

    return StreamingResponse(events(), media_type="text/event-stream")


@app.get("/api/log", response_model=VaultLogResult)
def vault_log(
    vault: VaultDep,
    limit: int = Query(100, ge=1, le=1000),
) -> VaultLogResult:
    entries = read_log(vault.root, limit=limit)
    return VaultLogResult(entries=entries, total=len(entries))


@app.post("/api/bundle")
def bundle(request: BundleRequest, vault: VaultDep) -> Response:
    try:
        if request.format == "zip":
            data = build_bundle_zip(vault, request.paths, title=request.title)
            return Response(
                content=data,
                media_type="application/zip",
                headers={"Content-Disposition": 'attachment; filename="bundle.zip"'},
            )
        data = build_bundle_html(vault, request.paths, title=request.title)
        return Response(
            content=data,
            media_type="text/html; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="bundle.html"'},
        )
    except VaultError as exc:
        raise vault_error(exc) from exc
