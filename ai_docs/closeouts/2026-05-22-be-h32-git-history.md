# BE H-32 — Git History / Blame

Date: 2026-05-22
Phase: H-32
Status: Complete

## What changed

### `apps/api/docs_workbench_api/git_history.py` (new)

Read-only git history helpers:

- `_git_repo_root(path)` — runs `git rev-parse --show-toplevel`; returns `Path`
  or `None`.
- `is_git_repo(vault_root)` — True if vault is inside a git repo.
- `_resolve(vault_root, rel_path)` — computes `(git_root, path_relative_to_git_root)`
  so that vault-relative paths work even when `vault.root` is a subdirectory of
  the git repo (e.g., `project/ai_docs` inside `project/`).
- `git_log(vault_root, rel_path, limit=50)` — runs
  `git --no-pager log --format=<unit-sep-format> -<limit> -- <path>`.
  Returns a list of dicts with keys `hash`, `author_name`, `author_email`,
  `date`, `subject`.
- `git_blame(vault_root, rel_path)` — runs
  `git --no-pager blame --line-porcelain -- <path>`.
  Returns a list of dicts with keys `line_number`, `commit_hash`, `author`,
  `date`, `content`.

All calls set `GIT_PAGER=""` and `GIT_OPTIONAL_LOCKS=0` in the subprocess env.
Timeout: 10 s for log, 30 s for blame. Both return `[]` if not in a git repo or
if git is not installed.

### `apps/api/docs_workbench_api/models.py`

New models:
- `GitCommit(hash, author_name, author_email, date, subject)`
- `GitHistoryResult(path, commits: list[GitCommit])`
- `GitBlameLine(line_number, commit_hash, author, date, content)`
- `GitBlameResult(path, lines: list[GitBlameLine])`

### `apps/api/docs_workbench_api/main.py`

- Import `git_blame, git_log, is_git_repo` from `.git_history`.
- Import new models.
- New routes:
  - `GET /api/git/history?path=&vault_id=&limit=` → `GitHistoryResult`
    (`limit`: ge=1, le=500, default=50)
  - `GET /api/git/blame?path=&vault_id=` → `GitBlameResult`

### `apps/api/tests/test_git_history.py` (new, 16 tests)

All tests skip if `git` is not on PATH (`shutil.which("git") is None`).

Git fixture: `make_git_project` creates a git repo at `project/` with two
commits to `ai_docs/reads/alpha.md`. The test client scans with
`prefer_ai_docs=True`, so `vault.root = project/ai_docs` and vault-relative
paths are `reads/alpha.md`.

Unit tests: `is_git_repo` true/false, `git_log` returns commits/fields/limit/
empty-for-untracked/empty-outside-repo, `git_blame` returns lines/fields/
empty-outside-repo.

Integration tests: `GET /api/git/history` happy path, limit param, empty for
untracked file, schema; `GET /api/git/blame` happy path, schema.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
191 passed in 6.14s
```

## Design decisions

**Path resolution via git root** — `vault.root` may be a subdirectory of the git
repo (e.g., `project/ai_docs`). Running `git log -- reads/alpha.md` from
`project/ai_docs` would miss commits because git tracks the path relative to its
own root. The `_resolve` helper finds the git root and re-anchors the path.

**Read-only** — only `git log` and `git blame` are exposed. No write operations.

**Query params for path** — consistent with `/api/read`, `/api/backlinks`, etc.
BE-PLAN used `/{id}/history` path-segment style but query params are safer for
vault-relative paths that contain slashes.

**Graceful no-git** — returns empty results (not 500) when git is unavailable or
the directory is not a git repo. FE can hide the UI affordance when the history
endpoint returns an empty list.

**`--no-pager` flag position** — must be `git --no-pager log`, not
`git log --no-pager`. Learned during implementation.

## Next step

All deferred H items (H-30 version-aware compare, H-34 share-bundle) depend on
heavier infrastructure or explicit user direction. Next focus is FE Phase 7
(operational routes) or user-directed work.
