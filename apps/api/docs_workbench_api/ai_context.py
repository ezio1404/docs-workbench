from __future__ import annotations

from .ai_memory import read_memory
from .ai_sessions import session_attachment
from .file_parsers import TEXT_RENDERERS
from .models import AIChatSettings, AIMemoryAttachment, AISessionAttachment, AIPackRequest, AIPackResult, Citation, DocumentSummary, ReadResult
from .vault import Vault, VaultError


VALID_MODES = {"reader", "compare"}
TONE_SETTINGS = {
    "mentor": "Mentor style: answer clearly, explain the reasoning, and help the user learn the pattern.",
    "direct": "Direct, repository-grounded, and specific.",
    "concise": "Concise and focused on the answer first.",
    "detailed": "Detailed, with reasoning and important caveats.",
    "review": "Code-review style: prioritize findings, risks, and missing tests.",
    "cto": "CTO style: frame tradeoffs, architecture, quality, and delivery impact.",
}
OUTPUT_FORMAT_SETTINGS = {
    "markdown": "Markdown prose with short sections when useful.",
}
DETAIL_LEVEL_SETTINGS = {
    "brief": "Brief.",
    "balanced": "Balanced.",
    "deep": "Deep analysis.",
}
WARMTH_SETTINGS = {
    "default": "Use normal professional warmth.",
    "warm": "Use a warm, patient tone without filler.",
    "neutral": "Keep the tone neutral and task-focused.",
}
ENTHUSIASM_SETTINGS = {
    "default": "Use normal energy.",
    "encouraging": "Use measured encouragement when explaining learning steps.",
    "restrained": "Keep energy restrained and matter-of-fact.",
}
STRUCTURE_SETTINGS = {
    "default": "Use structure only when it helps.",
    "headers_lists": "Use short headers and lists when they make the answer easier to scan.",
    "compact": "Prefer compact paragraphs and avoid extra sections.",
}
LEARNING_MODE_SETTINGS = {
    "guided": "Teach as you answer: explain why, name the pattern, and give one concrete next step when useful.",
    "answer_first": "Answer first, then add a short learning note when useful.",
    "off": "Do not add teaching commentary unless the user asks.",
}


def validate_mode(mode: str) -> str:
    clean = mode.strip().lower()
    if clean not in VALID_MODES:
        raise VaultError("AI context mode must be reader or compare")
    return clean


def validate_setting(value: str, available: dict[str, str], name: str) -> str:
    clean = value.strip().lower()
    if clean not in available:
        raise VaultError(f"Unsupported AI {name}: {value}")
    return clean


def normalize_settings(settings: AIChatSettings) -> AIChatSettings:
    return AIChatSettings(
        tone=validate_setting(settings.tone, TONE_SETTINGS, "tone"),
        detail_level=validate_setting(settings.detail_level, DETAIL_LEVEL_SETTINGS, "detail level"),
        warmth=validate_setting(settings.warmth, WARMTH_SETTINGS, "warmth"),
        enthusiasm=validate_setting(settings.enthusiasm, ENTHUSIASM_SETTINGS, "enthusiasm"),
        structure=validate_setting(settings.structure, STRUCTURE_SETTINGS, "structure"),
        learning_mode=validate_setting(settings.learning_mode, LEARNING_MODE_SETTINGS, "learning mode"),
    )


def reader_paths(request: AIPackRequest) -> list[str]:
    if not request.path:
        raise VaultError("Reader AI context requires an opened file")
    return [request.path]


def compare_paths(request: AIPackRequest) -> list[str]:
    paths = list(dict.fromkeys(path for path in request.paths if path.strip()))
    if len(paths) < 2:
        raise VaultError("Compare AI context requires compared files")
    if len(paths) > 12:
        raise VaultError("Compare AI context allows no more than 12 files")
    return paths


def document_summaries(vault: Vault, paths: list[str]) -> list[DocumentSummary]:
    summaries_by_path = {document.path: document for document in vault.scan().documents}
    summaries: list[DocumentSummary] = []
    for path in paths:
        target = vault.safe_path(path)
        rel_path = target.relative_to(vault.root).as_posix()
        summaries.append(summaries_by_path.get(rel_path) or vault.document_summary(target))
    return summaries


def reject_view_only_documents(documents: list[DocumentSummary] | list[ReadResult]) -> None:
    view_only = [document.path for document in documents if document.renderer not in TEXT_RENDERERS]
    if view_only:
        raise VaultError("AI context is unavailable for view-only files")


def read_text_documents(vault: Vault, paths: list[str]) -> list[ReadResult]:
    summaries = document_summaries(vault, paths)
    reject_view_only_documents(summaries)
    return [vault.read(summary.path) for summary in summaries]


def memory_attachments(vault: Vault, paths: list[str], include_memory: bool) -> list[AIMemoryAttachment]:
    if not include_memory:
        return []
    attachments: list[AIMemoryAttachment] = []
    for path in paths:
        memory = read_memory(vault, path)
        attachments.append(
            AIMemoryAttachment(
                path=path,
                memory_path=memory.memory_path,
                exists=memory.exists,
                content=memory.content,
            )
        )
    return attachments


