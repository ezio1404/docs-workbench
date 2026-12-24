# new-project

Use this command to create a project from `_template`.

## Bash

```bash
./new-project <project-name>
```

Non-interactive example:

```bash
./new-project receipt-api \
  --description "Receipt ingestion and normalization API" \
  --user "Solo operator" \
  --must-do-well "Turn receipt uploads into verified expense records" \
  --abandon-reason "If parsing accuracy cannot be measured" \
  --non-interactive
```

## Agent Procedure

1. Ask CPO questions before CTO questions.
2. Run the bash command with the collected answers.
3. Tell the user to fill in `docs/1-product/prd.md` before feature work.
4. Point the user to `AGENTS.md`, `CLAUDE.md`, and `GEMINI.md` (Codex reads `AGENTS.md` directly).
