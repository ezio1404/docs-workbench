# Backend Rating — `apps/api/docs_workbench_api/**`

**Stack:** Python 3.12, FastAPI 0.115+, Uvicorn (standard extras), Pydantic v2,
stdlib `sqlite3` (FTS5), `pytest` + `httpx` for tests.
**Size:** 17 modules, ~1.7k Python LOC excluding tests; ~2.3k LOC of tests
across 7 files (`wc -l apps/api/tests/*.py`).
**Lens:** local-first, single-user, one uvicorn worker (see
[README.md](./README.md)).

## Score

| Dimension | Score | One-line verdict |
|---|---:|---|
| Standards | **4 / 5** | Modern FastAPI usage, typed Pydantic v2, explicit error contract, real security hygiene, clean module boundaries. |
| Performance | **4 / 5** | LRU-cached parse/scan + in-memory SQLite FTS5 trigram index + ETag 304 short-circuits — fast on a personal vault. |
| Scaling (local) | **3.5 / 5** | Per-fingerprint LRUs scale to dozens of vaults / thousands of docs. Breaks down on multi-worker uvicorn or shared state. |
| Usability | **4 / 5** | Routes are small, consistent, OpenAPI-driven; error mapping is centralized via `VaultError → HTTPException 400`. |
| Tech utilization | **4 / 5** | FastAPI features used near their sweet spot — lifespan, response_model, Header/Query/Annotated, StreamingResponse for SSE. |
| Trade-offs | **4 / 5** | Most compromises are documented or visible in the code (cache eviction, mtime-based ETag, JSON sidecars, etc.). |

**Weighted: 3.9 / 5 (B+).**

---

## 1. Standards — 4 / 5

**Evidence of strength.**
- **Typed contracts everywhere.** `models.py` is a flat, well-named Pydantic
  v2 surface (`apps/api/docs_workbench_api/models.py:1-402`), and every route
  declares `response_model=` (e.g.
  `apps/api/docs_workbench_api/main.py:232-258`). The generated OpenAPI is the
  source of truth for the FE’s typed client.
- **Defensive path handling.** `Vault.safe_path` resolves under the vault
  root and rejects `.airead/*` sidecars
  (`apps/api/docs_workbench_api/vault.py:560-575`). All read/write paths go
  through it.
- **Real auth-ish layer for local capabilities.** Vault ids are
  base64(payload).hmac_sha256, compared with `hmac.compare_digest`
  (`apps/api/docs_workbench_api/vault_tokens.py:128-142`). The secret file is
  created with `O_EXCL` + `0o600` and rejected if group/other have any access
  or if it is not owner-owned (lines 38-71). That is unusually careful for a
  local tool.
- **Tight HTTP semantics.** ETag, `Cache-Control: private, max-age=0,
  must-revalidate`, and a `Server-Timing` header on hot reads
  (`apps/api/docs_workbench_api/main.py:96-160, 305-323`).
- **Locked-down CSP for view-only HTML.**
  `default-src 'none'; script-src 'none'; connect-src 'none'; ...`
  with `X-Content-Type-Options: nosniff`
  (`apps/api/docs_workbench_api/main.py:199-213`).
- **Lifespan over deprecated `on_event`.** `@asynccontextmanager` lifespan
  hook bootstraps the token secret
  (`apps/api/docs_workbench_api/main.py:78-84`).
- **Consistent error funnel.** `VaultError` → `HTTPException(400)` via the
  `vault_error` helper (`apps/api/docs_workbench_api/main.py:223-225`) is
  applied uniformly across every route.

