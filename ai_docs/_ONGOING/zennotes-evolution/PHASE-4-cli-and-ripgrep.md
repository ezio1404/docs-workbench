# Phase 4 — ripgrep Backend + `dw` CLI

Status: Not started
Size: M
Depends on: Phase 2 for write commands (read-only commands only need today's API)
Parallel-safe with: Phase 3

Two additive tools. The `dw` CLI is also the substrate for the future
NotebookLM-style synthesis and ideas-canvas work — agents and the canvas both
want a scriptable, pipe-friendly surface over the vault (the role ZenNotes'
`zen` CLI + MCP server play).

## 1. ripgrep search backend

FTS5 stays the ranked/snippeted default; `rg` adds exact/regex line search.

1. `GET /api/search?mode=regex` in `main.py` + a small `rg_search.py`:
   - Shell out to `rg --json`, cwd-scoped to the vault root, honoring the
     same ignore rules as the scanner.
   - Map `rg` JSON events to the existing `SearchResultPage` shape
     (path, line, column, snippet) so the frontend handoff-to-reader flow is
     unchanged.
   - `rg` absent → 501 with a clear message; the UI hides the mode.
   - Timeout + result cap (e.g. 2s / 500 matches) — `rg` over a huge vault
     must not hang a request.
2. Frontend: an "Exact/Regex" chip in the Search workspace next to the
   existing scope chips; results reuse the same list and reader handoff.

## 2. `dw` CLI

1. New package `apps/cli/` (or `tools/dw/`), console script `dw` registered
   in `pyproject.toml`; talks HTTP to the running API (port from
   `DOCS_WORKBENCH_API_URL`, default `http://127.0.0.1:8787`).
2. v1 commands, all with `--json` and pipe-friendly plain output:
   - `dw list [path]` — tree/listing via `/api/tree`.
   - `dw read <path>` — raw content via `/api/read`.
   - `dw search <query> [--regex]` — `/api/search`.
   - `dw tags [tag]` — `/api/tags`, `/api/tags/{tag}/documents`.
   - `dw backlinks <path>` — `/api/backlinks`.
   - `dw append <path>` — stdin → append via the Phase 2 write endpoint
     (read-modify-write with mtime check).
3. **API-only, by decision:** `dw` never touches files directly. One write
   path means indexing and vault logging stay consistent. (Open question
   from planning, resolved: server-down means `dw` write commands fail with
   a clear "start the workbench" error.)
4. Exit codes and `--json` envelopes documented in `apps/cli/README.md` so
   agents (Ask workspace, future canvas) can rely on them.
5. Later (Phase 5): `dw edit <path>` deep-links into the Editor workspace
   via the `docsworkbench://` scheme.

## Verification

- API tests: regex mode returns line-accurate matches; 501 path when `rg`
  missing (monkeypatch); result cap respected.
- CLI tests: each command against a running test API; `--json` output parses;
  `dw append` reflected in subsequent `dw search`.
- Manual: `dw search TODO --json | jq '.results[].path'` works end-to-end.

## Risks

- `rg` availability varies by machine — auto-detect and degrade, mirroring
  the existing AI-CLI-availability pattern in the PRD risk table.
- Two search backends can drift in scope semantics (ignored dirs); share the
  ignore-rule source with the scanner rather than re-declaring it.

## Exit criteria

Regex chip live in Search; `dw` installable via `uv` and covered by tests;
CLI README written; ledger row added. A follow-up discussion doc maps
NotebookLM-style synthesis + canvas onto `dw` + Ask.
