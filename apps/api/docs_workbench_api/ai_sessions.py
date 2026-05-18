from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from uuid import uuid4

from .ai_agents import AgentTokenUsage, clean_agent_output, token_usage_detail
from .models import (
    AIChatSessionMessage,
    AISessionAttachment,
    AISessionCreateRequest,
    AISessionListResult,
    AISessionReadResult,
    AISessionSummary,
)
from .vault import AIREAD_DIR, Vault, VaultError


SESSION_SCHEMA = "airead.session.v1"
SESSION_SCOPES = {"reader", "compare", "project"}
SESSION_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$")


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def session_dir(vault: Vault):
    return (vault.root / AIREAD_DIR / "sessions").resolve()


def session_path_for(vault: Vault, session_id: str):
    clean = session_id.strip()
    if not SESSION_ID_RE.fullmatch(clean):
        raise VaultError(f"Invalid AI session id: {session_id}")
    root = session_dir(vault)
    target = (root / f"{clean}.json").resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise VaultError(f"Invalid AI session path: {session_id}") from exc
    return target


def new_session_id() -> str:
    return f"{datetime.now(UTC).strftime('%Y%m%dT%H%M%SZ')}-{uuid4().hex[:8]}"


def new_message_id() -> str:
    return uuid4().hex


def normalize_scope(scope: str) -> str:
    clean = scope.strip().lower()
    if clean not in SESSION_SCOPES:
        raise VaultError("AI session scope must be reader, compare, or project")
    return clean


def folder_path(path: str) -> str:
    clean = path.strip().replace("\\", "/").strip("/")
    if not clean:
        return "."
    parts = [part for part in clean.split("/") if part]
    if len(parts) <= 1:
        return "."
    return "/".join(parts[:-1])


def normalize_paths(vault: Vault, paths: list[str]) -> list[str]:
    normalized: list[str] = []
    for path in paths:
        clean = path.strip()
        if not clean:
            continue
        rel_path = vault.safe_path(clean).relative_to(vault.root).as_posix()
        if rel_path not in normalized:
            normalized.append(rel_path)
    return normalized


def validate_session_shape(scope: str, paths: list[str]) -> None:
    if scope == "reader" and len(paths) > 1:
        raise VaultError("Reader AI sessions can reference no more than one file")
    if scope == "compare" and len(paths) < 2:
        raise VaultError("Compare AI sessions require at least two files")


def session_matches_context(session_scope: str, session_paths: list[str], context_scope: str, context_paths: list[str]) -> bool:
    if normalize_scope(session_scope) != normalize_scope(context_scope):
        return False
    if not session_paths or not context_paths:
        return False
    if context_scope == "reader":
        context_folder = folder_path(context_paths[0])
        return all(folder_path(path) == context_folder for path in session_paths)
    if context_scope == "compare":
        return set(session_paths) == set(context_paths)
    return False


def validate_session_context(session_scope: str, session_paths: list[str], context_scope: str, context_paths: list[str]) -> None:
    if session_matches_context(session_scope, session_paths, context_scope, context_paths):
        return
    if normalize_scope(session_scope) != normalize_scope(context_scope):
        raise VaultError("AI session scope does not match the current Ask mode")
    if normalize_scope(context_scope) == "reader":
        raise VaultError("AI session is outside the current Ask folder")
    raise VaultError("AI session paths do not match the current Ask context")


def compact_title(value: str | None, fallback: str) -> str:
    source = (value or "").strip() or fallback
    clean = re.sub(r"\s+", " ", source).strip()
    if len(clean) <= 72:
        return clean
    return clean[:71].rstrip() + "…"


def session_summary(data: dict, vault: Vault) -> AISessionSummary:
    session_path = session_path_for(vault, str(data.get("id", "")))
    messages = data.get("messages")
    message_count = int(data.get("message_count", len(messages) if isinstance(messages, list) else 0))
    return AISessionSummary(
        id=str(data.get("id", "")),
        title=str(data.get("title", "Untitled session")),
        scope=str(data.get("scope", "project")),
        paths=list(data.get("paths", [])),
        created_at=str(data.get("created_at", "")),
        updated_at=str(data.get("updated_at", "")),
        message_count=message_count,
        session_path=session_path.relative_to(vault.root).as_posix(),
    )


def session_result(data: dict, vault: Vault) -> AISessionReadResult:
    summary = session_summary(data, vault)
    messages = []
    for raw_message in data.get("messages", []):
        message = dict(raw_message)
        if message.get("role") == "assistant":
            message["text"] = clean_agent_output(str(message.get("agent", "")), str(message.get("text", "")))
        messages.append(AIChatSessionMessage(**message))
    return AISessionReadResult(
        **summary.model_dump(),
        messages=messages,
    )


