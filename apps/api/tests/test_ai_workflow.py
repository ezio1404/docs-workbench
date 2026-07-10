from __future__ import annotations

import json
from pathlib import Path
import shlex
import sys

import pytest
from fastapi.testclient import TestClient

from apps.api.docs_workbench_api import main
from apps.api.docs_workbench_api import ai_sessions
from apps.api.docs_workbench_api.agents import configured_agents, stream_agent
from apps.api.docs_workbench_api.ai_context import build_context_pack
from apps.api.docs_workbench_api.ai_memory import append_memory_turn, read_memory
from apps.api.docs_workbench_api.ai_sessions import append_session_turn, create_session, list_sessions, read_session
from apps.api.docs_workbench_api.models import AIPackRequest, AISessionCreateRequest, Citation
from apps.api.docs_workbench_api.vault import Vault, VaultError


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def write_bytes(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def make_project(tmp_path: Path) -> Path:
    project = tmp_path / "project"
    write(project / "ai_docs" / "reads" / "review.md", "# Review\n\nHuman content")
    write(project / "ai_docs" / "codex_reads" / "review.md", "# Review\n\nCodex content")
    write(project / "ai_docs" / "notes" / "plain.txt", "Other vault content")
    return project


def test_airead_sidecars_are_hidden_from_reader_search_and_compare(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / ".airead" / "memory" / "reads" / "review.md.chat.md", "# Hidden chat\n\nneedle")
    write(project / "ai_docs" / ".airead" / "cache" / "reads" / "review.md.extracted.md", "# Hidden cache")
    vault = Vault.from_input(project)

    scan = vault.scan()

    assert ".airead" not in scan.sources
    assert all(not document.path.startswith(".airead/") for document in scan.documents)
    assert vault.search("needle") == []
    with pytest.raises(VaultError, match="sidecar"):
        vault.read(".airead/memory/reads/review.md.chat.md")


def test_markdown_memory_sidecar_is_source_of_truth_for_one_file(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    saved = append_memory_turn(
        vault,
        "reads/review.md",
        "codex",
        "What does this claim?",
        "It claims the review is human-authored.",
        "Executive Summary",
    )
    memory = read_memory(vault, "reads/review.md")

    assert saved.memory_path == ".airead/memory/reads/review.md.chat.md"
    assert memory.exists is True
    assert "memory_schema: airead.v1" in memory.content
    assert "doc: reads/review.md" in memory.content
    assert "current-section: Executive Summary" in memory.content
    assert "**Codex:** It claims the review is human-authored." in memory.content


def test_memory_read_hides_saved_codex_cli_metadata(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    write(
        project / "ai_docs" / ".airead" / "memory" / "reads" / "review.md.chat.md",
        "---\ndoc: reads/review.md\nmemory_schema: airead.v1\n---\n"
        "\n## Turn\n\n"
        "**Codex:** workdir: /home/ejanton/personal/projects/finance-suite/ai_docs "
        "model: gpt-5.5 provider: openai approval: never sandbox: workspace-write [workdir]\n"
        "actual answer\n",
    )

    memory = read_memory(vault, "reads/review.md")

    assert "workdir:" not in memory.content
    assert "model: gpt-5.5" not in memory.content
    assert "actual answer" in memory.content


def test_project_can_have_multiple_ai_sessions(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    first = create_session(vault, AISessionCreateRequest(title="Reader notes", scope="reader", paths=["reads/review.md"]))
    second = create_session(
        vault,
        AISessionCreateRequest(title="Compare review", scope="compare", paths=["reads/review.md", "codex_reads/review.md"]),
    )

    sessions = list_sessions(vault).sessions

    assert {session.id for session in sessions} == {first.id, second.id}
    assert first.session_path.startswith(".airead/sessions/")
    assert second.scope == "compare"
    assert second.paths == ["reads/review.md", "codex_reads/review.md"]


def test_ai_session_turns_are_persisted_and_read_back(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    session = create_session(vault, AISessionCreateRequest(title="Reader notes", scope="reader", paths=["reads/review.md"]))

    saved = append_session_turn(
        vault,
        session_id=session.id,
        scope="reader",
        paths=["reads/review.md"],
        agent="codex",
        user_prompt="What is important?",
        assistant_response="The authorship claim.",
        current_section="Review",
        exit_code=0,
        duration_ms=12,
    )
    loaded = read_session(vault, saved.id)

    assert loaded.message_count == 2
    assert loaded.messages[0].role == "user"
    assert loaded.messages[1].agent == "codex"
    assert loaded.messages[1].text == "The authorship claim."


def test_ai_session_read_hides_saved_codex_cli_metadata(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    session = append_session_turn(
        vault,
        session_id=None,
        scope="reader",
        paths=["reads/review.md"],
        agent="codex",
        user_prompt="What is important?",
        assistant_response="Initial answer.",
        current_section="Review",
        exit_code=0,
        duration_ms=12,
    )
    session_path = ai_sessions.session_path_for(vault, session.id)
    data = json.loads(session_path.read_text(encoding="utf-8"))
    data["messages"][1]["text"] = (
        "workdir: /home/ejanton/personal/projects/finance-suite/ai_docs model: gpt-5.5 "
        "provider: openai approval: never sandbox: workspace-write [workdir]\n"
        "Kept answer."
    )
    session_path.write_text(json.dumps(data), encoding="utf-8")

    loaded = read_session(vault, session.id)

    assert loaded.messages[1].text == "Kept answer."


def test_ai_session_list_uses_stored_message_count(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    session = append_session_turn(
        vault,
        session_id=None,
        scope="reader",
        paths=["reads/review.md"],
        agent="codex",
        user_prompt="What is important?",
        assistant_response='The message includes JSON-like text: {"messages": []}.',
        current_section="Review",
        exit_code=0,
        duration_ms=12,
    )
    session_path = ai_sessions.session_path_for(vault, session.id)
    data = json.loads(session_path.read_text(encoding="utf-8"))
    assert data["message_count"] == 2

    data["message_count"] = 99
    data["messages"] = []
    session_path.write_text(json.dumps(data), encoding="utf-8")

    sessions = ai_sessions.list_sessions(vault).sessions

    assert [item.id for item in sessions] == [session.id]
    assert sessions[0].message_count == 99


def test_reader_context_pack_uses_opened_file_only(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    append_memory_turn(vault, "reads/review.md", "gemini", "Prior?", "Prior answer")

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="reader",
            path="reads/review.md",
            prompt="Summarize",
            include_memory=True,
            current_section="Review",
        ),
    )

    assert pack.included_paths == ["reads/review.md"]
    assert pack.memory[0].memory_path == ".airead/memory/reads/review.md.chat.md"
    assert "Human content" in pack.context_markdown
    assert "Prior answer" in pack.context_markdown
    assert "Other vault content" not in pack.context_markdown
    assert "Codex content" not in pack.context_markdown
    assert "Compare panes were omitted." in pack.context_markdown


def test_context_pack_appends_grounding_passages(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="reader",
            path="reads/review.md",
            prompt="Summarize",
            grounding=[
                Citation(
                    path="notes/plain.txt",
                    heading="Findings",
                    line=12,
                    snippet="Other vault content",
                    source="text",
                    rank=1,
                    score=7,
                )
            ],
        ),
    )

    assert "## Retrieved Sources" in pack.context_markdown
    assert "1. notes/plain.txt - Findings" in pack.context_markdown
    # the grounded passage reaches the context even though the file is not opened
    assert "Other vault content" in pack.context_markdown


def test_context_pack_without_grounding_omits_sources_section(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    pack = build_context_pack(
        vault,
        AIPackRequest(mode="reader", path="reads/review.md", prompt="Summarize"),
    )

    assert "## Retrieved Sources" not in pack.context_markdown


def test_reader_context_pack_rejects_view_only_files(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write_bytes(project / "ai_docs" / "reads" / "brief.pdf", b"%PDF-1.4\n%%EOF\n")
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="view-only"):
        build_context_pack(
            vault,
            AIPackRequest(
                mode="reader",
                path="reads/brief.pdf",
                prompt="Summarize",
            ),
        )


def test_context_pack_includes_response_settings(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="reader",
            path="reads/review.md",
            prompt="Summarize",
            settings={
                "tone": "mentor",
                "detail_level": "deep",
                "warmth": "warm",
                "enthusiasm": "encouraging",
                "structure": "headers_lists",
                "learning_mode": "guided",
            },
        ),
    )

    assert pack.settings.tone == "mentor"
    assert pack.settings.detail_level == "deep"
    assert pack.settings.warmth == "warm"
    assert pack.settings.enthusiasm == "encouraging"
    assert pack.settings.structure == "headers_lists"
    assert pack.settings.learning_mode == "guided"
    assert "## Response Settings" in pack.context_markdown
    assert "- Tone: mentor" in pack.context_markdown
    assert "- Output format: markdown" in pack.context_markdown
    assert "- Detail level: deep" in pack.context_markdown
    assert "- Warmth: warm" in pack.context_markdown
    assert "- Enthusiasm: encouraging" in pack.context_markdown
    assert "- Structure: headers_lists" in pack.context_markdown
    assert "- Learning mode: guided" in pack.context_markdown
    assert "help the user understand the repo" in pack.context_markdown


def test_context_pack_rejects_unknown_response_settings(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    with pytest.raises(VaultError, match="Unsupported AI tone"):
        build_context_pack(
            vault,
            AIPackRequest(
                mode="reader",
                path="reads/review.md",
                prompt="Summarize",
                settings={"tone": "pirate"},
            ),
        )


def test_context_pack_can_include_selected_session_history(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)
    session = append_session_turn(
        vault,
        session_id=None,
        scope="reader",
        paths=["reads/review.md"],
        agent="codex",
        user_prompt="Earlier question?",
        assistant_response="Earlier answer.",
        current_section=None,
        exit_code=0,
        duration_ms=10,
    )

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="reader",
            path="reads/review.md",
            prompt="Continue",
            session_id=session.id,
        ),
    )

    assert pack.session is not None
    assert pack.session.id == session.id
    assert "## Chat Session History" in pack.context_markdown
    assert "Earlier question?" in pack.context_markdown
    assert "Earlier answer." in pack.context_markdown


def test_reader_context_pack_rejects_session_from_other_folder(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "folder1" / "file.md", "# Folder 1\n\nFirst folder content")
    write(project / "ai_docs" / "folder2" / "file.md", "# Folder 2\n\nSecond folder content")
    vault = Vault.from_input(project)
    session = append_session_turn(
        vault,
        session_id=None,
        scope="reader",
        paths=["folder2/file.md"],
        agent="codex",
        user_prompt="Earlier question?",
        assistant_response="Other-folder answer.",
        current_section=None,
        exit_code=0,
        duration_ms=10,
    )

    with pytest.raises(VaultError, match="outside the current Ask folder"):
        build_context_pack(
            vault,
            AIPackRequest(
                mode="reader",
                path="folder1/file.md",
                prompt="Continue",
                session_id=session.id,
            ),
        )


def test_reader_context_pack_allows_session_from_same_folder(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "folder1" / "file.md", "# Folder 1\n\nFirst folder content")
    write(project / "ai_docs" / "folder1" / "other.md", "# Other\n\nSame folder history")
    vault = Vault.from_input(project)
    session = append_session_turn(
        vault,
        session_id=None,
        scope="reader",
        paths=["folder1/other.md"],
        agent="codex",
        user_prompt="Earlier question?",
        assistant_response="Same-folder answer.",
        current_section=None,
        exit_code=0,
        duration_ms=10,
    )

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="reader",
            path="folder1/file.md",
            prompt="Continue",
            session_id=session.id,
        ),
    )

    assert pack.session is not None
    assert pack.session.id == session.id
    assert "Same-folder answer." in pack.context_markdown
    assert "First folder content" in pack.context_markdown


def test_append_session_turn_rejects_stale_other_folder_session(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    write(project / "ai_docs" / "folder1" / "file.md", "# Folder 1\n\nFirst folder content")
    write(project / "ai_docs" / "folder2" / "file.md", "# Folder 2\n\nSecond folder content")
    vault = Vault.from_input(project)
    session = create_session(vault, AISessionCreateRequest(title="Other folder", scope="reader", paths=["folder2/file.md"]))

    with pytest.raises(VaultError, match="outside the current Ask folder"):
        append_session_turn(
            vault,
            session_id=session.id,
            scope="reader",
            paths=["folder1/file.md"],
            agent="codex",
            user_prompt="Continue?",
            assistant_response="Should not attach.",
            current_section=None,
            exit_code=0,
            duration_ms=10,
        )


def test_compare_context_pack_uses_compared_files_only(tmp_path: Path) -> None:
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="compare",
            paths=["reads/review.md", "codex_reads/review.md"],
            prompt="What changed?",
        ),
    )

    assert pack.included_paths == ["reads/review.md", "codex_reads/review.md"]
    assert "Human content" in pack.context_markdown
    assert "Codex content" in pack.context_markdown
    assert "Other vault content" not in pack.context_markdown
    assert "Reader-only active document outside the compared files was omitted." in pack.context_markdown


def test_compare_context_pack_accepts_arbitrary_files(tmp_path: Path) -> None:
    # Basket compare (P-d / D3): the AI compare pack now grounds on any chosen
    # text files, not only same-named siblings.
    project = make_project(tmp_path)
    vault = Vault.from_input(project)

    pack = build_context_pack(
        vault,
        AIPackRequest(
            mode="compare",
            paths=["reads/review.md", "notes/plain.txt"],
            prompt="Compare",
        ),
    )

    assert pack.included_paths == ["reads/review.md", "notes/plain.txt"]


def test_codex_default_command_uses_non_interactive_stdin(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DOCS_WORKBENCH_AGENT_CODEX_COMMAND", raising=False)

    assert configured_agents()["codex"].command == ["codex", "exec", "-"]


def test_stream_agent_strips_codex_cli_startup_preamble(monkeypatch: pytest.MonkeyPatch) -> None:
    script = (
        "import sys; "
        "print('preflight warning'); "
        "print('OpenAI Codex v0.130.0'); "
        "print('workdir: /tmp model: gpt-5.5 provider: openai approval: never "
        "sandbox: workspace-write [workdir] reasoning effort: xhigh reasoning summaries: none "
        "session id: 019e26c1-9da1-7093-b857-f971dda5da0a'); "
        "print('actual answer'); "
        "sys.stderr.write('stderr warning before metadata\\n'); "
        "sys.stderr.write('model: gpt-5.5\\n'); "
        "sys.stderr.write('stderr warning\\n')"
    )
    monkeypatch.setenv("DOCS_WORKBENCH_AGENT_CODEX_COMMAND", f"{sys.executable} -c {shlex.quote(script)}")

    events = list(stream_agent("codex", "", timeout_seconds=1, heartbeat_interval=0))
    stdout = "".join(event.text for event in events if event.stream == "stdout")
    stderr = "".join(event.text for event in events if event.stream == "stderr")
    result = next(event.result for event in events if event.result is not None)

    assert stdout == "preflight warning\nactual answer\n"
    assert stderr == "stderr warning before metadata\nstderr warning\n"
    assert result.stdout == "preflight warning\nactual answer"
    assert result.stderr == "stderr warning before metadata\nstderr warning"


def test_stream_agent_returns_final_codex_response_without_tool_transcript(monkeypatch: pytest.MonkeyPatch) -> None:
    script = (
        "print('codex'); "
        "print('I will inspect files first.'); "
        "print('exec'); "
        "print('/bin/bash -lc pwd in /home/ejanton/personal/projects/docs-workbench'); "
        "print(' succeeded in 0ms:'); "
        "print('/home/ejanton/personal/projects/docs-workbench'); "
        "print('exec'); "
        "print('/bin/bash -lc ls -la in /home/ejanton/personal/projects/docs-workbench'); "
        "print(' succeeded in 0ms:'); "
        "print('total 12'); "
        "print('codex'); "
        "print('Final repo-grounded response only.'); "
        "print('total tokens: 1,234')"
    )
    monkeypatch.setenv("DOCS_WORKBENCH_AGENT_CODEX_COMMAND", f"{sys.executable} -c {shlex.quote(script)}")

    events = list(stream_agent("codex", "", timeout_seconds=1, heartbeat_interval=0))
    result = next(event.result for event in events if event.result is not None)

    assert result.stdout == "Final repo-grounded response only."
    assert result.token_usage is not None
    assert result.token_usage.total_tokens == 1234


def test_ai_run_stream_emits_chunks_and_final_result(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    project = make_project(tmp_path)
    monkeypatch.setenv(
        "DOCS_WORKBENCH_AGENT_CODEX_COMMAND",
        f"{sys.executable} -c \"print('stream-ok')\"",
    )
    client = TestClient(main.app)
    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]

    with client.stream(
        "POST",
        "/api/ai/run/stream",
        params={"vault_id": vault_id},
        json={
            "mode": "reader",
            "path": "reads/review.md",
            "prompt": "Run streaming",
            "agent": "codex",
        },
    ) as response:
        body = response.read().decode("utf-8")

    assert response.status_code == 200
    assert "event: stdout" in body
    assert "stream-ok" in body
    assert "event: result" in body


def test_ai_run_stream_emits_keepalive_for_silent_process(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    project = make_project(tmp_path)
    monkeypatch.setenv(
        "DOCS_WORKBENCH_AGENT_CODEX_COMMAND",
        f"{sys.executable} -c \"import time; time.sleep(0.05); print('stream-ok')\"",
    )
    monkeypatch.setenv("DOCS_WORKBENCH_AI_HEARTBEAT_SECONDS", "0.01")
    client = TestClient(main.app)
    scan_response = client.post("/api/scan", json={"path": str(project)})
    vault_id = scan_response.json()["vault_id"]

    with client.stream(
        "POST",
        "/api/ai/run/stream",
        params={"vault_id": vault_id},
        json={
            "mode": "reader",
            "path": "reads/review.md",
            "prompt": "Run streaming",
            "agent": "codex",
        },
    ) as response:
        body = response.read().decode("utf-8")

    assert response.status_code == 200
    assert ": keepalive" in body
    assert "event: result" in body


def test_stream_agent_caps_accumulated_output(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(
        "DOCS_WORKBENCH_AGENT_CODEX_COMMAND",
        f"{sys.executable} -c \"import sys; sys.stdout.write('abcdefghijkl')\"",
    )
    monkeypatch.setenv("DOCS_WORKBENCH_AI_OUTPUT_LIMIT_CHARS", "5")

    events = list(stream_agent("codex", "", timeout_seconds=1, heartbeat_interval=0))
    stdout = "".join(event.text for event in events if event.stream == "stdout")
    result = next(event.result for event in events if event.result is not None)

    assert stdout == "abcde\n[output truncated]"
    assert result.stdout == "abcde\n[output truncated]"
