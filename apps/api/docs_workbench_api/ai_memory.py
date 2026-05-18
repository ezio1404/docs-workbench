from __future__ import annotations

from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path

from .ai_agents import clean_agent_output
from .agent_labels import agent_label
from .models import AIMemoryAppendResult, AIMemoryReadResult
from .vault import AIREAD_DIR, Vault, VaultError


MEMORY_SCHEMA = "airead.v1"


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def display_timestamp() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d %H:%M")


def doc_sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def source_document(vault: Vault, rel_path: str) -> Path:
    return vault.safe_path(rel_path)


def memory_path_for(vault: Vault, rel_path: str) -> Path:
    source = source_document(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    target = (vault.root / AIREAD_DIR / "memory" / f"{source_rel}.chat.md").resolve()
    try:
        target.relative_to((vault.root / AIREAD_DIR / "memory").resolve())
    except ValueError as exc:
        raise VaultError(f"Invalid memory path: {rel_path}") from exc
    return target


def read_memory(vault: Vault, rel_path: str) -> AIMemoryReadResult:
    memory_path = memory_path_for(vault, rel_path)
    memory_rel = memory_path.relative_to(vault.root).as_posix()
    if not memory_path.exists():
        return AIMemoryReadResult(path=rel_path, memory_path=memory_rel, exists=False, content="")
    return AIMemoryReadResult(
        path=rel_path,
        memory_path=memory_rel,
        exists=True,
        content=clean_agent_output("codex", memory_path.read_text(encoding="utf-8")),
    )


def initial_frontmatter(vault: Vault, rel_path: str) -> str:
    source = source_document(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    return (
        "---\n"
        f"doc: {source_rel}\n"
        f'doc_sha: "{doc_sha(source)}"\n'
        f"created: {utc_timestamp()}\n"
        f"memory_schema: {MEMORY_SCHEMA}\n"
        "---\n"
    )


def append_memory_turn(
    vault: Vault,
    rel_path: str,
    agent: str,
    user_prompt: str,
    assistant_response: str,
    current_section: str | None = None,
) -> AIMemoryAppendResult:
    memory_path = memory_path_for(vault, rel_path)
    memory_path.parent.mkdir(parents=True, exist_ok=True)
    if memory_path.exists():
        existing = memory_path.read_text(encoding="utf-8")
    else:
        existing = initial_frontmatter(vault, rel_path)

    section = (current_section or "Whole file").strip() or "Whole file"
    entry = (
        f"\n## {display_timestamp()} - {agent} - current-section: {section}\n\n"
        f"**User:** {user_prompt.strip()}\n\n"
        f"**{agent_label(agent)}:** {clean_agent_output(agent, assistant_response).strip()}\n"
    )
    memory_path.write_text(existing.rstrip() + "\n" + entry, encoding="utf-8")
    return AIMemoryAppendResult(
        path=rel_path,
        memory_path=memory_path.relative_to(vault.root).as_posix(),
        saved=True,
    )


def should_save_memory(
    *,
    save_requested: bool | None,
    mode: str,
    included_paths: list[str],
    timed_out: bool,
    exit_code: int | None,
) -> bool:
    return bool(
        save_requested
        and mode == "reader"
        and len(included_paths) == 1
        and not timed_out
        and exit_code == 0
    )
