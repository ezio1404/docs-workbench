# Claude Handoff — BE Upgrade Plan 2026-05-22

Date: 2026-05-22 (Asia/Manila)
Status: 9 BE phases shipped this session; 277 tests pass; no regressions.
Audience: Claude Code / local agent taking over the BE upgrade-plan workstream.

---

## Read First

1. `AGENTS.md`
2. `.agent/rules/cpo-cto/RULE.md`
3. `.agent/rules/repo-hygiene/RULE.md`
4. `ai_docs/_ONGOING/upgrade-plan/HANDOFF.md` (authoritative running state)
5. `ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md`
6. `ai_docs/_ARCHIVE/tracking/upgrade-plan-phase-ledger.md`

---

## What Was Shipped This Session

All items in this section were implemented, tested, and closed out in the
2026-05-22 session. The user's standing instruction was to skip heavy deps
(Docling, OCR, MarkItDown) and ship lightweight features.

### H-32 — Git history / blame

New module `apps/api/docs_workbench_api/git_history.py`.

- `is_git_repo(vault_root)` — returns True if any directory in the tree is a
  git repository.
- `git_log(vault_root, rel_path, limit=50)` — read-only `git --no-pager log`.
- `git_blame(vault_root, rel_path)` — read-only `git --no-pager blame
  --line-porcelain`.
- Key design: `vault.root` may be a subdirectory of the git repo (e.g.,
  `project/ai_docs` inside `project/`). `_resolve()` finds the git root via
  `git rev-parse --show-toplevel` and re-anchors the vault-relative path before
  passing it to git.
- Degrades gracefully (returns `[]`) when git is unavailable or the vault is
  not in a git repo. Tests skip with `pytest.mark.skipif(shutil.which("git")
  is None, ...)`.

New endpoints:
```
GET /api/git/history?path=&vault_id=&limit=   → GitHistoryResult
GET /api/git/blame?path=&vault_id=            → GitBlameResult
```

Closeout: `ai_docs/closeouts/2026-05-22-be-h32-git-history.md`
Tests: `apps/api/tests/test_git_history.py` (16 tests)

---

### D-16 — Cross-document annotation graph

New function `read_vault_annotations(vault, paths=None)` in
`apps/api/docs_workbench_api/annotations.py`.

- Walks `<vault>/.airead/annotations/**/*.annotations.json` (sorted).
- Optional `paths` argument filters to a subset of documents.
- Silently skips unreadable or corrupt sidecars.

New models: `VaultAnnotation(doc, annotation)`,
`VaultAnnotationListResult(total, items)`.

New endpoints:
```
GET /api/annotations/vault?vault_id=             → VaultAnnotationListResult
GET /api/annotations/by-tag?vault_id=&tag=       → VaultAnnotationListResult
```

`by-tag` resolves the frontmatter tag via `vault.tag_index()` to a list of
document paths, then calls `read_vault_annotations(..., paths=...)`.

Closeout: `ai_docs/closeouts/2026-05-22-be-d16-cross-doc-annotations.md`
Tests: 7 tests appended to `apps/api/tests/test_annotations.py`

---

### E-20 — File move / rename / delete

New module `apps/api/docs_workbench_api/file_ops.py`.

- `move_file(vault, rel_path, new_rel_path)` — moves the file, moves annotation
  and bookmark sidecars, rewrites path strings in `recents.json` and `pins.json`.
  Returns `{old_path, new_path, version_bump_required: True}`.
- `delete_file(vault, rel_path)` — deletes file and its sidecars, removes from
  recents and pins. Returns `{path, deleted: True}`.
- `_safe_write_path(vault, rel_path)` — validates destination without requiring
  existence (complements `vault.safe_path`).
- All sidecar operations swallow `OSError` / `json.JSONDecodeError` — the file
  move is the primary operation, sidecar rewriting is best-effort.

New models: `FileMoveRequest`, `FileMoveResult`, `FileDeleteRequest`,
`FileDeleteResult`.

New endpoints:
```
POST /api/files/move?vault_id=      body {path, new_path}  → FileMoveResult
POST /api/files/rename?vault_id=    body {path, new_path}  → FileMoveResult
POST /api/files/delete?vault_id=    body {path}            → FileDeleteResult
```

Move and rename share one implementation; two endpoints exist for FE vocabulary.

Closeout: `ai_docs/closeouts/2026-05-22-be-e20-file-ops.md`
Tests: `apps/api/tests/test_file_ops.py` (16 tests)

---

### D-17 — Memory promotion + search indexing

`POST /api/ai/memory/promote` — the explicit "save this AI answer to searchable
memory" action, distinct from the auto-save path in `POST /api/ai/memory` (which
doesn't index).

**Search index change (schema v1 → v2):**

Added `pinned INTEGER NOT NULL DEFAULT 0` column to the `documents` table in
`apps/api/docs_workbench_api/search_index.py`.

