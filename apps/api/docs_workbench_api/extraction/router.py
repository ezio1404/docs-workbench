"""Extraction + cache HTTP surface (BE Phase A-4/A-5).

URLs follow the codebase convention (``?vault_id=`` / ``?path=``) rather than the
plan's illustrative ``/api/vaults/{v}/...`` so every endpoint resolves a vault
the same way as the rest of the API. The job control plane lives on
``app.state.job_manager`` (created in the app lifespan); SSE progress polls the
durable ledger.
"""

from __future__ import annotations

import asyncio
import json
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..vault import Vault, VaultError
from ..vault_tokens import vault_from_id
from .cache import cache_get
from .jobs import TERMINAL, JobLedger
from .parsers import parser_for_suffix

router = APIRouter()

_POLL_INTERVAL = 0.4
_MAX_IDLE_POLLS = 300  # close the stream after ~120s of NO progress (idle, not total)


def _get_vault(vault_id: str = Query(..., min_length=1)) -> Vault:
    try:
        return vault_from_id(vault_id)
    except VaultError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _sse(event: str, payload: dict) -> str:
    # Shared envelope {type, payload, ts} matching apps/web aiChatReducer events.
    data = {"type": event, "payload": payload, "ts": time.time()}
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


class ExtractRequest(BaseModel):
    paths: list[str]
    parser: str | None = None


@router.post("/api/extract")
def submit_extraction(request: Request, body: ExtractRequest, vault: Vault = Depends(_get_vault)) -> dict:
    if not body.paths:
        raise HTTPException(status_code=400, detail="No paths to extract")
    rels: list[str] = []
    for raw in body.paths:
        try:
            resolved = vault.safe_path(raw)  # 400s on missing / outside the vault
        except VaultError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        rels.append(vault.rel(resolved))
    job_id = request.app.state.job_manager.submit(vault.root, rels, body.parser)
    return {"job_id": job_id, "total": len(rels)}


@router.get("/api/jobs/{job_id}")
def job_status(job_id: str, vault: Vault = Depends(_get_vault)) -> dict:
    snapshot = JobLedger(vault.root).snapshot(job_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Unknown job")
    return snapshot


@router.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str, request: Request, vault: Vault = Depends(_get_vault)) -> dict:
    if JobLedger(vault.root).snapshot(job_id) is None:
        raise HTTPException(status_code=404, detail="Unknown job")
    cancelled = request.app.state.job_manager.cancel(vault.root, job_id)
    return {"job_id": job_id, "cancelled": cancelled}


@router.get("/api/jobs/{job_id}/events")
async def job_events(job_id: str, vault: Vault = Depends(_get_vault)) -> StreamingResponse:
    ledger = JobLedger(vault.root)

    async def events():
        last: tuple | None = None
        idle = 0
        # ponytail: SSE polls the ledger every 400ms — swap to an asyncio event
        # bus only if sub-second progress latency is ever needed. Idle-capped so a
        # long-but-progressing job (Docling) streams indefinitely; only a stalled
        # one (no file completes for ~120s) is closed.
        while idle < _MAX_IDLE_POLLS:
            snapshot = ledger.snapshot(job_id)
            if snapshot is None:
                yield _sse("error", {"detail": "Unknown job"})
                return
            signature = (snapshot["status"], snapshot["done"], snapshot["failed"])
            if signature != last:
                last = signature
                idle = 0
                terminal = snapshot["status"] in TERMINAL
                yield _sse("done" if terminal else "progress", snapshot)
                if terminal:
                    return
            else:
                idle += 1
            await asyncio.sleep(_POLL_INTERVAL)
        yield _sse("error", {"detail": "Event stream stalled"})

    return StreamingResponse(events(), media_type="text/event-stream")


@router.get("/api/cache")
def cache_entry(vault: Vault = Depends(_get_vault), path: str = Query(..., min_length=1)) -> dict:
    try:
        resolved = vault.safe_path(path)
    except VaultError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    rel = vault.rel(resolved)
    parser = parser_for_suffix(resolved.suffix)
    cached = parser and cache_get(vault.root, rel, parser)
    if not cached:
        raise HTTPException(status_code=404, detail="No cached extraction for this file")
    return {
        "path": cached.path,
        "parser_name": cached.parser_name,
        "parser_version": cached.parser_version,
        "engine": cached.engine,
        "confidence": cached.confidence,
        "markdown": cached.markdown,
        "blocks": cached.blocks,
    }
