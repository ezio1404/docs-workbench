# cgp_7 — FastAPI Feature Pack, Docling/RapidOCR Lane, And Hybrid Local-First Path

Date: 2026-05-18 (Asia/Manila)
Status: Discussion — for review before any dependency, schema, or directory change. No code, no ADR, no PRD edit is implied by this file.

## Purpose

This note synthesises a user prompt that asked for:

1. The best features to grow on the FastAPI backend.
2. Integrating Docling + RapidOCR for PDF and Office file conversion.
3. A "best of TS + TanStack + Astro + Remix" frontend stance.
4. Becoming the most utility/feature-packed local docs application, picking up the good parts of Docusaurus.

It is intentionally additive. The architecture, the framework choice, the docs-tool boundary, and the Docling/OCR direction were already discussed in five companion files. This note does not re-derive them; it ties them together and answers the one part still missing — a concrete FastAPI feature menu grounded in the current backend modules.

## What Is Already Decided (Do Not Re-Derive)

| Concern | Source of truth |
|---|---|
| Product shape (local-first, `Auth: None`, no cloud sync) | [`docs/1-product/prd.md`](../../../docs/1-product/prd.md) |
| Backend boundary (FastAPI is the local filesystem authority) | [`docs/2-architecture/system-design.md`](../../../docs/2-architecture/system-design.md) |
| Renderer + identity (workbench, not publisher) | [`ai_docs/discussions/docs-tools-and-mdx-comparison.md`](../docs-tools-and-mdx-comparison.md) |
| Parser/OCR direction (sidecar lanes, citation contract first) | [`ai_docs/discussions/local-rag-docling-rapidocr-strategy.md`](../local-rag-docling-rapidocr-strategy.md) |
| Frontend framework recomposition (TanStack inside Vite, no SSR) | [`ai_docs/discussions/UPGRADE/composing-astro-remix-into-tanstack.md`](./composing-astro-remix-into-tanstack.md) |
| Earlier framework-pivot deferral | [`ai_docs/discussions/UPGRADE/react-framework-pivot-hydration-rendering.md`](./react-framework-pivot-hydration-rendering.md) |
| Full hosted-stack proposal (Postgres + pgvector + Celery + Redis) | [`ai_docs/discussions/UPGRADE/cgp_6.md`](./cgp_6.md) |
| MarkItDown optional extraction layer | [`ai_docs/discussions/markitdown-comparison-and-integration.md`](../markitdown-comparison-and-integration.md) |
| NotebookLM-style product evolution (Sources / Reader / Compare / Chat / Studio / Notes) | [`ai_docs/discussions/notebooklm-inspired-product-path.md`](../notebooklm-inspired-product-path.md) |

If a claim in this note contradicts one of those files, the file wins until an ADR overturns it.

## Resolving The User Tensions

Three phrases in the original prompt are in tension with the files above. They are resolved here so the rest of the document is unambiguous.

1. *"full JS/TS but a robust FastAPI backend."* Reading: TypeScript on the frontend, Python + FastAPI on the backend. Full-JS-everywhere is not on the table; `cgp_6` already chose that and Docling is Python-native.
2. *"best of TS, TanStack, Astro, and Remix."* Treated as decided guidance from `composing-astro-remix-into-tanstack.md`: adopt TanStack Router + Query inside Vite when measurement justifies it, steal lazy routes / hover prefetch / View Transitions / loader shape, do not adopt Astro/Remix as runtimes.
3. *"most utility and feature pack … Docusaurus."* Treated as decided guidance from `docs-tools-and-mdx-comparison.md`: borrow in-content richness via small markdown-it plugins; do not become a static publisher. A parallel static export surface remains a separate, optional future track.

The user also picked a *hybrid* product shape: keep the local-first default that the PRD describes, and design seams so an optional Postgres/pgvector mode is reachable later without a rewrite. The rest of this note is written for that shape.

## Where The Backend Is Today

Grounded against the working tree at `apps/api/docs_workbench_api/` (verified 2026-05-18):