- `pinned = 0` — indexed by the regular vault scan sweep; removed automatically
  when the file disappears from the fingerprint.
- `pinned = 1` — indexed explicitly by `index_single_file()`. Survives
  `_update_index` passes. `_update_index` now queries `WHERE pinned = 0` for
  stale-detection and deletes `WHERE … AND pinned = 0`.

New public function `index_single_file(root, rel_path) → bool` — opens the DB,
deletes any existing entry, calls `_index_file`, sets `pinned = 1`, commits.

The promote route calls `append_memory_turn` (writes `.airead/memory/<path>.chat.md`)
then `index_single_file(vault.root, memory_path)`. The memory file is parsed as
markdown (suffix `.md`; frontmatter + conversation turns become searchable
chunks). In search results its `source` field is `.airead`.

New model: `AIMemoryPromoteResult(path, memory_path, saved, indexed: bool)`.

New endpoint:
```
POST /api/ai/memory/promote?vault_id=   body AIMemoryAppendRequest  → AIMemoryPromoteResult
```

Closeout: `ai_docs/closeouts/2026-05-22-be-d17-memory-promote.md`
Tests: `apps/api/tests/test_memory_promote.py` (7 tests)

---

### G-29 — Path-traversal regression suite + null-byte bug fix

**Bug fixed in `vault.safe_path`:** null bytes in paths caused Python's
`os.path.realpath` to raise `ValueError` (not `VaultError`), which would have
produced a 500. Fixed by checking `"\x00" in clean` before `.resolve()` and
wrapping `.resolve()` in `try/except (ValueError, OSError)`.

**Same fix applied to `file_ops._safe_write_path`.**

New test file `apps/api/tests/test_path_traversal.py` (56 tests):

- `vault.safe_path` — 14 traversal vectors rejected: `..`, leading slash,
  Windows separators, URL-encoded `%2e%2e`, null bytes, trailing-slash tricks.
- `.airead` sidecar paths rejected (7 paths).
- Blank/whitespace paths rejected (4 variants).
- Symlink escape tests: file symlink and directory symlink pointing outside the
  vault — both blocked because `.resolve()` follows symlinks then
  `relative_to(vault.root)` fails.
- Valid paths still accepted (3 tests).
- `_safe_write_path` traversal vectors (4) and airead paths (2) rejected.
- Note documented in test: leading-slash paths (e.g., `/etc/passwd`) normalise
  to `vault_root/etc/passwd` via `lstrip("/")` — not a traversal vector.
- API-level smoke tests across read, annotations, bookmarks, files/move,
  files/delete, and git/history endpoints.

Closeout: `ai_docs/closeouts/2026-05-22-be-g29-path-traversal.md`

---

## Previously Shipped (same context, before summary)

These items were confirmed shipped in the handoff summary at session start but
completed before the context rolled:

| Item | What | Closeout |
|---|---|---|
| F-25 | `GET /api/health` and `GET /api/ready` | `2026-05-22-be-f25-h33-tags-health.md` |
| H-33 | Tag/frontmatter aggregate index; `GET /api/tags`, `/api/tags/{tag}/documents`, `/api/frontmatter/{field}/values` | same |
| H-31 | Wiki-link/backlink graph; `GET /api/backlinks`, `GET /api/links/resolve` | `2026-05-22-be-h31-backlinks.md` |
| H-35 | Recent/pinned files; `GET /api/recents`, `GET /api/pins`, `POST /api/pins`, `DELETE /api/pins`; hooked into `GET /api/read` side-effect | `2026-05-22-be-h35-recents-pins.md` |

---

## Complete Endpoint Surface (as of 2026-05-22)

All endpoints currently in `apps/api/docs_workbench_api/main.py`:

```
Ops / health
  GET  /api/health
  GET  /api/ready

Vault / scanning
  POST /api/scan
  GET  /api/paths
  DEL  /api/paths
  GET  /api/tree
  GET  /api/fingerprint

File browsing
  POST /api/folders/open
  POST /api/folders/pick
  GET  /api/files
  POST /api/files/open
  GET  /api/assets

Reading
  GET  /api/read

Search
  GET  /api/search

Tags / frontmatter
  GET  /api/tags
  GET  /api/tags/{tag}/documents
  GET  /api/frontmatter/{field}/values

Links / graph
  GET  /api/backlinks
  GET  /api/links/resolve

Recents / pins
  GET  /api/recents
  GET  /api/pins
  POST /api/pins
  DEL  /api/pins

Git (read-only)
  GET  /api/git/history
  GET  /api/git/blame

File operations
  POST /api/files/move
  POST /api/files/rename
  POST /api/files/delete

Annotations
  GET  /api/annotations/vault
  GET  /api/annotations/by-tag
  GET  /api/annotations
  POST /api/annotations
  PATCH /api/annotations/{id}
  DEL  /api/annotations/{id}

Bookmarks
  GET  /api/bookmarks
  POST /api/bookmarks
  PATCH /api/bookmarks/{id}
  DEL  /api/bookmarks/{id}

Compare
  GET  /api/compare

AI
  GET  /api/ai/agents
  POST /api/ai/pack
  GET  /api/ai/sessions
  POST /api/ai/sessions
  GET  /api/ai/sessions/{id}
  GET  /api/ai/memory
  POST /api/ai/memory/promote    ← new this session
  POST /api/ai/memory
  POST /api/ai/run
  POST /api/ai/run/stream
```

