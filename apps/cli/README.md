# `dw` — docs-workbench CLI

A pipe-friendly command-line surface over the docs-workbench vault. It is the
scriptable substrate for agents (the Ask workspace and the future
NotebookLM-style synthesis / ideas canvas) — the role ZenNotes' `zen` CLI plays.

## Design invariant: API-only

`dw` **never touches vault files directly.** Every read and write goes through
the running workbench API so indexing, the vault log, and conflict detection
stay consistent with the web app. If the API is down, write commands fail with a
clear "start the workbench" error rather than editing files behind its back.

## Install

```sh
uv tool install ./apps/cli        # or: pip install ./apps/cli
```

This registers the `dw` console script.

## Configuration

| Variable                  | Default                  | Meaning                          |
| ------------------------- | ------------------------ | -------------------------------- |
| `DOCS_WORKBENCH_API_URL`  | `http://127.0.0.1:8787`  | Base URL of the running API.     |
| `DOCS_WORKBENCH_VAULT`    | current directory        | Vault path (project or ai_docs). |

Both are overridable per-invocation with `--api-url` and `--vault`. Every
command also accepts a global `--json` flag for machine-readable output.

## Commands

| Command                      | Endpoint                          | Notes                                       |
| ---------------------------- | --------------------------------- | ------------------------------------------- |
| `dw list [path]`             | `GET /api/tree`                   | Lists document paths; `path` filters by folder prefix. |
| `dw read <path>`             | `GET /api/read`                   | Raw content (frontmatter + body).           |
| `dw search <query>`          | `GET /api/search`                 | FTS5 ranked by default.                     |
| `dw search <query> --exact`  | `GET /api/search?mode=exact`      | ripgrep literal line search.                |
| `dw search <query> --regex`  | `GET /api/search?mode=regex`      | ripgrep regex line search.                  |
| `dw tags [tag]`              | `GET /api/tags` / `.../{tag}/documents` | All tags, or documents for one tag.   |
| `dw backlinks <path>`        | `GET /api/backlinks`              | Documents linking to `<path>`.              |
| `dw append <path>`           | `GET /api/files/content` + `POST /api/files/write` | Appends stdin via mtime-checked read-modify-write. |

`--regex`/`--exact` require `rg` (ripgrep) on the server; without it the API
returns `501` and `dw` prints the message and exits non-zero.

## Exit codes

| Code | Meaning                                                            |
| ---- | ----------------------------------------------------------------- |
| `0`  | Success.                                                          |
| `1`  | No results / not found, or a generic API error.                   |
| `2`  | Usage error (argparse).                                           |
| `3`  | Could not reach the API — start the workbench.                    |
| `4`  | Write conflict: the file changed since it was read (re-run).      |

## `--json` envelopes

`--json` prints the raw API response object verbatim, so agents can rely on the
documented API shapes:

- `list` → `{"documents": [{"path", "source", "display_title", ...}]}`
- `read` → the `ReadResult` object (`path`, `content`, `frontmatter`, `mtime_ns`, ...).
- `search` → `SearchResultPage` (`items: [{path, line, snippet, highlights, ...}], total, limit, offset`).
- `tags` → `{"tags": [{"tag", "count"}]}`; `tags <tag>` → `{"tag", "paths"}`.
- `backlinks` → `{"path", "backlinks": [...]}`.
- `append` → `FileWriteResult` (`path`, `mtime_ns`, `size`, `version_token`, `created`, `indexed`).

## Examples

```sh
dw search TODO --json | jq -r '.items[].path'
dw list reads
echo "## Appended section" | dw append reads/notes.md
dw backlinks reads/index.md
```
