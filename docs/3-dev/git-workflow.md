# Git Workflow

## Branches

`main` is the only long-lived branch. There is no `dev` or `stg` branch.

| Branch | Purpose |
|--------|---------|
| `main` | The working product |
| `feat/short-description` | New feature |
| `fix/short-description` | Bug fix |
| `docs/short-description` | Documentation only |
| `chore/short-description` | Config, tooling, repo upkeep |

Branch from `main`, merge back to `main`, and delete the branch afterwards.

## Commit Messages

Format: `type(scope): short description`. The scope is optional.

| Type | When |
|------|------|
| `feat` | New feature |
| `fix` | Bug fix |
| `test` | Adding or updating tests |
| `docs` | Documentation |
| `refactor` | Code change, no behavior change |
| `chore` | Dependencies, config, tooling |
| `security` | Security-related fix |

Examples from this repo:

```
feat(board): Phase 5 — Board as a workspace tab inside AppShell
docs(roadmap): refresh ROADMAP.md for 2026-10
chore(docs): reorganize docs, archive stale and scaffold files
```

When a file is both moved and heavily edited, commit the move first and the
edit second. Git then records a rename and `git log --follow` keeps working.

## Before Merging

There is no CI. Run the checks yourself:

```bash
pnpm run lint            # API py_compile, web line caps and tsc
pnpm run test:unit       # API pytest, web tsc (the CLI tests run from apps/cli)
pnpm run smoke           # static policy checks, API import, web build
```

Use the pull request template (`.github/PULL_REQUEST_TEMPLATE.md`).

## Line Endings

`.gitattributes` stores and checks out every text file with LF. `.cmd` and
`.ps1` files are CRLF. Do not override this with `core.autocrlf`.

## Rules For Agents

- Commit and push only when the owner asks.
- Do not run `git reset --hard`, `git checkout --` or `rm -rf` unless the owner
  asks for it.
- Retire files with `git mv` into `ai_docs/_ARCHIVE/`. Do not delete them.

## Tags And Versioning

No release has been tagged and every package is at `0.0.0`. When the first
release is cut, use semantic versioning (`MAJOR.MINOR.PATCH`):

```bash
git tag -a v0.1.0 -m "First release"
```
