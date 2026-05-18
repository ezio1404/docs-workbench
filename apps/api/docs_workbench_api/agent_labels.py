from __future__ import annotations


AGENT_LABELS = {
    "cc": "Claude Code",
    "codex": "Codex",
    "gemini": "Gemini",
}


def agent_label(agent: str) -> str:
    return AGENT_LABELS.get(agent, agent.strip() or "Agent")
