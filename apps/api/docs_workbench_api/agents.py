from __future__ import annotations

import os
import re
from collections.abc import Iterator
from queue import Empty, Queue
import shlex
import shutil
import subprocess
import threading
import time
from dataclasses import dataclass

from .agent_labels import AGENT_LABELS
from .models import AgentInfo
from .vault import VaultError


DEFAULT_COMMANDS = {
    "cc": "claude",
    "codex": "codex exec -",
    "gemini": "gemini",
}

CODEX_PREAMBLE_PREFIXES = (
    "OpenAI Codex v",
    "workdir:",
    "model:",
    "provider:",
    "approval:",
    "sandbox:",
    "reasoning effort:",
    "reasoning summaries:",
    "session id:",
)
ANSI_ESCAPE_PATTERN = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
CODEX_LABEL_PATTERN = re.compile(r"^(?:\*\*Codex:\*\*|Codex:)\s*", re.IGNORECASE)
CODEX_ROLE_PATTERN = re.compile(r"^(?:codex|assistant)\s*$", re.IGNORECASE)
CODEX_TOOL_MARKERS = {"exec"}
TOKEN_NUMBER_PATTERN = r"([0-9][0-9,]*)"
TOKEN_USAGE_PATTERNS = (
    re.compile(
        rf"(?:input|prompt)\s+tokens?\D+{TOKEN_NUMBER_PATTERN}.*?(?:output|completion)\s+tokens?\D+{TOKEN_NUMBER_PATTERN}.*?(?:total)\s+tokens?\D+{TOKEN_NUMBER_PATTERN}",
        re.IGNORECASE | re.DOTALL,
    ),
    re.compile(
        rf"(?:total\s+tokens?|tokens\s+used)\D+{TOKEN_NUMBER_PATTERN}",
        re.IGNORECASE,
    ),
)
TOKEN_USAGE_LINE_PATTERN = re.compile(
    rf"^\s*(?:total\s+tokens?|tokens\s+used|(?:input|prompt)\s+tokens?|(?:output|completion)\s+tokens?)\b.*{TOKEN_NUMBER_PATTERN}",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class AgentTokenUsage:
    input_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None
    source: str = "agent-output"


def is_codex_preamble_line(value: str) -> bool:
    clean = ANSI_ESCAPE_PATTERN.sub("", value).strip()
    clean = CODEX_LABEL_PATTERN.sub("", clean)
    return bool(clean) and clean.startswith(CODEX_PREAMBLE_PREFIXES)


def strip_codex_preamble_text(value: str) -> str:
    if not value:
        return value
    parts = value.splitlines(keepends=True)
    if not parts:
        return "" if is_codex_preamble_line(value) else value
    return "".join(part for part in parts if not is_codex_preamble_line(part))


def strip_token_usage_lines(value: str) -> str:
    return "".join(part for part in value.splitlines(keepends=True) if not TOKEN_USAGE_LINE_PATTERN.search(part)).strip()


def normalized_line(value: str) -> str:
    return ANSI_ESCAPE_PATTERN.sub("", value).strip()


def strip_codex_transcript(value: str) -> str:
    clean = strip_codex_preamble_text(value)
    lines = clean.splitlines(keepends=True)
    if not lines:
        return clean

    blocks: list[tuple[bool, str]] = []
    current: list[str] = []
    saw_tool = False
    current_after_tool = False
    skipping_tool = False

    def flush_current() -> None:
        nonlocal current
        text = "".join(current).strip()
        if text:
            blocks.append((current_after_tool, text))
        current = []

    for line in lines:
        normalized = normalized_line(line)
        marker = normalized.lower()
        if CODEX_ROLE_PATTERN.fullmatch(normalized):
            flush_current()
            skipping_tool = False
            current_after_tool = saw_tool
            continue
        if marker in CODEX_TOOL_MARKERS:
            flush_current()
            saw_tool = True
            skipping_tool = True
            continue
        if skipping_tool:
            continue
        current.append(line)

    flush_current()
    if saw_tool:
        final_blocks = [text for after_tool, text in blocks if after_tool]
        return strip_token_usage_lines(final_blocks[-1]) if final_blocks else ""
    if blocks:
        return strip_token_usage_lines(blocks[-1][1])
    return strip_token_usage_lines(clean)


def clean_agent_output(alias: str | None, value: str) -> str:
    if (alias or "").strip().lower() != "codex":
        return value
    return strip_codex_transcript(value)


def parse_int_token(value: str) -> int:
    return int(value.replace(",", ""))


def parse_token_usage(value: str) -> AgentTokenUsage | None:
    if not value.strip():
        return None
    detailed = TOKEN_USAGE_PATTERNS[0].search(value)
    if detailed:
        return AgentTokenUsage(
            input_tokens=parse_int_token(detailed.group(1)),
            output_tokens=parse_int_token(detailed.group(2)),
            total_tokens=parse_int_token(detailed.group(3)),
        )
    total = TOKEN_USAGE_PATTERNS[1].search(value)
    if total:
        return AgentTokenUsage(total_tokens=parse_int_token(total.group(1)))
    return None


def token_usage_detail(token_usage: AgentTokenUsage | None) -> str | None:
    if token_usage is None:
        return None
    parts: list[str] = []
    if token_usage.total_tokens is not None:
        parts.append(f"{token_usage.total_tokens:,} tokens")
    if token_usage.input_tokens is not None:
        parts.append(f"{token_usage.input_tokens:,} input")
    if token_usage.output_tokens is not None:
        parts.append(f"{token_usage.output_tokens:,} output")
    return ", ".join(parts) if parts else None


def token_usage_dict(token_usage: AgentTokenUsage | None) -> dict[str, int | str | None] | None:
    if token_usage is None:
        return None
    return {
        "input_tokens": token_usage.input_tokens,
        "output_tokens": token_usage.output_tokens,
        "total_tokens": token_usage.total_tokens,
        "source": token_usage.source,
    }


@dataclass(frozen=True)
class AgentCommand:
    alias: str
    label: str
    command: list[str]

    @property
    def available(self) -> bool:
        return bool(self.command and shutil.which(self.command[0]))


@dataclass(frozen=True)
class AgentRun:
    stdout: str
    stderr: str
    exit_code: int | None
    timed_out: bool
    duration_ms: int
    token_usage: AgentTokenUsage | None = None


@dataclass(frozen=True)
class AgentStreamEvent:
    stream: str
    text: str = ""
    result: AgentRun | None = None


@dataclass
class StreamAccumulator:
    parts: list[str]
    size: int = 0
    truncated: bool = False

    def append(self, value: str, max_chars: int) -> str:
        if self.truncated:
            return ""
        remaining = max_chars - self.size
        if remaining <= 0:
            self.parts.append("\n[output truncated]")
            self.truncated = True
            return "\n[output truncated]"
        if len(value) <= remaining:
            self.parts.append(value)
            self.size += len(value)
            return value
        clipped = value[:remaining] + "\n[output truncated]"
        self.parts.append(clipped)
        self.size = max_chars
        self.truncated = True
        return clipped

    def output(self) -> str:
        return "".join(self.parts)


@dataclass
class AgentOutputFilter:
    alias: str
    is_codex: bool

    @classmethod
    def for_alias(cls, alias: str) -> "AgentOutputFilter":
        is_codex = alias.strip().lower() == "codex"
        return cls(alias=alias, is_codex=is_codex)

    def filter(self, stream: str, text: str) -> str:
        if not self.is_codex or stream not in {"stdout", "stderr"}:
            return text
        return strip_codex_preamble_text(text)


def configured_agents() -> dict[str, AgentCommand]:
    agents: dict[str, AgentCommand] = {}
    for alias, default in DEFAULT_COMMANDS.items():
        raw = os.getenv(f"DOCS_WORKBENCH_AGENT_{alias.upper()}_COMMAND", default).strip()
        command = shlex.split(raw) if raw else []
        agents[alias] = AgentCommand(alias=alias, label=AGENT_LABELS[alias], command=command)
    return agents


def list_agents() -> list[AgentInfo]:
    return [
        AgentInfo(alias=agent.alias, label=agent.label, available=agent.available, command=agent.command)
        for agent in configured_agents().values()
    ]


def resolve_agent(alias: str) -> AgentCommand:
    clean = alias.strip().lower()
    agents = configured_agents()
    if clean not in agents:
        raise VaultError(f"Unknown AI agent: {alias}")
    agent = agents[clean]
    if not agent.command:
        raise VaultError(f"AI agent has no configured command: {alias}")
    if not agent.available:
        raise VaultError(f"AI agent command is not available: {agent.command[0]}")
    return agent


def heartbeat_seconds() -> float:
    return max(0.0, float(os.getenv("DOCS_WORKBENCH_AI_HEARTBEAT_SECONDS", "15")))


def stream_drain_seconds() -> float:
    return max(0.0, float(os.getenv("DOCS_WORKBENCH_AI_STREAM_DRAIN_SECONDS", "2")))


def run_agent(alias: str, context_markdown: str, timeout_seconds: int | None = None, cwd: str | None = None) -> AgentRun:
    for event in stream_agent(alias, context_markdown, timeout_seconds=timeout_seconds, cwd=cwd, heartbeat_interval=0):
        if event.result is not None:
            return event.result
    raise VaultError("AI agent ended without a result")


def stream_agent(
    alias: str,
    context_markdown: str,
    timeout_seconds: int | None = None,
    cwd: str | None = None,
    heartbeat_interval: float | None = None,
) -> Iterator[AgentStreamEvent]:
    agent = resolve_agent(alias)
    timeout = timeout_seconds or int(os.getenv("DOCS_WORKBENCH_AI_TIMEOUT_SECONDS", "120"))
    output_limit = int(os.getenv("DOCS_WORKBENCH_AI_OUTPUT_LIMIT_CHARS", "200000"))
    heartbeat = heartbeat_seconds() if heartbeat_interval is None else max(0.0, heartbeat_interval)
    drain_timeout = stream_drain_seconds()
    started = time.monotonic()
    process = subprocess.Popen(
        agent.command,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        cwd=cwd,
        bufsize=1,
    )
    if process.stdin:
        process.stdin.write(context_markdown)
        process.stdin.close()

    queue: Queue[tuple[str, str]] = Queue()

    def read_stream(name: str, stream) -> None:
        if stream is None:
            return
        for line in iter(stream.readline, ""):
            queue.put((name, line))
        stream.close()

    threads = [
        threading.Thread(target=read_stream, args=("stdout", process.stdout), daemon=True),
        threading.Thread(target=read_stream, args=("stderr", process.stderr), daemon=True),
    ]
    for thread in threads:
        thread.start()

    stdout = StreamAccumulator([])
    stderr = StreamAccumulator([])
    output_filter = AgentOutputFilter.for_alias(agent.alias)
    timed_out = False
    exited_at: float | None = None
    last_event_at = started
    while process.poll() is None or any(thread.is_alive() for thread in threads) or not queue.empty():
        now = time.monotonic()
        if process.poll() is None and now - started > timeout:
            timed_out = True
            process.kill()
        if process.poll() is not None:
            exited_at = exited_at or now
            if queue.empty() and any(thread.is_alive() for thread in threads) and now - exited_at > drain_timeout:
                break
        try:
            stream, text = queue.get(timeout=0.05)
        except Empty:
            if heartbeat and time.monotonic() - last_event_at >= heartbeat:
                last_event_at = time.monotonic()
                yield AgentStreamEvent(stream="keepalive")
            continue
        text = output_filter.filter(stream, text)
        if stream == "stdout":
            text = stdout.append(text, output_limit)
        else:
            text = stderr.append(text, output_limit)
        if text:
            last_event_at = time.monotonic()
            yield AgentStreamEvent(stream=stream, text=text)

    for thread in threads:
        thread.join(timeout=0.1)
    duration_ms = int((time.monotonic() - started) * 1000)
    raw_stdout = stdout.output()
    raw_stderr = stderr.output()
    yield AgentStreamEvent(
        stream="result",
        result=AgentRun(
            stdout=clean_agent_output(agent.alias, raw_stdout),
            stderr=clean_agent_output(agent.alias, raw_stderr),
            exit_code=None if timed_out else process.returncode,
            timed_out=timed_out,
            duration_ms=duration_ms,
            token_usage=parse_token_usage(f"{raw_stdout}\n{raw_stderr}"),
        ),
    )