**What keeps it at 4, not 5.**
- **Error model is binary.** Everything user-facing collapses to 400; there
  is no 404 / 409 / 422 distinction (e.g. "file not found" and "unsupported
  file type" both map to 400). For a local tool this is fine; for an API
  graded on standards it costs a half-point.
- **Token-usage parsing is regex over CLI stdout.** Cleaning Codex
  preambles, ANSI stripping, and token totals are all regex-driven
  (`apps/api/docs_workbench_api/ai_agents.py:25-156`). Pragmatic, but
  fragile across CLI version bumps.
- **Pydantic field names mix conventions.** `annotation_schema` vs
  `bookmark_schema` (`models.py:165, 205`) — both are top-level fields on
  result objects; `schema` is reserved on `BaseModel`, hence the prefix, but
  it leaks an implementation detail into the contract.

---

## 2. Performance — 4 / 5

**Evidence of strength.**
- **`lru_cache(maxsize=4096)` on `parse_document_cached`** keyed on
  `(path, mtime_ns, size)` (`apps/api/docs_workbench_api/vault.py:376-381`).
  Re-parsing the same file is free; touching it invalidates the entry
  naturally.
- **`lru_cache(maxsize=128)` on `scan_cached`** keyed on the full vault
  fingerprint (`vault.py:433-447`). Unchanged vaults return the cached
  `ScanResult` immediately.
- **`lru_cache(maxsize=32)` on `build_search_index`** with an in-memory
  SQLite `:memory:` FTS5 trigram virtual table
  (`apps/api/docs_workbench_api/search_index.py:197-272`). Trigram is the
  right tokenizer for substring search on filenames and code-like content.
- **ETag short-circuit returns 304** before any IO beyond `stat()`
  (`apps/api/docs_workbench_api/main.py:163-184, 305-323`). For the reader
  hot path (read + annotations + bookmarks + ai_memory) this is the right
  shape.
- **SSE for AI streaming with explicit keepalives + truncation cap.**
  `StreamAccumulator` enforces `DOCS_WORKBENCH_AI_OUTPUT_LIMIT_CHARS`
  (default 200k), and the thread→queue→async bridge avoids blocking the
  event loop
  (`apps/api/docs_workbench_api/ai_agents.py:211-237, 299-388`;
  `main.py:674-723`).

**What keeps it at 4, not 5.**
- **ETag uses mtime_ns + size, not a content hash.** A file touched without
  content change re-validates as fresh; conversely two writes within the
  same nanosecond would collide
  (`apps/api/docs_workbench_api/main.py:104-115`). The choice favors O(1)
  hot-path cost over correctness in pathological cases — defensible
  trade-off.
- **`stream_agent_async` uses a thread + `queue` bridge** rather than
  `asyncio.subprocess.create_subprocess_exec`
  (`main.py:674-723`). Works correctly and supports the existing sync
  `stream_agent`, but `asyncio.subprocess` would be the idiomatic option.
- **No streaming JSON for large search results.** Search returns a single
  `SearchResultPage` object with `items` up to 200 items
  (`apps/api/docs_workbench_api/main.py:362-393`). Fine in practice;
  bounded.

---

## 3. Scaling (within the local lens) — 3.5 / 5

**Where it scales gracefully.**
- **Vault fingerprint is the natural cache key.** Every cache invalidates
  automatically when files change because the key tuple changes
  (`vault.py:384-401`). This pattern is the right one and avoids manual
  invalidation bugs.
- **The path registry is bounded.** `limit=50`
  (`path_registry.py:26-27`). Constant-size on-disk file.
- **Bounded compare and search.** `max_panes` 2–12 enforced server-side
  (`main.py:503-511`, `vault.py:740-766`); search `limit` 1–200
  (`main.py:362-393`).

**Where it does not scale (and why that is fine for the lens, but worth
noting).**
- **All caches are in-process.** `lru_cache` decorators on `parse_document_cached`,
  `scan_cached`, `build_search_index`, and `vault_for_signed_root`
  (`vault.py:376, 433`, `search_index.py:197`, `vault_tokens.py:114`). A
  multi-worker uvicorn would re-do this work per worker.
- **In-memory SQLite is per-process.** `sqlite3.connect(":memory:", check_same_thread=False)`
  (`search_index.py:200`). Cannot be shared across workers; would need to
  be persisted to a file or a shared service.
- **Path registry is not atomic.** `_write_entries` does
  `Path.write_text(json.dumps(...))` directly — no `os.replace` from a
  temp file, no lock
  (`path_registry.py:98-101`). With concurrent writers you can truncate
  the JSON. The single-process assumption keeps this safe today.
- **`AgentRun` does not gate concurrency.** Each `/api/ai/run` forks a
  process and reads stdout/stderr; nothing limits the number of
  simultaneous agent processes per server
  (`ai_agents.py:299-388`,
  `main.py:596-723`). Local-single-user reality covers this.

These are correctly-priced local-first compromises, not defects, hence 3.5
not lower.

---

## 4. Usability — 4 / 5

- **Routes are small and consistent.** The whole API surface fits in
  `main.py` at 723 lines; every route is 5–15 lines and delegates to a
  module (`main.py` end-to-end).
- **OpenAPI is a real contract.** Title/version are set
  (`main.py:84`), every route has a `response_model`, and Pydantic v2
  models declare `Field(..., min_length=1, ge=…, pattern=…)` so the
  generated schema gives the FE useful constraints
  (e.g. `main.py:362-374`).
- **Search params model real product affordances.** `scope`,
  `scope_path`, `scope_folder`, `paths` (saved set), `source`,
  `extension`, `match_kind` — all in one route with a Pydantic-validated
  `pattern=` enum
  (`main.py:362-393`).
- **The AI run API exposes both blocking and SSE** with the same request
  shape (`AIRunRequest`), so the FE can switch transports without
  re-binding state (`main.py:596-723`).

**Half-point off** because:
- Errors are 400-only (already noted).
- Some endpoints return `Response` or `FileResponse` directly (e.g.
  `/api/assets`, `/api/files`), which bypasses `response_model` and means
  the FE typed client must special-case them
  (`main.py:326-347`).

---

## 5. Tech utilization — 4 / 5

**Where FastAPI is used near its sweet spot.**
- `Annotated[str | None, Header(alias="If-None-Match")]` for typed
  conditional GETs
  (`main.py:305-311`).
- `Query(..., pattern="^(vault|folder|document|saved-set)$")` to push
  enum validation into the framework
  (`main.py:368`).
- `lifespan` context manager for startup hooks
  (`main.py:78-84`).
- `StreamingResponse(events(), media_type="text/event-stream")` for SSE
  rather than an ad-hoc generator wrapper
  (`main.py:699-723`).

**Where Pydantic v2 is used near its sweet spot.**
- `BaseModel` with `Field(default_factory=list)` for safe defaults
  (`models.py:136, 142, 168`).
- `model_copy(update={...})` to inject `vault_id` post-construction
  (`main.py:236`).
- `model_dump(mode="json")` to roundtrip into JSON sidecars
  (`annotations.py:99-103`).

**Where SQLite is used near its sweet spot.**
- FTS5 with `tokenize='trigram'` is exactly the right tool for substring
  search across small bodies of text on a single host, and the schema
  separates `UNINDEXED` metadata from the searched `text` column
  (`search_index.py:200-218`).

**Half-point off** because:
- `parse_token_usage` and the Codex transcript scrub are large regex
  pipelines (`ai_agents.py:25-156`); for a tool with version churn this is
  brittle compared to a JSON-mode contract.
- The thread-bridge for SSE is the heavy way to wrap a sync iterator
  (`main.py:674-697`).

---

## 6. Trade-offs — 4 / 5

These are the explicit, defensible compromises in the BE:

| Compromise | Where | Why it is reasonable |
|---|---|---|
| ETag = `sha256({mtime_ns, size})`, not content hash | `main.py:104-140` | O(1) hot path; correct under normal editing patterns |
| In-memory SQLite, rebuilt per process | `search_index.py:197-272` | Avoids a long-running daemon and on-disk schema migrations for a single-user tool |
| Path registry as a plain JSON file | `path_registry.py:88-101` | Trivial debuggability; the trade-off is non-atomic writes |
| `lru_cache` over a shared cache layer | `vault.py:376, 433`, `search_index.py:197`, `vault_tokens.py:114` | Zero infrastructure; loses on multi-worker |
| Subprocess pipe + regex parsing for agents | `ai_agents.py:25-388` | Works with off-the-shelf CLIs (`claude`, `codex`, `gemini`) without an SDK lock-in; loses on output-format drift |
| HMAC-signed but unencrypted vault id | `vault_tokens.py:1-9` | Doc says so explicitly: local capability token, not a secret value |
| 400-only error mapping | `main.py:216-225` and every route | Smaller surface; FE has one error branch to handle |

These trade-offs are the right shape for the lens. The full half-point off
is for **implicit** scaling assumptions that aren't called out anywhere in
the code or docs (single uvicorn worker, single path-registry writer).

---

## Tests — separate note

Backend tests are the strongest signal that this layer is taken seriously:

| File | LOC | Coverage focus |
|---|---:|---|
| `tests/test_vault.py` | 633 | Path normalization (WSL/Windows/file://), `resolve_ai_docs_root`, scan, search, compare |
| `tests/test_ai_workflow.py` | 573 | Agent run + stream + session/memory persistence |
| `tests/test_path_registry.py` | 498 | Registry de-dup, ordering, removal |
| `tests/test_bookmarks.py` | 196 | Bookmark CRUD, schema validation |
| `tests/test_annotations.py` | 176 | Annotation CRUD, doc_sha guard |
| `tests/test_assets_api.py` | 109 | Asset routes |
| `tests/test_vault_tokens.py` | 98 | HMAC sign/verify, secret file perms |

~2.3k LOC against ~1.7k LOC of production code is a healthy ratio for a
local tool. Coverage is breadth-first (every module has at least one test
file) and tests the dangerous code (path traversal, token signing, file
permissions). This is what drags the BE rating up to 3.9 — without these
tests the same code would score noticeably lower.
