# BE Closeout — G-27, H-34, F-24 (Non-Docling bundle)

Date: 2026-05-22 (Asia/Manila)
Status: Complete. 277 → 365 tests pass; no regressions.

---

## Scope

Three non-Docling BE items shipped in one session per user direction to skip
extraction-lane heavy deps and focus on remaining non-blocked work.

---

## G-27 — Per-vault sandbox token enforcement

**What changed:**
- `get_vault()` in `main.py` converted from a plain helper to a proper FastAPI
  `Depends()` function. Signature now uses `vault_id: str = Query(...)` so
  FastAPI injects and validates the token before any handler body runs.
- `VaultDep = Annotated[Vault, Depends(get_vault)]` type alias added. All 41
  path-touching handlers updated from `vault_id: str = Query(...) → vault =
  get_vault(vault_id)` to `vault: VaultDep`.
- `test_path_registry.py` three direct-call tests updated: pass `vault=vault`
  instead of `vault_id=vault_id`.
- New `tests/test_vault_token_enforcement.py` (62 tests): missing vault_id → 422,
  tampered vault_id → 400, cross-vault token → no-500 across 19 GET endpoints +
  5 POST/PATCH/DELETE endpoints.

**Security value:** New endpoints structurally cannot bypass vault enforcement —
they must declare `vault: VaultDep` to get a Vault object. No logic changed;
`vault_from_id()` already embedded the signed vault root in the token.

**Files changed:**
- `apps/api/docs_workbench_api/main.py` — all 41 vault-touching handlers
- `apps/api/tests/test_path_registry.py` — 3 direct-call fixes
- `apps/api/tests/test_vault_token_enforcement.py` — new (62 tests)

---

## H-34 — Share-bundle export

**What changed:**
- New `apps/api/docs_workbench_api/bundle.py`:
  - `build_bundle_html(vault, paths, title)` — self-contained HTML page with
    `Content-Security-Policy` in-page meta, `html.escape()` sanitization,
    embedded annotations.
  - `build_bundle_zip(vault, paths, title)` — zip with `sources/`, optional
    `annotations/` sidecars, `index.html`, and `bundle-meta.json`.
  - `_safe_filename()` — strips traversal vectors from paths used as zip entry
    names.
- New model `BundleRequest(paths, title, format)` in `models.py`.
- New endpoint `POST /api/bundle` → `Response` (HTML or zip, attachment).
- `VaultDep` enforced; missing/tampered vault_id → 422/400.
- New `tests/test_bundle.py` (13 tests): HTML content, multi-path, XSS
  sanitization, CSP presence, custom title, zip structure, zip content,
  zip index sanitization, zip meta, token enforcement, format validation,
  traversal path graceful handling.

**Files changed:**
- `apps/api/docs_workbench_api/bundle.py` — new
- `apps/api/docs_workbench_api/models.py` — `BundleRequest`
- `apps/api/docs_workbench_api/main.py` — import + endpoint
- `apps/api/tests/test_bundle.py` — new (13 tests)

---

## F-24 — Structured logs + .airead/log/ ring buffer

**What changed:**
- New `apps/api/docs_workbench_api/vault_log.py`:
  - `emit(vault_root, event, path, detail)` — appends NDJSON entry, rotates to
    `max_entries` lines; swallows all errors (best-effort, never crashes a request).
  - `read_log(vault_root, limit)` — returns most-recent entries.
  - `configure(max_entries)` — one config knob for ring-buffer retention
    (default: 1000).
  - Log file: `<vault>/.airead/log/events.jsonl`. Permissions: 0o600 via
    `os.open(..., O_CREAT | O_APPEND, 0o600)`.
  - Entry shape: `{ts, event, vault, path?, detail?}`.
- Log emissions wired into 4 handlers in `main.py`:
  - `files_move` → event `"move"`
  - `files_rename` → event `"rename"`
  - `files_delete` → event `"delete"`
  - `ai_run` → event `"ask"` with agent + mode
  - `ai_memory_promote` → event `"memory_promote"` with indexed flag
- New model `VaultLogResult(entries, total)` in `models.py`.
- New endpoint `GET /api/log` — returns entries for a vault; `VaultDep` enforced.
- New `tests/test_vault_log.py` (13 tests): unit tests for emit/read/rotate/
  configure + API tests for empty vault, delete recording, rename recording,
  limit param, missing vault_id.

**Files changed:**
- `apps/api/docs_workbench_api/vault_log.py` — new
- `apps/api/docs_workbench_api/models.py` — `VaultLogResult`
- `apps/api/docs_workbench_api/main.py` — import + 5 emit calls + endpoint
- `apps/api/tests/test_vault_log.py` — new (13 tests)

---

## Verification

```
.venv/bin/pytest apps/api/tests/ --tb=short -q
# 365 passed in ~14s
```

No tests skipped, no failures.

---

## Test count progression

| After | Tests |
|---|---|
| Session start | 277 |
| G-27 | 339 |
| H-34 | 352 |
| F-24 | 365 |

---

## Source of truth

`ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md` and `HANDOFF.md`. This closeout
supersedes the G/H/F status rows in those files.

---

## Remaining risk

- `GET /api/log` is read-only but exposes vault-local operation history; the
  token enforcement (VaultDep) limits access to the token holder. No sensitive
  data (prompts, file content) is stored in log entries by design — only event
  names, paths, and agent labels.
- Bundle XSS sanitization uses `html.escape()`. This is correct for `<pre>`
  block content. If the FE ever renders bundle HTML inside an iframe with a
  permissive parent CSP, the in-page CSP meta tag provides defense-in-depth.
- Ring-buffer rotation (`_rotate`) reads and rewrites the entire log file on
  every emit when over the limit. For 1000-entry default this is ~100 KB max —
  acceptable for a local tool. If vaults generate > 1000 events/session, bump
  `max_entries` via `configure()`.

---

## Remaining non-Docling BE items (not started)

| Item | Description | Blocked on |
|---|---|---|
| H-30 | Version-aware Compare — date-prefixed siblings | Config design decision |
| G-28 | Sanitize extracted markdown on write to cache | A-1 (deferred) |
| D-18 | Entity index — people/projects/files | "optional, later" per plan |
| E-21 | Vault snapshot/restore | ADR required |
| E-22 | File watcher SSE | F-23 SSE envelope |
| B-6 | Citation-first retrieval | A-* (deferred) |