def read_session_data(vault: Vault, session_id: str) -> dict:
    path = session_path_for(vault, session_id)
    if not path.exists():
        raise VaultError(f"AI session not found: {session_id}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise VaultError(f"Invalid AI session file: {session_id}") from exc
    if data.get("session_schema") != SESSION_SCHEMA:
        raise VaultError(f"Unsupported AI session schema: {session_id}")
    return data


def read_session_summary_data(vault: Vault, session_id: str) -> dict:
    path = session_path_for(vault, session_id)
    if not path.exists():
        raise VaultError(f"AI session not found: {session_id}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise VaultError(f"Invalid AI session file: {session_id}") from exc
    except OSError as exc:
        raise VaultError(f"AI session not readable: {session_id}") from exc

    if not isinstance(data, dict):
        raise VaultError(f"Invalid AI session file: {session_id}")
    if data.get("session_schema") != SESSION_SCHEMA:
        raise VaultError(f"Unsupported AI session schema: {session_id}")
    if "message_count" not in data:
        messages = data.get("messages", [])
        data["message_count"] = len(messages) if isinstance(messages, list) else 0
    return data


def write_session_data(vault: Vault, data: dict) -> AISessionReadResult:
    path = session_path_for(vault, str(data["id"]))
    path.parent.mkdir(parents=True, exist_ok=True)
    messages = data.get("messages", [])
    data["message_count"] = len(messages) if isinstance(messages, list) else 0
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return session_result(data, vault)


def create_session(vault: Vault, request: AISessionCreateRequest) -> AISessionReadResult:
    scope = normalize_scope(request.scope)
    paths = normalize_paths(vault, request.paths)
    validate_session_shape(scope, paths)
    now = utc_timestamp()
    fallback = f"{scope.capitalize()} session"
    data = {
        "session_schema": SESSION_SCHEMA,
        "id": new_session_id(),
        "title": compact_title(request.title, fallback),
        "scope": scope,
        "paths": paths,
        "created_at": now,
        "updated_at": now,
        "messages": [],
    }
    return write_session_data(vault, data)


def list_sessions(vault: Vault) -> AISessionListResult:
    root = session_dir(vault)
    if not root.exists():
        return AISessionListResult(sessions=[])
    sessions: list[AISessionSummary] = []
    for path in sorted(root.glob("*.json")):
        try:
            data = read_session_summary_data(vault, path.stem)
            sessions.append(session_summary(data, vault))
        except VaultError:
            continue
    sessions.sort(key=lambda session: (session.updated_at, session.created_at), reverse=True)
    return AISessionListResult(sessions=sessions)


def read_session(vault: Vault, session_id: str) -> AISessionReadResult:
    return session_result(read_session_data(vault, session_id), vault)


def session_attachment(
    vault: Vault,
    session_id: str | None,
    include_session: bool,
    *,
    context_scope: str | None = None,
    context_paths: list[str] | None = None,
) -> AISessionAttachment | None:
    if not include_session or not session_id:
        return None
    session = read_session(vault, session_id)
    if context_scope is not None:
        normalized_paths = normalize_paths(vault, context_paths or [])
        validate_session_context(session.scope, session.paths, normalize_scope(context_scope), normalized_paths)
    return AISessionAttachment(
        id=session.id,
        title=session.title,
        scope=session.scope,
        paths=session.paths,
        messages=session.messages,
    )


def append_session_turn(
    vault: Vault,
    *,
    session_id: str | None,
    scope: str,
    paths: list[str],
    agent: str,
    user_prompt: str,
    assistant_response: str,
    current_section: str | None,
    exit_code: int | None,
    duration_ms: int,
    token_usage: AgentTokenUsage | None = None,
) -> AISessionReadResult:
    normalized_scope = normalize_scope(scope)
    normalized_paths = normalize_paths(vault, paths)
    validate_session_shape(normalized_scope, normalized_paths)
    if session_id:
        data = read_session_data(vault, session_id)
        validate_session_context(
            str(data.get("scope", "project")),
            list(data.get("paths", [])),
            normalized_scope,
            normalized_paths,
        )
    else:
        created = create_session(
            vault,
            AISessionCreateRequest(
                title=compact_title(user_prompt, f"{normalized_scope.capitalize()} session"),
                scope=normalized_scope,
                paths=normalized_paths,
            ),
        )
        data = read_session_data(vault, created.id)

    now = utc_timestamp()
    messages = list(data.get("messages", []))
    messages.append(
        AIChatSessionMessage(
            id=new_message_id(),
            role="user",
            text=user_prompt.strip(),
            created_at=now,
            current_section=current_section,
            included_paths=normalized_paths,
        ).model_dump()
    )
    duration_seconds = duration_ms / 1000
    detail = f"exit {exit_code if exit_code is not None else 'timeout'}, {duration_seconds:.1f}s"
    usage_detail = token_usage_detail(token_usage)
    if usage_detail:
        detail = f"{detail}, {usage_detail}"
    messages.append(
        AIChatSessionMessage(
            id=new_message_id(),
            role="assistant",
            text=clean_agent_output(agent, assistant_response).strip(),
            created_at=now,
            agent=agent,
            current_section=current_section,
            detail=detail,
            included_paths=normalized_paths,
            exit_code=exit_code,
            duration_ms=duration_ms,
        ).model_dump()
    )
    data["messages"] = messages
    data["updated_at"] = now
    if not data.get("paths"):
        data["paths"] = normalized_paths
    return write_session_data(vault, data)
