# BE Plan — FastAPI feature pack (extraction lane → citation API → Studio → workbench-native)

Status: planning artifact. No code change implied. Synthesis of cgp_6 (RAG path) and cgp_7 (hybrid local-first synthesis). Subordinate to `docs/1-product/prd.md` and `docs/2-architecture/system-design.md`; every section below stays within the local-first invariant.

Current execution note (2026-05-21): start from
`BE-DB-FOUNDATION-PLAN.md` before implementing this broader feature pack. New
product features remain separate phases after the BE/DB foundation gates pass.
The foundation boundary is fixed by
[`ADR-011 — Backend / DB Foundation Boundary`](../../../docs/2-architecture/adr/011-backend-foundation-boundary.md)
(local-first SQLite default; Postgres/worker tiers optional; version-token +
citation contracts parser-independent).

## 1. Goals and non-goals

### 1.1 Goals

1. Keep FastAPI as the local filesystem authority (cgp_7 §"What is already decided").
2. Land an **extraction lane** so view-only formats (PDF, DOCX, PPTX, XLSX, HTML, scanned images) stop returning empty text. This is the single largest product unlock (cgp_7 §"What this buys you").
3. Land a **citation-first retrieval API** so every answer points at `(path, heading, line_start, line_end, page, snippet, engine, confidence)`.
4. Add a **process-isolated worker model** so heavy parses do not block the uvicorn event loop (cgp_7 §A-5 correction).
5. Unify SSE event envelope across AI chat, extraction jobs, and watch events so the FE reducer can be reused (cgp_7 §F-23).
6. Introduce an `apps/api/pyproject.toml` with `[project.optional-dependencies]` so every "behind a `[docling]` extra" claim becomes real (cgp_7 §"Recommended next step" #1).
7. Add **Studio generators** (briefing, FAQ, timeline, glossary, study-guide, compare-narrative) under one router with **citations required** in the response schema (cgp_7 §C).
8. Add **workbench-native features** the cgp_7 §H section identifies: version-aware compare, wiki-link/backlink graph, git history/blame, tag aggregation, share-bundle export, recent/pinned API.
9. Harden security: per-vault sandbox tokens, sandbox extracted markdown, path-traversal fuzz tests (cgp_7 §G).
10. Add observability: structured logs, per-vault `.airead/log/` ring buffer, health/readiness endpoints, OpenTelemetry hooks (cgp_5 §"Observability"; cgp_7 §F).

### 1.2 Non-goals

- No Node backend.
- No mandatory Postgres. Postgres is optional behind a `[postgres]` extra (DB-PLAN §3).
- No Celery+Redis at the default tier. Celery only when `[postgres]` mode is engaged (cgp_7 §"Current vs Proposed").
- No `BackgroundTasks` for Docling/OCR. The cgp_7 §A-5 correction is explicit: `BackgroundTasks` shares the uvicorn process and blocks under heavy parses.
- No LLM-assisted OCR or image-captioning by default (cgp_7 non-goals).
- No LangChain/LlamaIndex as the core retrieval framework. Custom pipeline first (cgp_6 §"RAG framework choice").
- No publisher pivot — Docusaurus polish stays scoped to markdown-it plugins on the FE (cgp_7 §"What this is *not*").

## 2. Current state (verified 2026-05-19)

`apps/api/docs_workbench_api/` modules:

```text
agent_labels.py     ai_agents.py        ai_context.py       ai_memory.py
ai_sessions.py      annotations.py      bookmarks.py        file_opener.py
file_parsers/       folder_opener.py    folder_picker.py    main.py
models.py           path_registry.py    search_index.py     vault.py
vault_tokens.py
```

Locking-in observations (cgp_7 §"Where the backend is today" verified against the working tree on 2026-05-19):

- `apps/api/docs_workbench_api/main.py` (723 lines) → app + route wiring; AI stream lives here (`ai_run_stream`, `StreamingResponse(..., media_type='text/event-stream')`).
- `apps/api/docs_workbench_api/vault.py` (766 lines) → `safe_path`, `scan_fingerprint`, `parse_document_cached`; the `(rel_path, mtime_ns, size)` fingerprint drives caching.
- `apps/api/docs_workbench_api/search_index.py` (306 lines) → FTS5 virtual table with `tokenize='trigram'`, but `SearchIndex.search()` queries with `WHERE text LIKE ? ESCAPE '\\'`. Store is `sqlite3.connect(':memory:')` cached via `@lru_cache(maxsize=32)`. **This is the Search-4 lane.**
- `file_parsers/__init__.py` → parser registry; view-only entries (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`) return empty `text`.
- `ai_agents.py` → spawns CLI agents and parses stdout as Markdown; AI streaming envelope is `pack | stdout | stderr | error | result` per `apps/web/src/lib/api.ts:74-78`.
- No worker pool. No `BackgroundTasks` usage today.
- No database; all persistence is `.airead/` sidecars and JSON files.
- No `apps/api/pyproject.toml`. Repo root `pyproject.toml` has `[tool.uv] package = false` and a 2-line dep list. **No `[project.optional-dependencies]`** today.

## 3. Phase ladder

### Phase 0 — Preconditions (no feature work yet)

These three preconditions block every feature in this plan. cgp_7 §"Recommended next step" lists them.

**P0.1 — Introduce `apps/api/pyproject.toml`.**

```toml
# apps/api/pyproject.toml (proposed)
[project]
name = "docs-workbench-api"
version = "0.0.0"
requires-python = ">=3.11"
dependencies = [
  "fastapi>=0.115.0",
  "uvicorn[standard]>=0.30.0",
  "pydantic>=2",
  "pydantic-settings>=2",
]

[project.optional-dependencies]
docling     = ["docling>=2"]
ocr         = ["rapidocr-onnxruntime>=1.3"]
markitdown  = ["markitdown>=0.0.2"]
embeddings  = ["sentence-transformers>=3"]
postgres    = ["sqlalchemy>=2", "alembic>=1.13", "psycopg[binary]>=3", "pgvector>=0.3"]
celery      = ["celery>=5", "redis>=5"]
sqlite-vec  = ["sqlite-vec>=0.1"]
dev         = ["httpx>=0.27", "pytest>=8", "pytest-asyncio>=0.23", "pytest-cov>=5"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
```

- The default install stays small (FastAPI + uvicorn + pydantic).
- Each lane is opt-in via `uv pip install -e 'apps/api[docling,ocr,markitdown,embeddings]'`.
- This package is referenced by the existing repo-root `uv` workspace; the root `pyproject.toml` either gains `[tool.uv.workspace]` pointing at `apps/api` or stays as a meta package that depends on the API package — Open Question 7 (cgp_7 §"Open Questions") decides which.

**P0.2 — Search-4: durable FTS5 `MATCH` + `bm25()` path.**

- Replace `search_index.py` `LIKE %needle%` with `MATCH` against the existing trigram FTS5 virtual table.
- Move the store from `:memory:` to `.airead/index/search.sqlite3` (path is per-vault under `<vault>/.airead/index/search.sqlite3`).
- Expose `bm25(search_rows)` ranking.
- Migrate `SearchIndex` API to return ranked `SearchMatch` rows with `(path, line_start, line_end, snippet, rank)`.
- Rebuild policy: instead of `@lru_cache(maxsize=32)` rebuild-on-fingerprint, write an incremental updater keyed by `(rel_path, mtime_ns, size)` per row — only updated rows are reindexed.
- Add a tests/test_search_index.py case for the `MATCH` path (vs the current `LIKE` path).

**P0.3 — ADR opened.**

- `docs/2-architecture/adr/ADR-00X-extraction-lane.md` covers Docling + RapidOCR + MarkItDown extras, sidecar cache contract, citation schema, process-pool worker model. Per `.agent/rules/overall-architecture/RULE.md` an ADR is required before any new file_parser module ships.
- The ADR explicitly retires `docs/1-product/prd.md` line "Won't Have: Search, compare, annotations, or AI context for view-only formats" in lockstep with section A-1.

**Exit gate.** All three of P0.1, P0.2, P0.3 land before any Phase A item begins.

### Phase A — Extraction lane (foundation)

Each item below is one feature with explicit *value / seam / risk / test* lines, in the cgp_7 §A shape. Items here unlock Phase B.

**A-1. Docling parser lane (PDF / DOCX / PPTX / HTML / XLSX).**

- *Value.* View-only formats become searchable, Ask-able, comparable.
- *Seam.* New `DoclingParser` in `apps/api/docs_workbench_api/file_parsers/docling_parser.py`. Optional via `[docling]` extra. Registered in `file_parsers/__init__.py` only when the import succeeds; otherwise the existing `ViewOnlyParser` stays the fallback. Output Markdown + structured artifact written to `.airead/cache/<source>.extracted.md` and `.airead/cache/<source>.docling.json` keyed by `(source_path, mtime, size, parser_name='docling', parser_version)`.
- *Risk.* Docling's PyTorch transitive (~2 GB) is heavy. Mitigation: gate behind `[docling]`; run conversion in the worker (A-5); never call from a request handler.
- *Tests.* Integration test parses one real PDF from `ai_docs/` corpus and asserts:
  - extracted markdown is non-empty,
  - sidecar JSON contains page-numbered blocks,
  - cache key includes parser version (cache hit on a second parse).

**A-2. RapidOCR fallback for images and scanned PDFs.**

- *Value.* Scanned/photo evidence becomes searchable; citations are labeled OCR-derived.
- *Seam.* `RapidOcrParser` in `file_parsers/rapidocr_parser.py`. Gated by `[ocr]` extra. Triggered by either an extension match (`.png`, `.jpg`, `.jpeg`, `.tiff`) or a confidence signal on Docling output (e.g. extracted text < N chars per page).
- *Risk.* OCR errors. Citation objects carry `engine: "rapidocr"` and `confidence: 0..1` per match.
- *Tests.* Parses one image; the response carries `engine` + `confidence`. PDF with weak text falls back to OCR after the Docling pass and the citation flags it.

**A-3. Optional MarkItDown wrapper.**

- *Value.* EPUB, ZIP archives, audio transcripts, YouTube transcripts, Outlook `.msg`.
- *Seam.* `MarkitdownParser` behind `[markitdown]` extra; default-off LLM features per existing markitdown comparison note.
- *Risk.* Dependency surface; adopt only after a spike on real vault files (cgp_7 §"Recommended next step" #4).
- *Tests.* Optional, skipped if extra not installed.

**A-4. Sidecar cache contract.**

- *Value.* Re-indexing is fast; users can audit "what was extracted."
- *Seam.* `.airead/cache/` keyed by `(source_path, mtime, size, parser_name, parser_version)`. New module `extraction/cache.py` owns the keying. New endpoint `GET /api/cache/{path}` returns extracted markdown + structured JSON + parser metadata. Tiebreaker for `mtime`-equal files (Open Question 6): default to xxhash of `first_64KB || last_64KB`; expose under a config flag for vaults where filesystems make this unsafe.
- *Risk.* Parser-version drift silently serves stale text. Mitigation: parser version pinned to the importing module's `__version__`, baked into the cache key, asserted by a regression test.

**A-5. Extraction job control plane (process-isolated).**

- *Value.* User sees "12 PDFs queued, 3 done, 1 failed" instead of opaque latency.
- *Seam.* New router `apps/api/docs_workbench_api/extraction/router.py`:
  - `POST /api/vaults/{vault}/extract` → enqueues jobs, returns a `job_id`.
  - `GET /api/jobs/{id}` → status snapshot.
  - `GET /api/jobs/{id}/events` → SSE stream of progress events using the **shared envelope** `{type, payload, ts}` matching `apps/web/src/features/ai/aiChatReducer.ts`.
  - `POST /api/jobs/{id}/cancel` → cooperative cancellation flag.
- Worker model is `concurrent.futures.ProcessPoolExecutor` for the default tier. cgp_7 is explicit: **not** `BackgroundTasks`, **not** threads — Docling and OCR block the GIL.
- Job ledger stored locally as `.airead/jobs/jobs.sqlite3` with columns `(id, type, payload_json, status, attempt_count, max_attempts, created_at, started_at, finished_at, error)`. Status enum: `created | queued | running | succeeded | failed | retrying | dead | cancelled`.
- In `[postgres]` mode the same router delegates to Celery; the API surface is identical.
- *Risk.* Process-pool memory pressure on large PDFs. Mitigation: a hard worker memory cap and a `max_attempts` of 2 with exponential backoff.
- *Tests.* Submit 3 jobs; subscribe to events; cancel one mid-stream; one fails on purpose; ledger reflects all four end states.

### Phase B — Retrieval lane (citations and hybrid search)

These features build on Phase A. They are useful even without an LLM.

**B-6. Citation-first retrieval API.**

- *Value.* Every AI answer can cite back into source.
- *Seam.* New router `apps/api/docs_workbench_api/retrieve/router.py`:
  - `POST /api/retrieve` → input `{query, vault_id, scope?, limit?}`, output `Citation[]`.
  - `Citation` (Pydantic) fields:

```python
class Citation(BaseModel):
    document_id: str | None  # null when filesystem-only (no Postgres mode)
    path: str
    heading: str | None
    line_start: int | None
    line_end: int | None
    page: int | None
    snippet: str
    engine: Literal['markdown', 'docling', 'rapidocr', 'markitdown']
    confidence: float | None  # 0..1; required for OCR engines
    rank: float                # bm25 or hybrid score
    document_version_id: str | None  # set only in [postgres] mode (DB §3)
```

- *Risk.* Page numbers drift if extraction page model disagrees with rendered PDF. Validate against `pdfjs-dist` page model when the FE has the rendered viewer chunk loaded.
- *Tests.* Round-trip an extracted PDF; assert `(path, page, line_start)` survives.

**B-7. Hybrid search (MATCH first; semantic rerank optional).**

- *Value.* Better recall for vague queries; exact terms still win.
- *Seam.* Built on the durable `.airead/index/search.sqlite3` from Phase 0 P0.2.
  - Step 1: replace `LIKE` with `MATCH` (P0.2, done).
  - Step 2: optional `sqlite-vec` lane (`[sqlite-vec]` extra). Embeddings generated by `sentence-transformers` MiniLM or BGE-small via `[embeddings]` extra.
  - Step 3: hybrid merge in `retrieve/router.py` — lexical top-K + vector top-K, normalize scores, fuse.
- *Risk.* Embedding model choice. Default to MiniLM; allow override via `DOCSWB_EMBEDDING_MODEL`.
- *Tests.* Lexical-only path returns ranked results; hybrid path can boost a semantic match the lexical path missed.

**B-8. Scope filters.**

- *Value.* Narrow search/retrieval by folder, current document, compare set, or selected source set (NotebookLM-style Sources).
- *Seam.* Shared Pydantic `SourceSet` model in `models.py` used by both `/api/search` and `/api/retrieve`. Prevents the two scope vocabularies from drifting.
- *Tests.* Same query with different scopes returns different ranks.

**B-9. Optional Postgres + pgvector mirror behind a `SearchBackend` protocol.**

- *Value.* When the vault scales (>100k chunks) or multi-user mode lands, swap the implementation without changing the API.
- *Seam.* Protocol in `search_index.py`:

```python
class SearchBackend(Protocol):
    def index_chunks(self, chunks: Iterable[Chunk]) -> None: ...
    def search(self, query: str, scope: SourceSet, limit: int) -> list[SearchMatch]: ...
    def retrieve(self, query: str, scope: SourceSet, limit: int) -> list[Citation]: ...
    def invalidate(self, paths: Iterable[str]) -> None: ...
```

- `SQLiteFtsBackend` is the default (Phase 0 P0.2 lands it).
- `PgVectorBackend` is the optional implementation (`[postgres]` + `[embeddings]` extras). Database model is DB-PLAN §3.
- *Precondition.* B-7 lands first. Until SQLite uses `MATCH`, persists durably, and emits line/heading-anchored `SearchMatch` rows, the Postgres backend is "a rewrite hiding inside an abstraction" (cgp_7 §B-9 verbatim).
- *Risk.* Doubles the test surface. Each backend gets its own CI matrix slot.

### Phase C — Studio lane (NotebookLM-style generators)

cgp_7 §C-10..15. One router per generator under `apps/api/docs_workbench_api/studio/`. Each accepts the same `SourceSet` shape and `ai_context.pack(...)` + `ai_agents.run(...)` plumbing. Each response **requires** a `citations: Citation[]` field; not optional.

**Realistic scoping correction (cgp_7 §"Realistic scoping correction"):** each generator needs a JSON-extraction layer, retry-on-parse-fail, and citation-back-resolution. Plan two weeks per generator, not two days.

- **C-10. Briefing.** `POST /api/studio/briefing` → structured summary + citations + optional Markdown export.
- **C-11. FAQ.** `POST /api/studio/faq` → cited Q/A list.
- **C-12. Timeline.** `POST /api/studio/timeline` → dated entries extracted from sources.
- **C-13. Glossary.** `POST /api/studio/glossary` → terms + definitions; ties into D-18 entity index.
- **C-14. Study guide / flashcards.** `POST /api/studio/study-guide` and `/flashcards`.
- **C-15. Compare-diff narrative.** `POST /api/studio/compare-narrative` → prose diff explaining *what* changed and *why*.

All Studio responses go through `StudioCitationResolver` that maps the model's free-text citation marker to a concrete `Citation` row. If the resolver cannot bind a citation, the answer is rejected and the request is retried with stricter prompting; after N retries the request fails closed.

### Phase D — Annotation, memory, and workbench resumability

- **D-16. Cross-document annotation graph.** `GET /api/annotations/by-tag`, `GET /api/annotations/by-source` so the FE can pivot "show me every TODO across the vault."
- **D-17. Memory promotion.** `POST /api/ai/memory/promote` lifts an Ask answer into `.airead/memory/<path>.chat.md`. The promoted file is then indexed by the same Search-4 path so it round-trips into Search.
- **D-18. Entity index (optional, later).** Extract people/projects/files mentioned; store in `.airead/index/entities.sqlite3`. Powers Studio glossary, cross-source recommendations, LightRAG adapter later.

### Phase E — File I/O lane

- **E-19. Convert-on-export.** `POST /api/convert?to=md|html|pdf|docx` via Docling's writers + Pandoc for outbound formats.
- **E-20. Bulk file actions inside the vault root.** `POST /api/files/move`, `/api/files/rename`, `/api/files/delete`. **Critical:** the same action rewrites all `.airead/` annotation/bookmark pointers; otherwise marks orphan. Each action returns a `version_bump_required: bool` so the FE invalidates `qk.documents.versions(...)`. Vault-token scoped per G-26.
- **E-21. Vault snapshot / restore.** `POST /api/vaults/{vault}/snapshot` zips the vault + `.airead/` into a portable archive. The companion `POST /api/vaults/{vault}/restore` is **not** in this phase — restore-from-snapshot lands behind its own ADR because it overwrites local state.
- **E-22. File watcher (opt-in).** `GET /api/vaults/{vault}/watch` SSE; emits change events when watched files change. Reuses the F-23 envelope.

### Phase F — Streaming and observability

- **F-23. Unified SSE envelope.** Every long-running op (extraction jobs, AI runs, watch events) emits `{type, payload, ts}` blocks. The existing `aiChatReducer.ts` shape governs.
- **F-24. Structured logs + `.airead/log/` ring buffer.** Every Ask, extraction, rename emits a line. Configurable retention.
- **F-25. Health / readiness.** `GET /api/health` and `/api/ready`. Trivial; currently absent; required by the `local-browser-verification` skill.
- **F-26. OpenTelemetry hooks (optional).** Auto-instrumentation via `[otel]` extra; emits traces for route handlers, DB queries, extraction jobs.

### Phase G — Security and boundary hardening

- **G-27. Per-vault sandbox tokens.** Broaden `vault_tokens.py` so every path-touching endpoint requires a vault-scoped token in the request. Closes the door on a malicious local URL targeting a different folder.
- **G-28. Sandboxed extracted markdown.** Sanitize extracted markdown **before** writing to `.airead/cache/`, not only at render time. Prevents stored XSS persisting across reloads.
- **G-29. Path-traversal regression tests.** `vault.safe_path` is the boundary. Add fuzz tests with `hypothesis` (`hypothesis` lives behind `[dev]` extra). Cover symlinks, `..`, NULL bytes, Windows reserved names, NFD/NFC unicode collisions.

### Phase H — Workbench-native features (cgp_7 §H)

- **H-30. Version-aware Compare.** ✅ **Shipped 2026-06-26.** Date/`vN`-marked siblings in the same folder read as one logical document's history. `GET /api/documents/{id}/versions`; Compare API gains a `version_pair` mode. Opt-in per vault via `<vault>/.airead/config.yaml` (`versions.enabled`); heuristic = leading/trailing `YYYY-MM-DD` + trailing `vN`/`(N)` (`versions.py`, 15 tests). BE only — an FE "Versions" affordance is the remaining slice.
- **H-31. Wiki-link / backlink graph.** `MarkdownParser.has_obsidian_syntax` already detects `[[link]]`. New endpoints `GET /api/documents/{id}/backlinks`, `POST /api/links/resolve`. Index built during the same scan that feeds the search index.
- **H-32. Git integration (read-only).** `GET /api/documents/{id}/history` and `/blame`. Shells out to `git`; degrades gracefully when not a git repo. Caches by `(path, HEAD sha)`.
- **H-33. Tag / frontmatter aggregate index.** `GET /api/tags`, `GET /api/tags/{tag}/documents`, `GET /api/frontmatter/{field}/values`. `pagination_metadata(parsed.frontmatter)` in `vault.py` already extracts frontmatter. Collapse case-insensitively; warn on near-duplicates.
- **H-34. Share-bundle export.** `POST /api/bundle` accepts a `SourceSet` and emits a single-file portable HTML or zip with sources, extracted markdown, citations, active annotations. Sanitized like `.airead/cache/`.
- **H-35. Recent / pinned files API.** `GET /api/recents`, `POST /api/pins`. Promotes existing client-side state to a typed server endpoint so AI prompts can reference recents by name.

## 4. Endpoint surface (proposed)

Grouped for cross-reference with the FE plan's queryKeys factories and route map.

```text
Documents / indexing
  POST   /api/vaults/{vault}/scan
  GET    /api/documents                              (list)
  GET    /api/documents/{documentId}                 (detail)
  GET    /api/documents/{documentId}/versions        (H-30)
  GET    /api/documents/{documentId}/backlinks       (H-31)
  GET    /api/documents/{documentId}/history         (H-32)
  GET    /api/documents/{documentId}/blame           (H-32)
  POST   /api/documents/{documentId}/reindex
  POST   /api/vaults/{vault}/extract                 (A-5)
  GET    /api/jobs/{id}                              (A-5)
  GET    /api/jobs/{id}/events                       (A-5, SSE, F-23)
  POST   /api/jobs/{id}/cancel                       (A-5)
  GET    /api/cache/{path}                           (A-4)

Retrieval / search
  GET    /api/search?q=...                           (P0.2 + B-7 hybrid)
  POST   /api/retrieve                               (B-6)
  POST   /api/rag/ask                                (existing; gains Citation)
  POST   /api/rag/ask/stream                         (existing SSE; F-23 envelope)

Studio
  POST   /api/studio/briefing                        (C-10)
  POST   /api/studio/faq                             (C-11)
  POST   /api/studio/timeline                        (C-12)
  POST   /api/studio/glossary                        (C-13)
  POST   /api/studio/study-guide                     (C-14)
  POST   /api/studio/flashcards                      (C-14)
  POST   /api/studio/compare-narrative               (C-15)

Annotations / bookmarks / memory
  GET    /api/annotations/by-tag                     (D-16)
  GET    /api/annotations/by-source                  (D-16)
  POST   /api/ai/memory/promote                      (D-17)

AI sessions
  GET    /api/ai/sessions
  POST   /api/ai/sessions
  GET    /api/ai/sessions/{id}
  POST   /api/ai/sessions/{id}/messages
  GET    /api/ai/sessions/{id}/events                (SSE, F-23)

Reader data
  GET    /api/documents/{id}/content
  GET    /api/documents/{id}/chunks
  GET    /api/documents/{id}/annotations
  POST   /api/documents/{id}/annotations             (gains version guard)
  GET    /api/documents/{id}/bookmarks
  POST   /api/documents/{id}/bookmarks               (gains version guard)

File I/O
  POST   /api/convert?to=...                         (E-19)
  POST   /api/files/move                             (E-20)
  POST   /api/files/rename                           (E-20)
  POST   /api/files/delete                           (E-20)
  POST   /api/vaults/{vault}/snapshot                (E-21)
  GET    /api/vaults/{vault}/watch                   (E-22, SSE, F-23)
  POST   /api/bundle                                 (H-34)

Tags / recents
  GET    /api/tags                                   (H-33)
  GET    /api/tags/{tag}/documents                   (H-33)
  GET    /api/frontmatter/{field}/values             (H-33)
  GET    /api/recents                                (H-35)
  POST   /api/pins                                   (H-35)

Health / ops
  GET    /api/health                                 (F-25)
  GET    /api/ready                                  (F-25)
```

## 5. Cross-cutting contracts

### 5.1 SSE envelope (F-23)

```json
{ "type": "stdout" | "stderr" | "pack" | "result" | "error" | "progress" | "status" | "end",
  "payload": { ... },
  "ts": 1716075600.123 }
```

- AI streaming already uses `pack | stdout | stderr | error | result`. Extraction adds `progress | status | end`. Watch adds `change`.
- Clients consume a single reducer (`aiChatReducer.ts`-shaped) regardless of source.

### 5.2 Citation contract (Phase B-6)

Frozen schema lives in `apps/api/docs_workbench_api/models.py`. Every Studio generator response embeds `citations: list[Citation]` as a required field. Open Question 5 (cgp_7) freezes the field set before Phase C starts.

### 5.3 Version guard contract (mutation safety)

Every mutation that depends on document content takes a `document_version_id` (in `[postgres]` mode) or an `etag` (in default mode):

```python
class AnnotationCreate(BaseModel):
    document_id: str
    document_version_id: str | None = None  # required in [postgres] mode
    etag: str | None = None                  # required in default mode
    anchor: AnchorPayload
    quote: str
    note: str | None = None
    color: str | None = None
```

Server rejects the write if the value does not match the current version/etag. cgp_5 §"Mutation safety" is the source.

## 6. Worker model details (Phase A-5 expansion)

cgp_7 is explicit that this is the correctness floor for the extraction lane.

```text
Default tier (local-first, no Postgres):
  - ProcessPoolExecutor(max_workers=cpu_count() - 1, max_tasks_per_child=N)
  - Per-job timeout (configurable; default 300s)
  - Job ledger at .airead/jobs/jobs.sqlite3
  - Cooperative cancellation flag checked between worker pages

Optional tier ([postgres] + [celery]):
  - Celery + Redis/Valkey
  - Same API surface
  - Workers run in separate containers
  - Job ledger lives in Postgres (DB-PLAN §3)
```

Forbidden by cgp_7 §A-5 (do not regress):

- FastAPI `BackgroundTasks` for any work > a few hundred ms.
- Threads inside the uvicorn process for any GIL-bound work.

## 7. Risks (rolled up from cgp_6, cgp_7)

| Risk | Source | Mitigation |
|---|---|---|
| Heavy parses block uvicorn event loop | cgp_7 §A-5 | ProcessPoolExecutor; explicit ban on `BackgroundTasks` for heavy work. |
| Stale cache after parser upgrade | cgp_7 §A-4 | Parser version baked into cache key + regression test. |
| Hallucinated citations | cgp_7 §C risk | Citation field required, not optional; resolver rejects unbindable answers. |
| OCR error treated as authoritative | cgp_7 §A-2 | Citation carries `engine` + `confidence`. |
| Optimistic UI without version guard | cgp_1, cgp_5, cgp_7 §A-4 | Version guard contract in every content-mutating endpoint. |
| Two scope vocabularies (search vs retrieval) | cgp_7 §B-8 | Shared `SourceSet` Pydantic model. |
| Optional extras drift untested | cgp_7 §"What this costs you" | CI matrix slot per extra; skip-without-installed convention in tests. |
| Postgres backend ships before SQLite is bottleneck | cgp_7 §B-9 | B-7 is precondition for B-9; ADR captures this. |
| Path-traversal regression on a future contributor | cgp_7 §G-29 | Fuzz tests on `vault.safe_path`. |
| Extracted markdown XSS persists in cache | cgp_7 §G-28 | Sanitize on write, not only on render. |

## 8. Acceptance gates per phase

| Phase | Exit gate |
|---|---|
| 0 (P0.1) | `apps/api/pyproject.toml` ships; `uv pip install -e 'apps/api[dev]'` works on a clean checkout. |
| 0 (P0.2) | `/api/search` uses `MATCH` + `bm25()` from `.airead/index/search.sqlite3`; incremental update on file change. |
| 0 (P0.3) | ADR-00X accepted; PRD line on view-only Won't-Have retired in the same PR. |
| A | All A-1..A-5 features behind extras; Docling spike on five real PDFs recorded in `ai_docs/closeouts/`. |
| B | `POST /api/retrieve` returns frozen `Citation`; hybrid path passes a query that lexical-only misses; `SearchBackend` protocol covers both implementations. |
| C | Every Studio response carries non-empty citations; resolver fail-closes on unbindable. |
| D | Annotation-by-tag returns aggregated results; memory promotion round-trips into Search. |
| E | Bulk move rewrites annotation pointers (no orphans); snapshot zip round-trips. |
| F | All long-running endpoints emit the F-23 envelope; `/api/health` returns 200; ring buffer caps at configured size. |
| G | Path-traversal fuzz suite green; sandbox-token enforcement on every path-touching endpoint; sanitized cache writes. |
| H | Version-aware compare opens a `2026-05-17`/`2026-05-18` pair; backlink panel resolves `[[link]]`; git history endpoint returns blame; tag aggregation works. |

## 9. Dependencies

- DB Phase 1 (durable SQLite FTS5 `MATCH` + bm25) ← BE Phase 0 P0.2 (same work item, two views).
- DB Phase 2 (versioned schema) → BE Phase B-6 `document_version_id` field, Phase C, Phase E-20.
- DB Phase 3 (Postgres mirror) → BE Phase B-9, Phase A-5 Celery tier.
- FE Phase 7 (`/indexing`, `/documents/$id`) ← BE Phase A-5, Phase B-6, Phase H-30.
- FE Phase 8 (optimistic UI) ← BE version-guard contract on annotations / bookmarks.

## 10. Out of scope for this plan

- Multi-user auth; `Auth: None / localhost` per PRD.
- Cloud sync; explicitly out.
- Static-publisher pivot; explicitly out.
- LightRAG / RAG-Anything as baseline retrieval; optional adapters only.
- LLM-assisted OCR / image-captioning by default; opt-in only.
