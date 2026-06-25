# AI Assisted Change Workflow

Use this workflow when a change is substantially generated, reviewed, or
implemented by AI.

## Steps

1. State the intended behavior before editing.
2. Inspect current code and docs.
3. Keep prompts, assumptions, and generated artifacts reviewable.
4. Add or update tests for AI-generated logic.
5. Update the PR template AI-assisted section.
6. Use `.agents/skills/ai-documentation-policy/SKILL.md`, then close meaningful
   AI/dev sessions with one compact note under
   `ai_docs/closeouts/YYYY-MM-DD-short-title.md`.
7. Record notable decisions in `DECISIONS.md` or an ADR.

## Guardrails

- Do not trust generated APIs without checking installed dependencies or docs.
- Do not commit secrets copied from prompts, logs, or screenshots.
- Do not hide AI assistance in review notes.
- Use `docs/3-dev/ai-documentation-policy.md` to decide whether a bug,
  concern, handoff, refactor, performance finding, review, case study, ledger
  row, or ADR needs a specialized document.
