from __future__ import annotations

import asyncio
import hashlib
import json
import os
import threading
import time
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse

from .ai_agents import AgentRun, AgentStreamEvent, list_agents, run_agent, stream_agent
from .ai_agents import token_usage_dict
from .ai_context import build_context_pack
from .ai_memory import append_memory_turn, memory_path_for, read_memory, should_save_memory, source_document as memory_source_document
from .ai_sessions import append_session_turn, create_session, list_sessions, read_session
from .annotations import annotation_document_path, annotations_path_for, create_annotation, delete_annotation, patch_annotation, read_annotations
from .bookmarks import bookmark_document_path, bookmarks_path_for, create_bookmark, delete_bookmark, patch_bookmark, read_bookmarks
from .models import (
    AgentInfo,
    AnnotationCreateRequest,
    AnnotationListResult,
    AnnotationUpdateRequest,
    BookmarkCreateRequest,
    BookmarkListResult,
    BookmarkUpdateRequest,
    AIMemoryAppendRequest,
    AIMemoryAppendResult,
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
    PathRegistryResult,
    ReadResult,
    ScanRequest,
    ScanResult,
    SearchMatch,
    VaultFingerprintResult,
)
from .file_opener import open_file
from .folder_opener import open_folder
from .folder_picker import FolderPickCancelled, pick_folder
from .markdown_preview import render_markdown_preview, shutdown_markdown_preview_worker, warm_markdown_preview_worker
from .path_registry import PathRegistry
from .vault import Vault, VaultError, normalize_input_path, scan_fingerprint
from .vault_tokens import ensure_token_secret, vault_from_id, vault_id_for


DEFAULT_CORS_ORIGINS = [
    "http://127.0.0.1:5173",
    "http://localhost:5173",
]


