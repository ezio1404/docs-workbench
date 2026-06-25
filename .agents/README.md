# Shared Agent Context

This folder is the canonical source for reusable AI-agent guidance in this
workspace.

Use it this way:

- Put durable project rules in `rules/<name>/RULE.md`.
- Put reusable agent procedures in `skills/<name>/SKILL.md`.
- Put documentation and spec indexes in `specs/`.
- Put repeatable project workflows in `workflows/<name>/WORKFLOW.md`.
- Put command notes or slash-command source material in `commands/`.

This is the only copy. `AGENTS.md` at the repo root lists everything in here, so
every CLI can see it; each one loads it through its own native mechanism:

- Codex reads `AGENTS.md` natively (no `.codex/` folder).
- Gemini CLI reads `GEMINI.md`, a one-line `@AGENTS.md` import.
- Claude Code reads `CLAUDE.md` (`@AGENTS.md` import) **and** discovers skills
  and commands natively, because `.claude/skills` and `.claude/commands`
  symlink to this folder.

When you add or change shared guidance, edit it here and list it in `AGENTS.md`.
That makes it available to every agent in one step. Keep `.claude/` limited to
those two symlinks plus Claude-only config (`settings*.json`).