def build_context_pack(vault: Vault, request: AIPackRequest) -> AIPackResult:
    mode = validate_mode(request.mode)
    settings = normalize_settings(request.settings)
    paths = reader_paths(request) if mode == "reader" else compare_paths(request)
    if mode == "compare":
        paths = [pane.path for pane in vault.compare_selected(paths).panes]
    documents = read_text_documents(vault, paths)
    memory = memory_attachments(vault, paths, request.include_memory)
    session = session_attachment(
        vault,
        request.session_id,
        request.include_session,
        context_scope=mode,
        context_paths=paths,
    )
    omitted = (
        [
            "Compare panes were omitted.",
            "Search results were omitted.",
            "Other vault files were omitted.",
        ]
        if mode == "reader"
        else [
            "Reader-only active document outside the compared files was omitted.",
            "Search results were omitted.",
            "Other vault files were omitted.",
        ]
    )
    context_markdown = render_context_markdown(
        mode=mode,
        prompt=request.prompt,
        settings=settings,
        documents=documents,
        memory=memory,
        session=session,
        omitted=omitted,
        current_section=request.current_section,
        grounding=request.grounding or [],
    )
    return AIPackResult(
        mode=mode,
        prompt=request.prompt,
        settings=settings,
        included_paths=[document.path for document in documents],
        omitted=omitted,
        memory=memory,
        session=session,
        context_markdown=context_markdown,
    )


def render_context_markdown(
    mode: str,
    prompt: str,
    settings: AIChatSettings,
    documents: list[ReadResult],
    memory: list[AIMemoryAttachment],
    session: AISessionAttachment | None,
    omitted: list[str],
    current_section: str | None,
    grounding: list[Citation],
) -> str:
    lines = [
        "# Docs Workbench AI Context",
        "",
        f"Mode: {mode}",
        f"Current section: {current_section or 'Whole file'}",
        "",
        "## User Prompt",
        "",
        prompt.strip() or "(no prompt provided)",
        "",
        "## Response Settings",
        "",
        f"- Tone: {settings.tone} - {TONE_SETTINGS[settings.tone]}",
        f"- Output format: markdown - {OUTPUT_FORMAT_SETTINGS['markdown']}",
        f"- Detail level: {settings.detail_level} - {DETAIL_LEVEL_SETTINGS[settings.detail_level]}",
        f"- Warmth: {settings.warmth} - {WARMTH_SETTINGS[settings.warmth]}",
        f"- Enthusiasm: {settings.enthusiasm} - {ENTHUSIASM_SETTINGS[settings.enthusiasm]}",
        f"- Structure: {settings.structure} - {STRUCTURE_SETTINGS[settings.structure]}",
        f"- Learning mode: {settings.learning_mode} - {LEARNING_MODE_SETTINGS[settings.learning_mode]}",
        "- Learning guardrail: help the user understand the repo and the reasoning without sounding patronizing.",
        "",
        "## Included Files",
        "",
    ]
    lines.extend(f"- {document.path}" for document in documents)
    lines.extend(["", "## Explicit Omissions", ""])
    lines.extend(f"- {item}" for item in omitted)

    if memory:
        lines.extend(["", "## Sidecar Memory", ""])
        for item in memory:
            lines.append(f"### {item.memory_path}")
            lines.append("")
            if item.exists:
                lines.append(item.content.strip())
            else:
                lines.append("(no memory sidecar yet)")
            lines.append("")

    if session:
        lines.extend(
            [
                "",
                "## Chat Session History",
                "",
                f"- Session: {session.title}",
                f"- Session ID: {session.id}",
                f"- Scope: {session.scope}",
            ]
        )
        if session.paths:
            lines.append(f"- Session paths: {', '.join(session.paths)}")
        lines.append("")
        if session.messages:
            for message in session.messages:
                label = "User" if message.role == "user" else message.agent or "Assistant"
                lines.extend(
                    [
                        f"### {message.created_at} - {label}",
                        "",
                        message.text.strip() or "(empty message)",
                        "",
                    ]
                )
        else:
            lines.append("(new session, no previous messages)")
            lines.append("")

    if grounding:
        lines.extend(
            [
                "",
                "## Retrieved Sources",
                "",
                "Ranked passages the user retrieved for this prompt. Ground the answer in"
                " these and cite each claim by path and heading.",
                "",
            ]
        )
        for citation in grounding:
            location = citation.heading or f"line {citation.line}"
            lines.extend(
                [
                    f"### {citation.rank}. {citation.path} - {location}",
                    "",
                    f"- Path: {citation.path}",
                    f"- Heading: {citation.heading or '(none)'}",
                    f"- Line: {citation.line}",
                    f"- Score: {citation.score}",
                    "",
                    "````markdown",
                    citation.snippet.strip(),
                    "````",
                    "",
                ]
            )

    lines.extend(["", "## Document Content", ""])
    for document in documents:
        lines.extend(
            [
                f"### {document.path}",
                "",
                f"- Source: {document.source}",
                f"- Renderer: {document.renderer}",
                f"- Lines: {document.line_count}",
                "",
            ]
        )
        if document.frontmatter:
            lines.extend(["#### Frontmatter", "", "````yaml", document.frontmatter, "````", ""])
        lines.extend(["#### Body", "", "````markdown", document.content, "````", ""])

    return "\n".join(lines).rstrip() + "\n"