def cors_origins() -> list[str]:
    raw = os.getenv("DOCS_WORKBENCH_CORS_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_CORS_ORIGINS
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    ensure_token_secret()
    warm_markdown_preview_worker()
    try:
        yield
    finally:
        shutdown_markdown_preview_worker()


app = FastAPI(title="Docs Workbench API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["ETag", "Server-Timing"],
)


READER_CACHE_CONTROL = "private, max-age=0, must-revalidate"


def elapsed_ms(started_at: float) -> float:
    return max(0.0, (time.perf_counter() - started_at) * 1000)


def timing_header(entries: Sequence[tuple[str, float]]) -> str:
    totals: dict[str, float] = {}
    for name, duration_ms in entries:
        totals[name] = totals.get(name, 0.0) + duration_ms
    return ", ".join(f"{name};dur={duration_ms:.2f}" for name, duration_ms in totals.items())


def set_server_timing(response: Response, name: str, started_at: float) -> None:
    response.headers["Server-Timing"] = timing_header([(name, elapsed_ms(started_at))])


def set_reader_server_timing(
    response: Response,
    name: str,
    started_at: float,
    timings: Sequence[tuple[str, float]] = (),
) -> None:
    entries = [(name, elapsed_ms(started_at)), *[(f"{name}_{label}", duration_ms) for label, duration_ms in timings]]
    response.headers["Server-Timing"] = timing_header(entries)


def reader_file_token(label: str, path: Path) -> dict[str, int | str | bool]:
    try:
        status = path.stat()
    except FileNotFoundError:
        return {"label": label, "path": path.as_posix(), "exists": False}
    return {
        "label": label,
        "path": path.as_posix(),
        "exists": True,
        "mtime_ns": status.st_mtime_ns,
        "size": status.st_size,
    }


def reader_resource_etag(vault: Vault, rel_path: str, resource: str) -> str:
    if resource == "read":
        files = [reader_file_token("source", vault.document_path(rel_path))]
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


def not_modified_response(
    etag: str,
    timing_name: str,
    started_at: float,
    timings: Sequence[tuple[str, float]] = (),
) -> Response:
    response = Response(status_code=304)
    set_reader_cache_headers(response, etag)
    set_reader_server_timing(response, timing_name, started_at, timings)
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


def get_vault(vault_id: str) -> Vault:
    try:
        return vault_from_id(vault_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


def vault_error(exc: VaultError) -> HTTPException:
    return HTTPException(status_code=400, detail=str(exc))


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/scan", response_model=ScanResult)
def scan(request: ScanRequest) -> ScanResult:
    try:
        vault = Vault.from_input(request.path, prefer_ai_docs=request.prefer_ai_docs)
        result = vault.scan().model_copy(update={"vault_id": vault_id_for(vault.root)})
        path_registry.record(
            path=request.path,
            normalized_path=normalize_input_path(request.path),
            vault_root=str(vault.root),
            prefer_ai_docs=request.prefer_ai_docs,
        )
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/paths", response_model=PathRegistryResult)
def paths() -> PathRegistryResult:
    return path_registry.list()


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
def tree(vault_id: str = Query(..., min_length=1)) -> ScanResult:
    try:
        vault = get_vault(vault_id)
        return vault.scan().model_copy(update={"vault_id": vault_id_for(vault.root)})
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/fingerprint", response_model=VaultFingerprintResult)
def fingerprint(response: Response, vault_id: str = Query(..., min_length=1)) -> VaultFingerprintResult:
    started_at = time.perf_counter()
    try:
        vault = get_vault(vault_id)
        files = [
            {"path": path, "mtime_ns": mtime_ns, "size": size}
            for path, mtime_ns, size in reader_resource_fingerprint(str(vault.root))
        ]
        digest = hashlib.sha256(json.dumps(files, separators=(",", ":"), sort_keys=True).encode("utf-8")).hexdigest()
        set_server_timing(response, "fingerprint", started_at)
        return VaultFingerprintResult(fingerprint=digest, files=files)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/read", response_model=ReadResult)
def read(
    response: Response,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> ReadResult | Response:
    started_at = time.perf_counter()
    timings: list[tuple[str, float]] = []
    try:
        vault = get_vault(vault_id)
        etag_started_at = time.perf_counter()
        etag = reader_resource_etag(vault, path, "read")
        timings.append(("etag", elapsed_ms(etag_started_at)))
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "read", started_at, timings)
        parse_started_at = time.perf_counter()
        result = vault.read(path)
        timings.append(("parse", elapsed_ms(parse_started_at)))
        preview_started_at = time.perf_counter()
        preview = render_markdown_preview(vault, vault_id, result)
        result = preview.document
        preview_elapsed_ms = elapsed_ms(preview_started_at)
        if preview.status != "skipped":
            timings.append((f"rendered_html_{preview.status}", preview_elapsed_ms))
        set_reader_cache_headers(response, etag)
        set_reader_server_timing(response, "read", started_at, timings)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/assets")
def asset(path: str = Query(..., min_length=1), vault_id: str = Query(..., min_length=1)) -> FileResponse:
    try:
        return FileResponse(get_vault(vault_id).asset_path(path))
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/files")
def file(path: str = Query(..., min_length=1), vault_id: str = Query(..., min_length=1)) -> FileResponse:
    try:
        target = get_vault(vault_id).document_file_path(path)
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
def file_open(request: FileOpenRequest, vault_id: str = Query(..., min_length=1)) -> FileOpenResult:
    try:
        target = get_vault(vault_id).document_path(request.path)
        result = open_file(target)
        return FileOpenResult(path=result.path, opener=result.opener)
    except VaultError as exc:
        raise vault_error(exc) from exc
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Could not open file: {exc}") from exc


@app.get("/api/search", response_model=list[SearchMatch])
def search(q: str = Query(..., min_length=1), vault_id: str = Query(..., min_length=1)) -> list[SearchMatch]:
    try:
        return get_vault(vault_id).search(q)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/annotations", response_model=AnnotationListResult)
def annotations(
    response: Response,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> AnnotationListResult | Response:
    started_at = time.perf_counter()
    timings: list[tuple[str, float]] = []
    try:
        vault = get_vault(vault_id)
        etag_started_at = time.perf_counter()
        etag = reader_resource_etag(vault, path, "annotations")
        timings.append(("etag", elapsed_ms(etag_started_at)))
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "annotations", started_at, timings)
        result = read_annotations(vault, path, timings)
        set_reader_cache_headers(response, etag)
        set_reader_server_timing(response, "annotations", started_at, timings)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/annotations", response_model=AnnotationListResult)
def annotation_create(request: AnnotationCreateRequest, vault_id: str = Query(..., min_length=1)) -> AnnotationListResult:
    try:
        return create_annotation(get_vault(vault_id), request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.patch("/api/annotations/{annotation_id}", response_model=AnnotationListResult)
def annotation_patch(
    annotation_id: str,
    request: AnnotationUpdateRequest,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
) -> AnnotationListResult:
    try:
        return patch_annotation(get_vault(vault_id), path, annotation_id, request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/annotations/{annotation_id}", response_model=AnnotationListResult)
def annotation_delete(
    annotation_id: str,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
) -> AnnotationListResult:
    try:
        return delete_annotation(get_vault(vault_id), path, annotation_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/bookmarks", response_model=BookmarkListResult)
def bookmarks(
    response: Response,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> BookmarkListResult | Response:
    started_at = time.perf_counter()
    timings: list[tuple[str, float]] = []
    try:
        vault = get_vault(vault_id)
        etag_started_at = time.perf_counter()
        etag = reader_resource_etag(vault, path, "bookmarks")
        timings.append(("etag", elapsed_ms(etag_started_at)))
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "bookmarks", started_at, timings)
        result = read_bookmarks(vault, path, timings)
        set_reader_cache_headers(response, etag)
        set_reader_server_timing(response, "bookmarks", started_at, timings)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/bookmarks", response_model=BookmarkListResult)
def bookmark_create(request: BookmarkCreateRequest, vault_id: str = Query(..., min_length=1)) -> BookmarkListResult:
    try:
        return create_bookmark(get_vault(vault_id), request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.patch("/api/bookmarks/{bookmark_id}", response_model=BookmarkListResult)
def bookmark_patch(
    bookmark_id: str,
    request: BookmarkUpdateRequest,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
) -> BookmarkListResult:
    try:
        return patch_bookmark(get_vault(vault_id), path, bookmark_id, request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.delete("/api/bookmarks/{bookmark_id}", response_model=BookmarkListResult)
def bookmark_delete(
    bookmark_id: str,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
) -> BookmarkListResult:
    try:
        return delete_bookmark(get_vault(vault_id), path, bookmark_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/compare", response_model=CompareResult)
def compare(
    path: str | None = Query(default=None, min_length=1),
    files: list[str] | None = Query(default=None),
    vault_id: str = Query(..., min_length=1),
    mode: str = "side-by-side",
    sync_scroll: bool = True,
    max_panes: int = Query(3, ge=2, le=12),
) -> CompareResult:
    try:
        vault = get_vault(vault_id)
        if files:
            return vault.compare_selected(files, mode=mode, sync_scroll=sync_scroll)
        if not path:
            raise VaultError("Path or files are required")
        return vault.compare_siblings(path, sync_scroll=sync_scroll, max_panes=max_panes, mode=mode)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/agents", response_model=list[AgentInfo])
def ai_agents() -> list[AgentInfo]:
    return list_agents()


@app.post("/api/ai/pack", response_model=AIPackResult)
def ai_pack(request: AIPackRequest, vault_id: str = Query(..., min_length=1)) -> AIPackResult:
    try:
        return build_context_pack(get_vault(vault_id), request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/sessions", response_model=AISessionListResult)
def ai_sessions(response: Response, vault_id: str = Query(..., min_length=1)) -> AISessionListResult:
    started_at = time.perf_counter()
    try:
        result = list_sessions(get_vault(vault_id))
        set_server_timing(response, "ai_sessions", started_at)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/sessions", response_model=AISessionReadResult)
def ai_session_create(request: AISessionCreateRequest, vault_id: str = Query(..., min_length=1)) -> AISessionReadResult:
    try:
        return create_session(get_vault(vault_id), request)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/sessions/{session_id}", response_model=AISessionReadResult)
def ai_session_read(session_id: str, vault_id: str = Query(..., min_length=1)) -> AISessionReadResult:
    try:
        return read_session(get_vault(vault_id), session_id)
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.get("/api/ai/memory", response_model=AIMemoryReadResult)
def ai_memory(
    response: Response,
    path: str = Query(..., min_length=1),
    vault_id: str = Query(..., min_length=1),
    if_none_match: Annotated[str | None, Header(alias="If-None-Match")] = None,
) -> AIMemoryReadResult | Response:
    started_at = time.perf_counter()
    timings: list[tuple[str, float]] = []
    try:
        vault = get_vault(vault_id)
        etag_started_at = time.perf_counter()
        etag = reader_resource_etag(vault, path, "ai_memory")
        timings.append(("etag", elapsed_ms(etag_started_at)))
        if etag_matches(if_none_match, etag):
            return not_modified_response(etag, "ai_memory", started_at, timings)
        sidecar_started_at = time.perf_counter()
        result = read_memory(vault, path)
        timings.append(("sidecar", elapsed_ms(sidecar_started_at)))
        set_reader_cache_headers(response, etag)
        set_reader_server_timing(response, "ai_memory", started_at, timings)
        return result
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/memory", response_model=AIMemoryAppendResult)
def ai_memory_append(request: AIMemoryAppendRequest, vault_id: str = Query(..., min_length=1)) -> AIMemoryAppendResult:
    try:
        return append_memory_turn(
            get_vault(vault_id),
            request.path,
            request.agent,
            request.user_prompt,
            request.assistant_response,
            request.current_section,
        )
    except VaultError as exc:
        raise vault_error(exc) from exc


@app.post("/api/ai/run", response_model=AIRunResult)
def ai_run(request: AIRunRequest, vault_id: str = Query(..., min_length=1)) -> AIRunResult:
    try:
        vault = get_vault(vault_id)
        pack = build_context_pack(vault, request)
        result = run_agent(request.agent, pack.context_markdown, cwd=str(vault.root))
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
async def ai_run_stream(request: AIRunRequest, vault_id: str = Query(..., min_length=1)) -> StreamingResponse:
    async def events():
        try:
            vault = get_vault(vault_id)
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
