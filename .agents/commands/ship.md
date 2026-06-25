# ship

Use this command to implement a focused change and verify it.

## Procedure

1. Read the relevant rule and workflow from `.agents/`.
2. Inspect current files before editing.
3. Make the smallest coherent change.
4. Run the cheapest meaningful validation.
5. Summarize changed files, verification, and remaining risk.

## Guardrails

- Do not revert user changes.
- Do not skip docs when the change alters public workflow, API shape, setup, or behavior.
- Do not claim tests passed unless they were run.