---

## Test Count

| Checkpoint | Tests |
|---|---|
| Session start (before H-32) | 175 |
| After H-32 | 191 |
| After D-16 | 198 |
| After E-20 | 214 |
| After D-17 | 221 |
| After G-29 | **277** |

All 277 pass in ~9 s. No tests skipped (git tests skip only when the `git`
binary is absent, which it isn't on this machine).

---

## New Modules (this session)

| File | Purpose |
|---|---|
| `apps/api/docs_workbench_api/git_history.py` | Git log / blame subprocess wrapper |
| `apps/api/docs_workbench_api/file_ops.py` | Move / rename / delete with sidecar rewrite |

---

## Key Design Decisions (carry forward)

**Git path resolution** — always find the git repo root via `git rev-parse
--show-toplevel`, then re-anchor vault-relative paths before passing to git.
`vault.root` may be a subdirectory of the repo.

**Sidecar operations are best-effort** — any `OSError` or `json.JSONDecodeError`
during sidecar rewriting (move/delete) is silently swallowed. The primary file
operation is the authoritative one.

**`version_bump_required: True` on every move/rename** — annotations and
bookmarks reference documents by path; moving a file makes existing
version-tokens stale. FE must invalidate its query cache.

**`pinned` column in search index** — explicitly promoted files (memory) are
invisible to the regular vault sweep and survive `_update_index` passes.
Schema v2. Future manually-indexed content (e.g., extracted sidecar cache)
should also use `index_single_file` to set `pinned = 1`.

**Null-byte paths fixed** — both `vault.safe_path` and `file_ops._safe_write_path`
now check for `"\x00"` before calling `.resolve()` and wrap resolve in
`try/except (ValueError, OSError)`.

**Leading-slash normalisation** — `lstrip("/")` converts `/etc/passwd` →
`etc/passwd`. This is safe (resolves inside vault) and intentional. Not a
traversal vector.

---

## Shipped This Session (second pass, 2026-05-22 afternoon)

| Item | Description | Closeout |
|---|---|---|
| G-27 | `get_vault` → FastAPI `Depends()`; `VaultDep` type alias; 41 handlers updated; 62 token-rejection tests | `2026-05-22-be-g27-h34-f24-non-docling-bundle.md` |
| H-34 | `POST /api/bundle` → HTML or zip; `html.escape()` sanitization; in-page CSP; zip with sources + annotations + index.html + meta | same |
| F-24 | `vault_log.py` ring buffer; emit on move/rename/delete/ask/memory_promote; `GET /api/log`; `VaultLogResult` | same |

Test count after this pass: **365 passed**.

---

## Remaining BE Items (not started)

In rough priority order for the next session:

| Item | Description | Blocked on |
|---|---|---|
| H-30 | Version-aware Compare — date-prefixed siblings as logical doc versions | Config design (need product decision on date-prefix heuristic) |
| G-28 | Sanitize extracted markdown on write to `.airead/cache/` | A-1 (deferred) |
| D-18 | Entity index — people/projects/files in `.airead/index/entities.sqlite3` | "optional, later" per plan |
| E-19 | Convert-on-export via Docling/Pandoc | A-1 (deferred) |
| E-21 | Vault snapshot/restore | ADR required |
| E-22 | File watcher SSE | F-23 SSE envelope |
| B-6 | Citation-first retrieval API | A-* (deferred) |
| A-1..A-5 | Extraction lane (Docling, OCR, MarkItDown) | Deferred by user — skip heavy deps |

FE Phase 7 (operational routes) is blocked on BE Phase A-5, B-6, and H-30.

---

## Key Design Decisions (carry forward)

**`VaultDep = Annotated[Vault, Depends(get_vault)]`** — all new endpoints must
declare `vault: VaultDep` to get a vault; structurally prevents bypass. Put
`vault: VaultDep` before any `= Query(...)` params to satisfy Python argument
ordering.

**Bundle sanitization** — `html.escape()` on all source content before
embedding in HTML. In-page `Content-Security-Policy` meta covers rendered
bundles. Zip entry names use `_safe_filename()` to strip traversal vectors.

**Log best-effort** — `vault_log.emit()` swallows all exceptions. A log write
failure must never fail a request. `_rotate()` keeps at most `_max_entries`
lines; default 1000.

---

## Verification

```bash
# from repo root
.venv/bin/pytest apps/api/tests/ -x --tb=short -q
# expected: 365 passed
```
