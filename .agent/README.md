# Shared Agent Context

This folder is the canonical source for reusable AI-agent guidance in this
workspace.

Use it this way:

- Put durable project rules in `rules/<name>/RULE.md`.
- Put reusable agent procedures in `skills/<name>/SKILL.md`.
- Put documentation and spec indexes in `specs/`.
- Put repeatable project workflows in `workflows/<name>/WORKFLOW.md`.
- Put command notes or slash-command source material in `commands/`.

Agent-specific folders such as `.claude/`, `.codex/`, `.cursor/`, and `.gemini/`
should link back here. If an agent folder loses its links, recreate them from
the repo root:

```bash
for shared_dir in commands rules skills specs workflows; do
  ln -s ../.agent/$shared_dir .claude/$shared_dir
  ln -s ../.agent/$shared_dir .codex/$shared_dir
  ln -s ../.agent/$shared_dir .cursor/$shared_dir
  ln -s ../.agent/$shared_dir .gemini/$shared_dir
done
```

Only run the commands for links that do not already exist.

