# Repo Hygiene Rule

## Scope

Apply this rule before editing, testing, moving files, or running git commands.

## Working Tree Safety

- The workspace may contain user changes. Do not revert or delete changes you did not make.
- Inspect `git status --short` before broad edits when the project is a git repository.
- Do not use destructive commands such as `git reset --hard`, `git checkout --`, or `rm -rf` unless the user explicitly requests them.

## File Organization

- Keep durable agent guidance in `.agents/`.
- Keep generated secrets out of git.
- Preserve documentation history unless the user asks for replacement.
- Prefer moving or narrowing files over deleting content when organizing.

## Verification

- Use the cheapest meaningful verification first.
- Prefer `just test`, `just lint`, and `just smoke` when the generated project keeps the default task runner.
- If a project changes stacks, update `justfile`, CI, and setup docs together.
- Report skipped checks and why they were skipped.