```text
apps/api/docs_workbench_api/
├── main.py            # FastAPI app + route wiring
├── vault.py           # Folder scan, safe_path, fingerprint
├── search_index.py    # SQLite FTS5 index keyed by (root, scan_fingerprint)
├── file_parsers/      # MarkdownParser, TextParser, ViewOnlyParser registry
├── ai_sessions.py     # AI session persistence
├── ai_memory.py       # .airead memory sidecars
├── ai_context.py      # Reader/Compare context packing
├── ai_agents.py       # Local CLI agent adapter
├── agent_labels.py    # Friendly labels for AI agent surfaces
├── annotations.py     # Annotation CRUD
├── bookmarks.py       # Bookmark CRUD
├── folder_opener.py   # Reveal-in-host actions
├── folder_picker.py   # Vault selection
├── file_opener.py     # Open-in-host-editor actions
├── path_registry.py   # Safe-path registry
├── vault_tokens.py    # Vault-scoped tokens
└── models.py          # Pydantic schemas
```

Locking-in observations (corrected against primary source 2026-05-18):

- The product runs a *partial* retrieval foundation. `apps/api/docs_workbench_api/search_index.py` creates an FTS5 *virtual table* with `tokenize='trigram'`, but the actual `SearchIndex.search()` queries with `WHERE text LIKE ? ESCAPE '\\'` (line 75) — it never uses `MATCH`. The store is `sqlite3.connect(":memory:")` (line 91) cached via `@lru_cache(maxsize=32)` on `(root, ScanFingerprint)` and rebuilt whenever any file's `mtime_ns` or `size` changes. The closeout language "SQLite FTS5 index" overstates what is shipped; treat Search-4 as the lane that lands a durable on-disk `MATCH`-based index.
- `.airead/` is the existing sidecar location for memory and (planned) extraction.
- View-only files (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`) currently round-trip with empty text. That is the single biggest unlock: every "make AI better" / "make search broader" feature below depends on getting text out of them. **This explicitly proposes lifting `docs/1-product/prd.md`'s "Won't Have: Search, compare, annotations, or AI context for view-only formats" line.** That line was written when no extraction lane existed; this note proposes that the extraction lane is the right way to retire it. The PRD must be updated in lockstep with the ADR for section A, not silently after the fact.
- AI streaming is async + SSE through `main.py:ai_run_stream` (`StreamingResponse`, `asyncio.Queue`) wrapping `ai_agents.py:run_agent_stream`. Event envelope is `pack | stdout | stderr | error | result` per `apps/web/src/lib/api.ts:74-78`. Any new endpoint that streams should match that contract.
- There is **no worker pool**. Requests are handled in the uvicorn process; long parses (Markdown, Docling, OCR) run inline on the event loop or a thread. There is no `BackgroundTasks` usage today and no `ProcessPoolExecutor`. This is the gap section A-5 addresses; the menu must respect it.
- There is no database. `path_registry.py`, `vault_tokens.py`, `ai_sessions.py`, `ai_memory.py`, `annotations.py`, `bookmarks.py` persist through local sidecars / JSON. That is *the* local-first invariant. Optional Postgres mode must be additive, not a rewrite of these modules.
- There is no `apps/api/pyproject.toml`. The only `pyproject.toml` is at the repo root with `[tool.uv] package = false` and a 2-line dep list. **No `[project.optional-dependencies]` table exists.** Every "behind a `[docling]` extra" claim in this note is *aspirational* until an API-level package is introduced.

## FastAPI Feature Menu

Each feature below is one line of *value*, one line of *seam* (where in the current code it attaches), and one line of *risk*. Features are ordered by ROI for the stated product (local docs workbench), not by technical novelty. Read them as a menu, not a roadmap.

### A. Extraction Lane — The Foundation

These features turn view-only files into indexable, askable, comparable text. They unlock most of the rest of the menu.

1. **Docling parser lane for PDF / DOCX / PPTX / HTML / XLSX**
   - *Value:* PDFs, DOCX, PPTX, and spreadsheets become searchable and Ask-able; tables, headings, and page anchors survive into citations.
   - *Seam:* Add `DoclingParser` to `file_parsers/`, optional via a `docs-workbench-api[docling]` `uv` extra. Output goes to `.airead/cache/<source>.extracted.md` per `local-rag-docling-rapidocr-strategy.md`.
   - *Risk:* Docling is a heavy Python dep tree; run conversion in a worker, never inline in a request handler.

2. **RapidOCR fallback lane for images and scanned PDFs**
   - *Value:* Screenshots, scanned PDFs, and image-only evidence become searchable; OCR-derived text is visibly labeled in citations.
   - *Seam:* `RapidOcrParser` in `file_parsers/`, gated by `[ocr]` extra, called when Docling text confidence is weak.
   - *Risk:* OCR errors. Citation objects must carry `engine` + `confidence` so the UI can mark answers as OCR-derived.

3. **Optional MarkItDown wrapper for the long tail**
   - *Value:* EPUB, ZIP archives, audio transcription, YouTube transcripts, Outlook `.msg` — formats Docling does not cover natively.
   - *Seam:* `MarkitdownParser` behind a `[markitdown]` extra, default-off LLM features (per the existing markitdown comparison note).
   - *Risk:* Dependency surface; only adopt after a spike on real vault files proves quality.

4. **Sidecar cache contract**
   - *Value:* Re-running indexing/Ask is fast; the user can inspect "what was extracted" before trusting an answer.
   - *Seam:* Key `.airead/cache/` by `(source_path, mtime, size, parser_name, parser_version)`. Surface a `GET /api/cache/{path}` endpoint that returns the extracted artifact + metadata.
   - *Risk:* Cache invalidation on parser upgrades. The cache key must include the parser version or every upgrade silently serves stale text.

5. **Extraction job control plane**
   - *Value:* The user sees "12 PDFs queued, 3 done, 1 failed" instead of opaque latency.
   - *Seam:* `POST /api/vaults/{vault}/extract`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/events` (SSE). Use a `ProcessPoolExecutor` (or `concurrent.futures` over a worker subprocess) for the local default; the same endpoints can be wired to Celery later in optional-Postgres mode.
   - *Risk:* **Not `BackgroundTasks`.** FastAPI `BackgroundTasks` runs in the uvicorn event loop process; a single 50-page scanned PDF will block the GIL for 30-120 seconds and starve `/api/read` plus the existing SSE streams. The default must put Docling/OCR work in a separate process from the request handler. The "swap to Celery for multi-user" line still holds, but the floor is *process isolation*, not threads.

### B. Retrieval Lane — Getting Better Answers

These features build on extraction. They are useful even without an LLM.

6. **Citation-first retrieval API**
   - *Value:* Every AI answer can cite `(path, heading, line_start, line_end, page, snippet)`. Existing UI already needs this for the Search-3 lineage feature.
   - *Seam:* New `POST /api/retrieve` returning `Citation[]` directly. Builds on the existing `search_index.py` FTS5 store.
   - *Risk:* Drift if extraction page numbers do not match the rendered PDF. Validate against `pdfjs-dist`'s page model.

7. **Hybrid search (real FTS5 MATCH path first; then semantic rerank)**
   - *Value:* Better recall for vague questions; exact terms still win when present.
   - *Seam:* The current `search_index.py` filter is `LIKE %needle%`, not `MATCH`. Step one is replacing the `LIKE` query with a real `MATCH` query against the existing trigram FTS5 virtual table, exposing BM25 via `bm25(search_rows)` (no schema change, immediate ranking win). Step two adds optional embeddings via `sqlite-vec` (local-first, no Postgres required) and merges results. The index also has to move off `:memory:` to a durable `.airead/index/search.sqlite3` so rebuilds become rare. **This is Search-4 work, not part of this menu.** Section B builds on top of it.
   - *Risk:* Embedding model choice. Default to a small local model (sentence-transformers MiniLM or BGE-small) shipped via `[embeddings]` extra; allow override.

8. **Scope filters**
   - *Value:* Search/Retrieval can be narrowed by folder, current document, compare set, or selected source set (per the Sources tab in `notebooklm-inspired-product-path.md`).
   - *Seam:* Already partially shipped in Search-3; extend `POST /api/retrieve` with the same scope shape so Ask and Search agree.
   - *Risk:* Two scope vocabularies (Search vs Retrieval) drifting. Share one Pydantic model in `models.py`.

9. **Optional Postgres + pgvector mirror (the hybrid seam)**
   - *Value:* When the vault gets large (>100k chunks) or moves to multi-user, swap the retrieval implementation without changing the API.
   - *Seam:* Hide the store behind a `SearchBackend` protocol in `search_index.py` with two implementations: `SQLiteFtsBackend` (default) and `PgVectorBackend` (optional, behind `[postgres]` extra). Both implement the same Pydantic response. **Precondition:** B-7 must land first. The protocol is meaningful only after the SQLite path actually uses FTS5 `MATCH`, persists to disk, and produces line/heading-anchored `SearchMatch` rows that the Postgres backend can mirror with chunk-derived offsets. Until then, B-9 is a rewrite hiding inside an abstraction.
   - *Risk:* Two backends doubles test surface area. Treat Postgres as untested until a CI integration test exists. Do not start the Postgres backend until SQLite is provably the bottleneck *and* B-7 is shipped.

### C. Studio Lane — NotebookLM-Style Generators

These features convert "AI can answer questions" into "AI produces useful artifacts." They are the difference between a reader and a workbench.

10. **Briefing endpoint** — `POST /api/studio/briefing` over a selected source set, returns a structured summary with citations and an optional Markdown export.
11. **FAQ generator** — `POST /api/studio/faq` extracting Q/A from the selected sources, each answer cited.
12. **Timeline extractor** — `POST /api/studio/timeline` pulling dated entries out of the source set; useful for `ai_docs/` workflow history.
13. **Glossary builder** — `POST /api/studio/glossary` lifting terms + definitions; ties to the entity layer in step 18.
14. **Study guide / flashcards** — `POST /api/studio/study-guide` and `/flashcards`; cheap to add once briefing works.
15. **Compare-diff narrative** — `POST /api/studio/compare-narrative` over two files: produce a prose diff that explains *what changed and why it matters*, not just textual lines.

Seam for all of section C: one studio router under `apps/api/docs_workbench_api/studio/`, each generator a small module that calls `ai_context.pack(...)` and `ai_agents.run(...)`. Each accepts the same `SourceSet` shape used by Ask.

Risk for section C: every generator must include citations or it becomes a hallucination machine. Make the citation field required in the response schema, not optional.

### D. Annotation And Memory Lane — Make The Workbench Resumable

16. **Cross-document annotation graph** — already partial. Expose `GET /api/annotations/by-tag`, `GET /api/annotations/by-source` so the frontend can pivot "show me every TODO across the vault."
17. **Memory promotion** — `POST /api/ai/memory/promote` to lift an Ask answer into a permanent `.airead/memory/<path>.chat.md` sidecar. Round-trips into Search.
18. **Entity index (optional, later)** — extract people/projects/files mentioned and store them in `.airead/index/entities.sqlite3`. Powers Studio glossary, cross-source recommendations, and (later) a LightRAG adapter. Local-first; no graph DB needed.

### E. File I/O Lane — Quality-Of-Life

19. **Convert-on-export endpoint** — `POST /api/convert?to=md|html|pdf|docx` so users can hand the rendered output to other tools. Powered by Docling's Markdown writer + Pandoc for outbound formats.
20. **Bulk file actions** — `POST /api/files/move`, `POST /api/files/rename`, `POST /api/files/delete` *within the vault root*. Currently the app only reads. Reveal-in-host stays; this adds in-app rename/move with annotation/bookmark pointer rewriting.
21. **Vault snapshot / restore** — `POST /api/vaults/{vault}/snapshot` zips the vault + `.airead/` into a portable archive. Useful for handoff between machines without cloud sync.
22. **File watcher (opt-in)** — `GET /api/vaults/{vault}/watch` (SSE), so the frontend gets push notifications when a watched file changes; integrates with the existing opt-in refresh indicator in the PRD.

### F. Streaming And Observability Lane

23. **Standardise SSE for long-running ops** — Extraction jobs, AI runs, watch events all use the same event envelope (`{type, payload, ts}`). The reducer pattern in `aiChatReducer.ts` already accepts this shape; reuse it.
24. **Structured logs + per-vault `.airead/log/` ring buffer** — every Ask, extraction, and rename emits a line. Users can audit AI behavior locally.
25. **Health / readiness endpoints** — `GET /api/health` and `/api/ready`; trivial but currently absent. Useful for the local-browser-verification skill.

### G. Security And Boundary Hardening

26. **Per-vault sandbox tokens** — `vault_tokens.py` already exists; broaden it so every endpoint that touches a path requires a vault-scoped token. Closes the door on a malicious local URL targeting a different folder.
27. **Sandboxed HTML / SVG rendering** — Already partially done client-side; the server should additionally sanitize extracted Markdown before storing the sidecar, not only at render time, to prevent stored XSS in `.airead/cache/`.
28. **Path-traversal regression tests** — `vault.safe_path` is the boundary; add explicit fuzz tests so future contributors do not regress it.

### H. Workbench-Native Features The Original Menu Missed

These are features the user-facing prompt ("most utility and feature pack") points at directly but A–G did not cover. They are not Docusaurus-flavored publishing; they are documentation-workbench features that local users actually use.

29. **Document version-aware Compare** — *Value:* The vault already contains files like `2026-05-17-foo.md` vs `2026-05-18-foo.md`. Treat date-prefixed siblings (and explicit version sidecars) as versions of one logical document, not unrelated files. Compare gets a "compare versions" affordance distinct from "compare siblings." *Seam:* `GET /api/documents/{id}/versions` over a heuristic + frontmatter `version:` field; Compare API extends to accept a version pair. *Risk:* Heuristic guesswork is wrong sometimes; the heuristic must be configurable per vault.
30. **Wiki-link / backlink graph** — *Value:* `MarkdownParser.has_obsidian_syntax` already detects `[[link]]` markers; surface them as resolvable links + a backlinks panel. This is the single most-asked local-docs feature and is not in A–G. *Seam:* `GET /api/documents/{id}/backlinks`, `POST /api/links/resolve`. Index built during the same scan that feeds the search index. *Risk:* Ambiguous link targets; resolver must show candidates rather than guess.
31. **Git integration (read-only)** — *Value:* `git log` per file is "who/when/why" a documentation reader cares about. `git blame` per heading shows authorship per section. Both are local features (no network). *Seam:* `GET /api/documents/{id}/history`, `GET /api/documents/{id}/blame`. Shells out to `git`; gracefully degrades when the vault is not a git repo. *Risk:* Performance on large histories; cache by `(path, HEAD sha)`.
32. **Tag / frontmatter aggregate index** — *Value:* Every Markdown file with frontmatter `tags: [foo, bar]` becomes filterable; `pagination_metadata(parsed.frontmatter)` already exists in `vault.py`. *Seam:* `GET /api/tags`, `GET /api/tags/{tag}/documents`, `GET /api/frontmatter/{field}/values`. *Risk:* Frontmatter schemas drift; collapse case-insensitively and warn on near-duplicates.
33. **Share-bundle export** — *Value:* The actual NotebookLM share workflow. Selected sources + their extracted Markdown + citations + active annotations packaged into a single portable HTML or zip the user can hand to someone without giving filesystem access. *Seam:* `POST /api/bundle` taking a `SourceSet` and emitting a single-file artifact. *Risk:* Sandboxed HTML rendering inside the bundle; same sanitization as `.airead/cache/`.
34. **Recent / pinned files API** — *Value:* The frontend already persists this client-side; promote it to a typed server endpoint so AI prompts and Studio jobs can reference "recently read" sources by name. *Seam:* `GET /api/recents`, `POST /api/pins`. *Risk:* Multi-device sync is out of scope; recents are per-machine.

## Current Vs Proposed — Tension Table

| Dimension | Today | Proposed (hybrid local-first) | Notes |
|---|---|---|---|
| Source of truth | Filesystem + `.airead/` sidecars | Same | No change. Non-negotiable per PRD. |
| Search store | `:memory:` SQLite FTS5 *virtual table* queried with `LIKE %needle%`, rebuilt on every fingerprint change | Durable `.airead/index/search.sqlite3` queried with real `MATCH` + `bm25()`; optional `sqlite-vec` embeddings; Postgres backend optional behind extra | Search-4 is the precondition for everything downstream. |
| Worker model | Async request handlers; no worker pool. Long parses run on the event loop or via threads inside the uvicorn process | `ProcessPoolExecutor` for Docling/OCR/extraction; Celery only in optional-Postgres mode | `BackgroundTasks` is *not* the right floor — it shares the uvicorn process and blocks under heavy parses. |
| Python packaging | Single root `pyproject.toml`, no `[project.optional-dependencies]` | Add `apps/api/pyproject.toml` with `[project.optional-dependencies]` for `[docling]`, `[ocr]`, `[markitdown]`, `[embeddings]`, `[postgres]` | Precondition for any "optional extra" claim in this note. |
| Parsers | Markdown, Text, ViewOnly | + Docling (extra), + RapidOCR (extra), + MarkItDown (extra) | All optional, all behind `[uv extras]`. |
| AI streaming | `runAiAgentStream` reducer | Unchanged for chat; new SSE envelope shared with extraction jobs | Reuse the reducer pattern. |
| Annotations / Bookmarks | Sidecar JSON | Same; add cross-vault aggregation queries | Schema unchanged. |
| Studio generators | Absent | Briefing, FAQ, Timeline, Glossary, Study guide, Compare-narrative | New, citation-required. |
| Database | None | None by default; Postgres only via optional extra | Most-asked tradeoff explicit. |
| Frontend stack | Vite + React + providers | TanStack Router + TanStack Query *when measurement justifies it* | Decision deferred per existing notes. |
| Renderer features | `markdown-it@14` | + footnotes / admonitions / mermaid / KaTeX / code highlight (per docs-tools comparison) | Workbench identity preserved. |
| Auth | None | None | Hosted auth is explicitly out of scope. |

## What This Buys You Vs Current

- **Coverage.** Every file type that today returns empty text becomes searchable, Ask-able, and citation-eligible. That single change unlocks AI quality for ~60% of the typical `ai_docs/` corpus that lives in PDFs and DOCX.
- **Citations.** Answers stop being a wall of prose; they point back to `(path, heading, line/page)`. This is the difference between "interesting reader" and "trustworthy reader."
- **Studio output.** Briefings, FAQs, timelines, glossaries are the artifacts users actually save and share. Reader-only apps stop short of producing them.
- **Optionality without lock-in.** Docling, RapidOCR, embeddings, Postgres each ride behind a `uv` extra. The default install stays small. The same FastAPI surface scales from solo-laptop to a shared internal service when (and if) the product needs it.
- **Honest boundaries.** Every feature above attaches to a module that already exists in `apps/api/docs_workbench_api/`. No greenfield directory tree, no architectural break, no rename festival.

## What This Costs You

- **Optional dependencies are still tested code.** Each extra (`[docling]`, `[ocr]`, `[markitdown]`, `[embeddings]`, `[postgres]`) needs a CI matrix slot or it drifts.
- **Studio quality is LLM-bounded.** A briefing is only as good as the model running it. Treat Studio output as a starting draft, not a deliverable.
- **Extraction quality is parser-bounded.** Docling is excellent for born-digital PDFs, mediocre for low-quality scans. Citations must show the parser + confidence so users know when to distrust an answer.
- **Cache invalidation is the perennial problem.** Pin parser version into every cache key, or accept the bug.
- **Bundle weight on the frontend grows.** Mermaid, KaTeX, syntax highlighting, and any new Studio panels all add chunks. Lazy-load each, audit before each release.

## What This Is *Not* — Explicit Non-Goals

- Not becoming Docusaurus. No build step, no public deploy, no MDX-as-pages. The "borrow Docusaurus polish" path is the small markdown-it plugin set in [`docs-tools-and-mdx-comparison.md`](../docs-tools-and-mdx-comparison.md), not a publisher pivot.
- Not adopting the full hosted stack from [`cgp_6.md`](./cgp_6.md). Postgres + pgvector + Celery + Redis is a *product pivot*, not a feature add; it deletes the "Won't Have hosted auth/cloud sync" line from the PRD. Keep it as an optional mode, not the baseline.
- Not turning the workbench into a generic chat app. Reader and Compare remain the explicit workflows; Studio and Ask sit beside them.
- Not enabling LLM-assisted OCR or image-captioning by default. Local-first means the user opts in.
- Not adopting LightRAG / RAG-Anything as the baseline retrieval. They remain optional adapters per the existing strategy doc.

## Where This Fits The Dimension Roadmap

This is a *new track*, not Search-4 / Test-1 / Docs-2 work in [`ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`](../2026-05-17-path-to-4-and-5-per-dimension.md). Calling it explicitly:

- The shipped Search-1/2/3 work is the prerequisite. Do not start this until Search-4 (sidecar coverage) is at least planned, because section A (Extraction) and section B (Retrieval) both feed sidecar text into the same FTS5 index.
- Implementation Quality phases are accepted; the proposed work above respects the 500-line cap and the typed-client gate.
- Docs-2 (ADR hygiene) is on the roadmap. *This note is not an ADR.* Before any dependency is added or `apps/api/docs_workbench_api/file_parsers/` gains a new module, an ADR is required per [`.agent/rules/overall-architecture/RULE.md`](../../../.agents/rules/overall-architecture/RULE.md).

## Recommended Next Step

If you want to act on this, the smallest reversible move is:

1. **Precondition: introduce `apps/api/pyproject.toml`** with a `[project.optional-dependencies]` table and move the API into its own `uv`-managed package. Without this, every "behind a `[docling]` extra" line in this note is fiction.
2. **Precondition: land Search-4 as a real FTS5 `MATCH` + durable index pass.** Replace `LIKE %needle%` in `search_index.py` with `MATCH`, expose `bm25(search_rows)` ranking, and persist to `.airead/index/search.sqlite3`. This is a one-PR change that unlocks the rest of section B.
3. Open `docs/2-architecture/adr/ADR-00X-extraction-lane.md` for the parser/OCR direction (Docling + RapidOCR + MarkItDown as optional extras, sidecar cache contract, citation schema, **process-pool worker model**). This codifies section A and explicitly retires the PRD "Won't Have: Search, compare, annotations, or AI context for view-only formats" line in lockstep.
4. Spike Docling on five real PDFs from your `ai_docs/` corpus before signing the ADR. If extraction quality is below "useful," fall back to MarkItDown for the same files and compare. Record the result as an `ai_docs/closeouts/` note.
5. Only after the ADR is accepted *and* steps 1–2 have shipped, pick *one* feature from section A as a focused session (most leverage: feature 1, Docling parser lane).

Sections C (Studio), D (Memory), E (File I/O), F (Streaming), G (Security), and H (Workbench-Native) should each get their own short ADR or DECISIONS entry before implementation. Bundling them into one mega-PR is the failure mode this note is trying to prevent.

Realistic scoping correction: section C (Studio) is *not* "cheap to add once briefing works." `ai_context.py` does prompt-packing only; `ai_agents.py` spawns CLIs and parses stdout as Markdown. Each Studio generator needs a JSON-extraction layer, retry-on-parse-fail, and citation-back-resolution. Plan two weeks per generator, not two days.

## Open Questions That Need A Decision Before Section A Starts

1. Is the Docling Python dep weight (PyTorch transitive, ~2 GB wheel) acceptable as an optional extra, or do you want Docling Serve in a separate container even for the local default?
2. Do extracted artifacts live in `.airead/cache/` (per the existing strategy) or under a new `.airead/extract/` namespace to make parser-version invalidation visible?
3. Should extracted Markdown be visible to the user as a toggle in the reader, or remain a backend-only index? (Open question carried over from `markitdown-comparison-and-integration.md`.)
4. Which model powers Studio generators — local (Ollama, llama.cpp) or via the existing `ai_agents.py` CLI adapter? Local-first suggests both should work, with no provider keys hard-coded.
5. What is the citation schema's stable field set across PDFs, OCR, and Markdown? Until that is frozen, every downstream feature in section C drifts. The existing schema in `local-rag-docling-rapidocr-strategy.md` is a starting point.
6. Cache-key tiebreaker for `mtime`-equal files. WSL2 (this host) and SMB-mounted vaults have 1-second `mtime` granularity; `git checkout` resets mtime entirely. Either add a content hash (xxhash of first+last 64 KB) to the key in `parse_document_cached`, or accept the bug and document it. Today's `(mtime_ns, size)` key in `vault.py:399` is *already* exposed to this; the new sidecar cache will inherit it.
7. Where does the API-level `pyproject.toml` live — `apps/api/pyproject.toml` (new package) or extending the root `pyproject.toml` with `[project.optional-dependencies]`? Both work; the former is cleaner for `uv` extras.

## Source Links

- [`ai_docs/discussions/UPGRADE/cgp_6.md`](./cgp_6.md) — hosted-stack proposal this note diverges from.
- [`ai_docs/discussions/UPGRADE/composing-astro-remix-into-tanstack.md`](./composing-astro-remix-into-tanstack.md) — frontend recomposition guidance.
- [`ai_docs/discussions/UPGRADE/react-framework-pivot-hydration-rendering.md`](./react-framework-pivot-hydration-rendering.md) — earlier framework-pivot deferral.
- [`ai_docs/discussions/local-rag-docling-rapidocr-strategy.md`](../local-rag-docling-rapidocr-strategy.md) — established parser/OCR sidecar strategy.
- [`ai_docs/discussions/supported-file-types-strategy.md`](../supported-file-types-strategy.md) — Tier-1/2/3 file-type policy section A reorganizes; the view-only Tier 2 set matches what this note proposes lifting from Won't-Have.
- [`ai_docs/discussions/session-summary-recall-retrieval-strategy.md`](../session-summary-recall-retrieval-strategy.md) — pinned-facts / rolling-summary / last-raw-turns memory shape that feature D-17 (Memory promotion) and Open Question 5 (citation schema) both build on.
- [`ai_docs/discussions/markitdown-comparison-and-integration.md`](../markitdown-comparison-and-integration.md) — MarkItDown optional extraction analysis.
- [`ai_docs/discussions/docs-tools-and-mdx-comparison.md`](../docs-tools-and-mdx-comparison.md) — Docusaurus/MDX/MarkItDown comparison and the "do not become a publisher" boundary.
- [`ai_docs/discussions/notebooklm-inspired-product-path.md`](../notebooklm-inspired-product-path.md) — Sources / Reader / Compare / Chat / Studio / Notes product shape.
- [`docs/1-product/prd.md`](../../../docs/1-product/prd.md) — `Auth: None / localhost` product constraint and the view-only Won't-Have line this note proposes lifting.
- [`docs/2-architecture/system-design.md`](../../../docs/2-architecture/system-design.md) — FastAPI is the local filesystem authority.
- [`.agent/rules/overall-architecture/RULE.md`](../../../.agents/rules/overall-architecture/RULE.md) — ADR required for architecture decisions with lasting consequences.

Repository evidence verified in this note (2026-05-18, primary-source spot-checks against the working tree):

- `apps/api/docs_workbench_api/` module list (`main.py`, `vault.py`, `search_index.py`, `file_parsers/`, `ai_sessions.py`, `ai_memory.py`, `ai_context.py`, `ai_agents.py`, `agent_labels.py`, `annotations.py`, `bookmarks.py`, `folder_opener.py`, `folder_picker.py`, `file_opener.py`, `path_registry.py`, `vault_tokens.py`, `models.py`).
- `apps/api/docs_workbench_api/file_parsers/__init__.py:11-20` — parser registry; view-only entries return empty `text` for `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`.
- `apps/api/docs_workbench_api/search_index.py:71-78` — the search method queries with `WHERE text LIKE ? ESCAPE '\\'`, not `MATCH`. The FTS5 virtual table at lines 93-107 uses `tokenize='trigram'` but its FTS5 capabilities are unused. Store is `:memory:` (line 91) under `@lru_cache(maxsize=32)`.
- `apps/api/docs_workbench_api/vault.py:386-400` — `scan_fingerprint` and the `(rel_path, mtime_ns, size)` fingerprint tuple that drives all caching.
- `apps/api/docs_workbench_api/main.py:79, 649, 675, 698` — async lifespan, `stream_agent_async`, `ai_run_stream` returning `StreamingResponse(..., media_type="text/event-stream")`.
- `apps/web/src/lib/api.ts:74-78, 273-326` — `AIRunStreamEvent` envelope and `runAiAgentStream`.
- `pyproject.toml` (repo root, no `apps/api/pyproject.toml`) — `[tool.uv] package = false`, deps `fastapi>=0.115.0`, `uvicorn[standard]>=0.30.0`, dev adds `httpx>=0.27.0`, `pytest>=8.0.0`. No `[project.optional-dependencies]` table.
- `tools/check-web-file-lines.cjs:6-8` — `MAX_COMPONENT_LINES = 500` over `apps/web/src/components/`.
- `docs/1-product/prd.md:59, 62` — Won't-Have lines for hosted auth/cloud sync and for view-only AI/Search/Compare/annotations support.
- `.agent/rules/overall-architecture/RULE.md:26` — ADR required for architecture decisions with lasting consequences.
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md:192-195` — Search-1/2/3 marked complete; Search-4 not started.
- `NOW.md` — Search-3 acceptance state and Search-4 recommended next.
