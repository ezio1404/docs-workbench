# BE P0.1 — API Package Manifest

Date: 2026-05-22
Phase: BE Phase 0 / P0.1
Status: Complete

## What changed

Created `apps/api/pyproject.toml` — the package manifest for the
`docs-workbench-api` Python package.

The file introduces:
- A named installable package (`docs-workbench-api`) with a minimal base
  dependency set: `fastapi>=0.115.0`, `uvicorn[standard]>=0.30.0`,
  `pydantic>=2`, `pydantic-settings>=2`.
- Eight `[project.optional-dependencies]` extras: `docling`, `ocr`,
  `markitdown`, `embeddings`, `postgres`, `celery`, `sqlite-vec`, and `dev`.
- `hatchling` as the build backend. Hatchling auto-detects
  `apps/api/docs_workbench_api/` as the package root without extra config.

No source files under `apps/api/docs_workbench_api/` were modified.
Root `pyproject.toml` was not modified (workspace membership deferred).

## Why

BE-PLAN.md P0.1 requires this manifest so that every "behind a `[docling]`
extra" claim in the plan becomes a real, pip-installable gate rather than a
comment in code. Without a package manifest, optional dependencies cannot be
declared or installed selectively. This is Precondition 1 of 3 blocking Phase A.

## Acceptance evidence

```
$ uv pip install -e 'apps/api[dev]' --dry-run
Resolved 32 packages in 732ms
Would download 3 packages
Would install 5 packages
 + coverage==7.14.0
 + docs-workbench-api @ file:///home/.../apps/api
 + pydantic-settings==2.14.1
 + pytest-asyncio==1.3.0
 + pytest-cov==7.1.0

$ git diff --check
(no output — whitespace clean)
```

`uv` resolved the manifest against the existing environment (27 packages
already satisfied), found the `dev` extra cleanly, and produced no errors.

## Deferred decisions / known follow-ons

- **Root workspace membership (Open Question 7, BE-PLAN §P0.1):** Root
  `pyproject.toml` still has `[tool.uv] package = false` and does not declare
  a `[tool.uv.workspace]`. Adding `apps/api` as a workspace member is deferred
  until P0.2 work confirms whether `uv sync` at root should install the API
  package automatically. The manifest is installable via `uv pip install -e`
  today without workspace membership.
- **`apps/api/package.json` script audit:** The `test` and `lint` scripts
  invoke `uv run pytest tests` and `uv run python -m py_compile ...` without
  `--extra dev`. After this manifest ships, `uv run` inside `apps/api/` will
  resolve against the new `apps/api/pyproject.toml`. The `dev` extra (pytest,
  pytest-asyncio, pytest-cov) must be added to the environment before those
  scripts will work. This is a P0.2-time fix.
- **Python floor:** This manifest requires `>=3.11`; root requires `>=3.12`.
  The effective floor is `>=3.12`. No change needed; noted for clarity.

## Next step

P0.2 — Replace `LIKE %needle%` with `MATCH` + `bm25()` in `search_index.py`
and move the store to `.airead/index/search.sqlite3` (durable FTS5).
