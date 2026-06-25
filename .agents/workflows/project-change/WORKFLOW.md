# Project Change Workflow

Use this workflow for code, docs, tests, infra, or configuration changes.

## Steps

1. Read `AGENTS.md`, `.agents/rules/repo-hygiene/RULE.md`, and `.agents/specs/SPEC.md`.
2. Inspect the affected files and nearby conventions.
3. Update docs first when the user asks for planning or docs before code.
4. Make focused changes.
5. Run relevant checks:
   - `just lint`
   - `just test`
   - `just smoke`
6. Summarize changed files and verification.

## Guardrails

- Preserve local changes.
- Keep product docs, architecture docs, and automation in sync.
- Do not add dependencies without updating setup docs.

