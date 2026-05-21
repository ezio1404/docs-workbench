# Validation — Backend / Search / File-Type Cluster

Date: 2026-05-17
Validates: Search, File-type support, API-side Implementation
Companion to: 2026-05-17-project-rating-and-suggested-topics.md,
2026-05-17-path-to-4-and-5-per-dimension.md

Scope: cross-check the two rating documents against the current repo for
the backend cluster. Quote file paths with line numbers, flag what's right
and what's wrong, and propose follow-up topics grounded in repo observations.

---

## Endpoint inventory cross-check

The rating doc's "Built" list (`2026-05-17-project-rating-and-suggested-topics.md:108-130`)
is largely accurate but not exhaustive. Comparing it to actual decorators
in `apps/api/docs_workbench_api/main.py`:

Decorators found:

- `GET  /api/health`                          `main.py:227`
- `POST /api/scan`                            `main.py:232`
- `GET  /api/paths`                           `main.py:248`
- `DELETE /api/paths`                         `main.py:253`
- `POST /api/folders/open`                    `main.py:258`
- `POST /api/folders/pick`                    `main.py:269`
- `GET  /api/tree`                            `main.py:282`
- `GET  /api/fingerprint`                     `main.py:291`
- `GET  /api/read`                            `main.py:305`
- `GET  /api/assets`                          `main.py:326`
- `GET  /api/files`                           `main.py:334`
- `POST /api/files/open`                      `main.py:350`
- `GET  /api/search`                          `main.py:362`
- `GET  /api/annotations`                     `main.py:370`
- `POST /api/annotations`                     `main.py:391`
- `PATCH /api/annotations/{annotation_id}`    `main.py:399`
- `DELETE /api/annotations/{annotation_id}`   `main.py:412`
- `GET  /api/bookmarks`                       `main.py:424`
- `POST /api/bookmarks`                       `main.py:445`
- `PATCH /api/bookmarks/{bookmark_id}`        `main.py:453`
- `DELETE /api/bookmarks/{bookmark_id}`       `main.py:466`
- `GET  /api/compare`                         `main.py:478`
- `GET  /api/ai/agents`                       `main.py:498`
- `POST /api/ai/pack`                         `main.py:503`
- `GET  /api/ai/sessions`                     `main.py:511`
- `POST /api/ai/sessions`                     `main.py:519`
- `GET  /api/ai/sessions/{session_id}`        `main.py:527`
- `GET  /api/ai/memory`                       `main.py:535`
- `POST /api/ai/memory`                       `main.py:556`
- `POST /api/ai/run`                          `main.py:571`
- `POST /api/ai/run/stream`                   `main.py:674`

Missing from the rating doc:

- `GET /api/health` (`main.py:227`) — trivial, but it's a real surface.
- `GET /api/paths` / `DELETE /api/paths` (`main.py:248`, `:253`) — the
  rating doc mentions `path_registry.py` under nice-to-haves but does not
  list the HTTP endpoints that expose it.
- `GET /api/fingerprint` (`main.py:291`) — the rating doc mentions
  "vault fingerprint" but never lists this endpoint. It is *the* hook
  the FE uses to revalidate scans, so it belongs in the inventory.
- `GET /api/ai/sessions/{session_id}` (`main.py:527`) — listed implicitly
  via "sessions CRUD" but worth naming.

Mis-described:

- The rating doc describes "memory (`/api/ai/memory` GET/POST)" — correct,
  but note `read_memory` returns `AIMemoryReadResult` with optional
  304 (`main.py:535-553`); the GET endpoint participates in the ETag
  protocol just like `/api/read`, `/api/annotations`, `/api/bookmarks`.
  That detail is unmentioned in the rating doc and is non-trivial.
- The rating doc says compare uses "sibling + same-name heuristics"
  (`2026-05-17-project-rating-and-suggested-topics.md:120-121`). True for
  `compare_siblings` (`vault.py:688-743`), but `/api/compare` *also*
  accepts an explicit `files=` list and routes through
  `compare_selected` with sibling-folder validation
  (`main.py:489-490`, `vault.py:745-771`). The rating doc undersells the
  current state by calling Compare v2 "deferred"; multi-pane sibling
  selection (`max_panes` up to 12) is already there.
- The roadmap doc names the compare endpoint as
  `apps/api/.../main.py:478` (`2026-05-17-path-to-4-and-5-per-dimension.md:103`).
  That line number happens to be right *today*, but it is fragile
  guidance — the doc should reference the symbol, not the line.

Net: endpoint inventory is **accurate but incomplete**. Three real
endpoints are unnamed, and one (`fingerprint`) is structurally important.

---

## Parser registry cross-check

`apps/api/docs_workbench_api/file_parsers/__init__.py:11-26` registers:

```python
PARSERS = {
    ".md":   MarkdownParser(),
    ".txt":  TextParser(),
    ".pdf":  ViewOnlyParser(".pdf",  "pdf"),
    ".docx": ViewOnlyParser(".docx", "docx"),
    ".xlsx": ViewOnlyParser(".xlsx", "spreadsheet"),
    ".csv":  ViewOnlyParser(".csv",  "spreadsheet"),
    ".html": ViewOnlyParser(".html", "html"),
    ".htm":  ViewOnlyParser(".htm",  "html"),
}
TEXT_DOC_EXTENSIONS      = {".md", ".txt"}
VIEW_ONLY_DOC_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".csv", ".html", ".htm"}
```

The `supported-file-types-strategy.md` "Current Repo State" table
(`ai_docs/discussions/supported-file-types-strategy.md:33-46`) matches this exactly,
so that doc is correct.

The rating doc's Tier-1/Tier-2/Tier-3 table
(`2026-05-17-project-rating-and-suggested-topics.md:208-213`) is also
correct.

A few facts worth pinning that neither rating doc highlights:

- `ViewOnlyParser.parse` returns empty content
  (`file_parsers/view_only.py:13-19`). The "metadata-only" framing is
  generous — there is no metadata extracted at all (no page count, no
  sheet names, no byte size). The renderer string (`"pdf"`, `"docx"`,
  `"spreadsheet"`, `"html"`) is the *only* output. Headings, line count,
  frontmatter are all empty/zero. Compare and search both gate on
  `TEXT_DOC_EXTENSIONS` (`vault.py:628`, `vault.py:697`,
  `vault.py:753`), so view-only files cannot participate in either —
  this is by design, but it is a hard wall the rating docs gloss.
- `MarkdownParser` uses `encoding="utf-8", errors="replace"`
  (`file_parsers/markdown.py:138`); `TextParser` does the same
  (`file_parsers/text.py:12`). There is **no encoding detection**.
  A CP-1252 README or a UTF-16 export will silently fill with U+FFFD
  replacement characters. The rating docs do not flag this; it should
  be in the gap list.
- `parser_for(path)` (`file_parsers/__init__.py:29`) does an unguarded
  dict lookup. Calls from outside `safe_path()` would `KeyError` on
  unknown extensions; `safe_path()` raises `VaultError` first
  (`vault.py:570-571`). The roadmap's "drop in a new parser" pattern
  is honest, but the registry is global state — there's no DI hook
  for tests or per-vault overrides.

---

## Vault safety — what's actually there

`vault.py` (771 lines confirmed) does carry the path-traversal load.
Specific defenses observed:

1. **Normalization** (`vault.py:470-510`, `normalize_input_path`):
   - Strips surrounding quotes and whitespace.
   - Parses `file://` URLs, including `file:///C:/...` and
     `file://localhost/...`.
   - Handles `\\` → `/`.
   - Recognises WSL paths (`//wsl.localhost/Distro/...`,
     `//wsl$/Distro/...`) and rewrites to native Linux paths when
     running on Linux.
   - Translates `C:/...` to `/mnt/c/...` outside Windows.
   - Returns native form on Windows.
   This is **good coverage** for the cross-platform paths the rating doc
   advertises. Edge cases not handled: UNC paths beyond WSL
   (e.g. `\\server\share\…`), Windows long-path prefix `\\?\C:\…`,
   and `~user` (only `~` via `expanduser()` later).

2. **Vault root resolution** (`vault.py:523-545`, `resolve_ai_docs_root`):
   - Calls `.expanduser().resolve()`, which **follows symlinks** at the
     root level. Subsequent `safe_path` calls also `.resolve()`, so a
     symlink that points outside the vault root will fail the
     containment check — that is the right behavior. **But** a symlink
     that points *inside* the vault to elsewhere on disk (e.g. a
     symlinked file living outside but resolving inside the resolved
     root) would still escape; the protection relies on the *resolved*
     parent being inside `self.root`. In practice symlinks are resolved
     before the check, so the containment is by-target, not by-name —
     which is the safer choice. The rating doc says "guarded by
     vault.py" but does not name this.

3. **Containment check** (`vault.py:559-574`, `safe_path`):
   - Strips backslashes, leading `/`, and an `.airead` prefix.
   - Resolves `(self.root / clean)` and calls `.relative_to(self.root)`
     which raises `ValueError` on escape — caught and turned into
     `VaultError`. This is the canonical defense and it is correct.
   - Optional extension allow-list filters via `extensions` arg
     (`vault.py:570-571`).
   - Final `exists() and is_file()` check (`vault.py:572-573`).
   - **Gap**: this is a one-shot check at request time; if a file is
     replaced by a symlink between checks (TOCTOU), the second
     `parse_document_cached` call (`vault.py:580`) reads via
     `path.read_text` on a path captured before re-stat. Not a remote
     attack vector in a local app, but worth knowing.

4. **`.airead` exclusion** (`vault.py:86-87`, `is_airead_path`):
   - `safe_path` rejects any rel_path whose first segment is
     `.airead` (`vault.py:563-564`).
   - `scan_fingerprint` and `iter_scan_files` also filter
     (`vault.py:90-92`, `vault.py:391-392`). This is consistent —
     sidecars are not reader documents.

5. **Annotation/bookmark sidecar containment**
   (`annotations.py:38-47`, `bookmarks.py:39-48`):
   - The sidecar target is itself `.resolve()`d and checked against
     the sidecar root via `relative_to`. So even if a crafted source
     path manages to traverse, the sidecar write is rechecked.
     This is **defense in depth** the rating doc misses.

6. **Vault id signing** (`vault_tokens.py`):
   - HMAC-SHA256 over base64-encoded JSON payload
     (`vault_tokens.py:97-99`). Secret in `XDG_DATA_HOME` with
     `0o600` perms and an explicit `validate_secret_file` that
     checks owner, mode, and group/other bits
     (`vault_tokens.py:38-53`).
   - `vault_from_id` (`vault_tokens.py:128-142`) checks signature with
     `hmac.compare_digest` (constant-time), version, and root type.
   - `vault_for_signed_root` (`vault_tokens.py:114-125`) re-resolves
     and confirms `resolved == root.resolve()`. So a token that
     pointed to a path containing a symlink-only-on-disk would be
     rejected: good.
   - **Caveat**: `vault_for_signed_root` is `@lru_cache(maxsize=128)`.
     If the on-disk symlink target changes after the first call, the
     cache still hands out the old Vault. Local-only, low risk.
   - The rating doc names `vault_tokens.py` ("API paths opaque") but
     does not call out HMAC signing or the owner-mode validation.

7. **Fingerprinting** (`vault.py:386-400`, plus
   `main.py:163-184` `reader_resource_fingerprint`):
   - The vault-level fingerprint walks `iter_scan_files`, skipping
     `is_airead_path` and unsupported extensions, then captures
     `(rel_path, mtime_ns, size)`. Sorted tuple is the cache key for
     `scan_cached` (`vault.py:432-446`).
   - The reader-resource fingerprint extends this with `.airead/`
     entries (`*.annotations.json`, `*.bookmarks.json`, `*.chat.md`)
     to make ETags sensitive to sidecar writes (`main.py:163-184`).
     This is clever and undermentioned. The 4→5 roadmap should treat
     it as the foundation for any FTS5 invalidation strategy
     (not as something to bolt on).

**What's not there**: no file watcher, no inotify, no debounced
re-scan. Every request that needs a tree re-uses the cached scan keyed
by the fingerprint; the cache invalidates only when a request re-walks
and notices a different fingerprint. For a 10k-file vault that walk is
not free. The roadmap's "10k-file cold search under 100 ms"
(`2026-05-17-path-to-4-and-5-per-dimension.md:145-147`) needs to confront
that the *fingerprint walk itself* is O(N) per search, not just the
search.

---

## Search — what's actually there

`/api/search` (`main.py:362-367`) calls `vault.search(q)`
(`vault.py:621-663`). Specifics:

- **Substring scan, case-insensitive**: `needle_lower = needle.lower()`,
  then `needle_lower in line.lower()` per line (`vault.py:625, 651`).
  No tokenization, no stemming, no FTS, no regex (good — no ReDoS
  surface). The rating doc's "naive grep-style" / "substring scan" is
  exactly right.
- **Scope**: only `TEXT_DOC_EXTENSIONS` (`.md`, `.txt`). View-only
  files are silently skipped (`vault.py:628-629`). Search does *not*
  index `.airead/cache/...extracted.md` — that cache does not exist
  yet, so the Reach-4 promise to "search extraction sidecars"
  presumes infra not in repo.
- **Match kinds**: `title`, `heading`, `body` with weighted scores
  (`vault.py:239-252`, `vault.py:262-277`). Title matches use
  `search_title_for` (frontmatter title > pagination label >
  file name).
- **Snippet + highlights**: `snippet_for_match` builds a ±72-char
  window with ellipses and computes character-offset highlight ranges
  (`vault.py:203-236`, `SEARCH_SNIPPET_RADIUS = 72` at `vault.py:73`).
  The roadmap's "snippet highlights" deliverable
  (`path-to-4-and-5-per-dimension.md:132`) is *already shipped* —
  the doc treats it as Reach-4 work, but `SearchMatch.snippet` and
  `SearchMatch.highlights` already exist
  (`models.py:127-138`) and are populated.
- **Indexing / caching**: there is no FTS index, but there *is*
  caching: `scan_cached` (`vault.py:432`) memoizes the document list
  keyed by fingerprint, and `parse_document_cached`
  (`vault.py:375-380`) memoizes parsed docs by `(path, mtime_ns, size)`
  with `lru_cache(maxsize=4096)`. So a hot search re-uses parsed
  content; the cost is the per-line scan, not the parse. The rating
  doc says "naive… not indexed" — true for matching, but the
  parse-cache is real and worth naming.
- **Ranking**: `match_score` (`vault.py:239-252`) — base score by kind
  (`title=300`, `heading=200`, `body=100`), + bonus for exact/prefix/
  substring, + density up to 10. Single needle only; no multi-token,
  no AND/OR, no phrase quoting. Sort is `(-score, path, line, kind)`.
- **Performance shape**: a search re-runs `self.scan()` → walks the
  fingerprint → re-parses everything not in the LRU → re-reads
  `parsed.raw_content` line-by-line. For 4096+ files the LRU evicts.
  This will degrade well before the rating doc's "a few hundred files"
  guidance.

**Findings the rating docs missed**:

- Snippets and highlights are already in the response model and
  populated by the backend; the Reach-4 deliverable about adding them
  is partly already done.
- Search responses are **not paginated**. A vault with thousands of
  hits will hand back the entire list. `SearchMatch` has no `cursor`
  field, and `list[SearchMatch]` is returned directly
  (`main.py:362`). The path-to-4 doc never names pagination.
- `q` has `min_length=1` but no `max_length` and no character
  sanitization at the FastAPI layer (`main.py:363`). A single-character
  query forces a full-vault scan with no early exit. Throttle and
  cap belong on the Reach-4 list.

---

## Pressure-test of Reach 4 / Reach 5

### Search §4 — Reach 4

**1. SQLite FTS5 keyed by vault fingerprint, rebuilt on fingerprint change**
(`path-to-4-and-5-per-dimension.md:131`). Realism:

- A new module `search_index.py` is plausible. Sidecar storage shape
  in `local-rag-docling-rapidocr-strategy.md:209-211` already names
  `.airead/index/search.sqlite3` and `manifest.json`. Good convergence.
- Migration concern not in the docs: **invalidation cost**. The
  existing `scan_fingerprint` re-walks the whole tree. To rebuild
  FTS5 only on *changed* files, the design needs a per-file
  fingerprint diff against the previous manifest — the current
  fingerprint is a single sorted tuple feeding one digest, not a
  per-file delta. Either keep the tuple form and persist it, or
  switch to a per-file table. The doc skips this.
- **Concurrent-write safety on `.airead/`**: annotations and bookmarks
  write `.airead/annotations/...` and `.airead/bookmarks/...` from
  request handlers without locking
  (`annotations.py:101-102`, `bookmarks.py:108-110`). A background
  FTS rebuild that walks `.airead/index/` while a user creates an
  annotation is fine because they write to different subdirs, but
  any future cross-sidecar derivation (e.g. annotation-aware index)
  needs a lock or a journal. The roadmap never names this.
- **Schema versioning**: the doc gestures at "fingerprint
  invalidation" but doesn't say what happens when the FTS5 schema
  itself changes (e.g. tokenizer swap). Suggest a `schema_version`
  in `manifest.json` alongside `vault_fingerprint`, with a
  rebuild-on-mismatch behavior.

**5. Search indexes extraction sidecars** (`...:135`). Realistic but
chained on §9.2 (extractors). If §9.2 slips, §4.5 slips. The two should
land in one session or be sequenced explicitly.

### Search §4 — Reach 5

**6. `sqlite-vec` hybrid**. Realistic technically; the layer map in
`local-rag-docling-rapidocr-strategy.md:53-74` already foresees this
path. The concern is dependency surface — `pyproject.toml` is small
today (per that same doc, `:266-267`). Adding `sqlite-vec` means a
compiled extension and an embedding model dependency. Pin clearly or
make it optional via extras.

### File-type support §9 — Reach 4

**1. `.mdx` safe rendering** (`...:272`). New `file_parsers/mdx.py`
is the right shape — the registry pattern in
`file_parsers/__init__.py:11-20` supports it cleanly. The harder
question is what `MdxParser.parse` returns: stripped JSX as raw text?
A renderer name `"mdx"` so the FE can route? The doc does not say.
JSX-stripping should live in the parser, not the FE, to keep the
"single extension point" invariant the doc itself claims.

**2. Extraction sidecars under new `extractors/`** (`...:273`). The
doc proposes `file_parsers/extractors/` — that nesting under
`file_parsers/` is awkward. Extraction is a *different* lifecycle
(background, slow, cache-producing) than parsing (request-time,
fast, in-memory). The local-rag strategy doc already separates them
into "parser/OCR layer" vs "sidecar artifacts"
(`local-rag-docling-rapidocr-strategy.md:53-66`). Recommend
`apps/api/docs_workbench_api/extractors/` as a sibling of
`file_parsers/`, not a child. Otherwise FastAPI handlers will end up
importing from a path that implies request-time parsing.

**3. OCR pipeline** (`...:274`). Gating "behind explicit user action"
is correct. Implementation concern: there is no job queue today
(no Celery, no RQ, no `asyncio.Queue` worker beyond the streaming
SSE thread in `main.py:649-671`). RULES.md BE says "Chunking, polling,
queues, jobs" but the queue infrastructure is not in repo. Calling
RapidOCR from a request handler will block the event loop. A
follow-up topic should cover the worker contract before the OCR
endpoint is wired.

### API-side Implementation §7 — Reach 4 / Reach 5

**Reach 5 §9 ("backend follows controller → service → repository")**
(`...:232`). This deserves a hard look:

- RULES.md BE does say
  `Follow: controller -> service, repository -> model` (`RULES.md:34`).
  The roadmap proposes refactoring `main.py` routes to call
  `services/*.py`.
- **Realism for FastAPI**: FastAPI handlers *are* the controller; the
  current code already largely follows controller → service via
  `vault.py`, `annotations.py`, `bookmarks.py`, `ai_*.py`. What is
  missing is the **repository** layer — file I/O and sidecar JSON
  read/write currently live *inside* the service-equivalent modules
  (`annotations.py:62-110`, `bookmarks.py:69-110`).
- The honest gap is not "split routes into services" (that is largely
  done) but "extract a repository layer for sidecars so the service
  logic is filesystem-agnostic." That is the refactor that pays off
  when FTS5 lands (the index becomes another repository).
- **Over-engineering risk**: for a local app the abstraction can
  become ceremony. A pragmatic shape is `vault/`, `sidecars/`,
  `index/`, `agents/` packages with thin protocol interfaces — not
  a full DDD repository abstraction.

**Reach 5 §10 (`vault.py` split into path normalization, fingerprint,
scan, asset resolution)** (`...:233`). Realistic and well-bounded.
Proposed shape:

```text
apps/api/docs_workbench_api/vault/
  __init__.py    # re-export Vault, VaultError, normalize_input_path
  paths.py       # normalize_input_path, resolve_ai_docs_root, safe_path helpers
  fingerprint.py # scan_fingerprint, ScanFingerprint, iter_scan_files
  scan.py        # scan_cached, document_summary_for, asset_summary_for
  read.py        # parse_document_cached, Vault.read
  search.py      # Vault.search, snippet_for_match, match_score
  compare.py     # compare_siblings, compare_selected, render_*
```

This works but **imports across submodules need care** because
`vault.py` is the dependency target of half the codebase
(`main.py`, `annotations.py`, `bookmarks.py`, `vault_tokens.py`,
`folder_picker.py`, `folder_opener.py`, `file_parsers/__init__.py`
via `file_parsers/__init__.py:11` for nothing — actually no, only
the other direction). A split must keep `from .vault import Vault,
VaultError, normalize_input_path` working unchanged — i.e., a
shim `__init__.py`. The roadmap does not call out the shim
requirement.

---

## Gaps the rating docs missed

Backend weaknesses neither doc names:

1. **Request validation depth.** Query params use `min_length=1`
   only (e.g. `path` in `main.py:307-309`). There is no
   `max_length` and no character allow-list. A 100 KB `path` query
   would be processed. Pydantic models accept arbitrary strings for
   `path` fields in `ScanRequest`, `FolderPickRequest`, etc.
   (`models.py:6-49`).

2. **Error model inconsistency.** Most failure paths raise
   `HTTPException(status_code=400, detail=str(exc))` from a single
   helper (`main.py:223-224`). But:
   - `FolderPickCancelled` → 409 (`main.py:274-275`).
   - `OSError` in folder/file open → 500 (`main.py:265-266, 358-359`).
   - SSE errors are sent as `event: error` with `{"detail": str}`
     and **no HTTP status** (`main.py:695-696`).
   There is an `ErrorResult` model (`models.py:394-396`) that is
   defined but **never used**. The two rating docs do not mention
   this inconsistency.

3. **Response streaming patterns.** `ai_run_stream` uses
   `StreamingResponse` over an `events()` generator that yields
   SSE-formatted strings (`main.py:674-698`). Keepalives are
   comments (`": keepalive\n\n"`, `main.py:645`). There is no
   `Content-Type-Encoding` negotiation, no client-disconnect
   handling, no max-duration cap, and the worker thread is a
   daemon that is joined with `timeout=0.1` (`main.py:667`) — if
   the agent is stuck, the thread leaks. The roadmap should
   mention this before adding tool-using ask.

4. **Async vs sync handler choice.** All non-streaming handlers are
   sync `def` functions. FastAPI runs sync handlers in a thread
   pool. `parse_document_cached` does blocking file I/O and is
   wrapped in `lru_cache` — that LRU is **not thread-safe across
   distinct cache instances but the `@lru_cache` decorator itself
   is thread-safe** in CPython. Still, `parse_document_cached`
   holds a parsed result by `(path, mtime_ns, size)` — if two
   threads race on the same key, both will parse, and one result
   will be discarded. Low-impact today, but worth naming.

5. **No file watcher / hot reload.** `scan_fingerprint`
   (`vault.py:386-400`) is called on every endpoint that needs
   tree data. For 10k+ files this is the dominant cost. Neither
   rating doc proposes watchdog/inotify. Reach-5 search depends
   on knowing what changed, not on re-walking.

6. **Large-file handling.**
   - `MarkdownParser.parse` reads the entire file into memory via
     `path.read_text(...)` (`file_parsers/markdown.py:138`). A 100 MB
     Markdown file would block the worker thread and consume RAM.
   - `doc_sha` reads `path.read_bytes()` whole
     (`annotations.py:22, bookmarks.py:22`). Same hazard.
   - There is no streaming parser path.
   - The rating doc trusts "phase 1–9 measurement-driven" perf gates
     but those gates measured small-file vaults.

7. **Encoding detection.** Mentioned above — both parsers use
   `errors="replace"`. There is no `chardet`/`charset-normalizer`
   step. Documents authored on Windows in CP-1252 will lose
   characters silently. The fingerprint will still match, so the
   replacement is permanent until the file changes on disk.

8. **Concurrent-write safety on `.airead/`.** Annotations and
   bookmarks read JSON, mutate, then write
   (`annotations.py:94-103`, `bookmarks.py:102-111`). Two
   concurrent POSTs against the same document will race
   (read–read–write–write), with the second write winning and
   discarding the first annotation. The rating doc waves this off
   ("acceptable for local-only"), but the streaming AI run + a
   user annotation can plausibly overlap. No `flock`, no
   write-then-rename, no compare-and-swap on `doc_sha`. The
   `doc_sha` field is computed but never checked for conflicts on
   write (`annotations.py:97`).

9. **CORS exposure.** `cors_origins` defaults to
   `http://127.0.0.1:5173`/`localhost:5173` and reads
   `DOCS_WORKBENCH_CORS_ORIGINS` for overrides
   (`main.py:65-93`). `allow_methods=["*"]`, `allow_headers=["*"]`.
   For a local-only app that is fine; for any future deployment
   the wildcard methods/headers should narrow. Not on either
   roadmap.

10. **`/api/files` returns arbitrary files inline.** It sets
    `content_disposition_type="inline"`
    (`main.py:339-345`) which means a `.html` file is served
    with a CSP that allows inline styles
    (`HTML_VIEW_ONLY_HEADERS`, `main.py:199-213`). This is a
    deliberate sandbox and the CSP is solid (`script-src 'none'`,
    `frame-src 'none'`, `object-src 'none'`). But there is **no
    `X-Frame-Options: DENY`** to prevent embedding, and no
    `Referrer-Policy`. Small adds, worth a security pass.

11. **OpenAPI is autogenerated but not consumed.** FastAPI exposes
    `/openapi.json` by default. The roadmap proposes generating a
    typed client (`path-to-4-and-5-per-dimension.md:230`) but
    today the FE writes fetch wrappers by hand. Worth noting that
    the generation step has zero backend work — the schema is
    already correct. The blocker is FE tooling, not API design.

12. **`path_registry.py` is not concurrency-safe.** `record()`
    re-reads, mutates, and re-writes
    (`path_registry.py:34-73`). Two concurrent scans of two
    distinct vaults are fine because the FE makes them
    sequentially, but it's the same hazard pattern as the
    sidecars. Worth noting.

---

## Suggested follow-up topics

Each is one session, named with concrete file path, grounded in a repo
observation, sized to a single PR.

### Search

- `2026-05-18-search-fts5-design.md` — Concrete schema (one virtual
  FTS5 table over `(path, heading, snippet, body)`), per-file
  fingerprint diff for incremental updates, manifest at
  `.airead/index/manifest.json` with `schema_version`,
  `vault_fingerprint`, and per-file `(rel_path, mtime_ns, size)`.
  Define the `search_index.py` API surface
  (`build`, `rebuild`, `update_files`, `search`,
  `invalidate(rel_path)`). Reference
  `apps/api/docs_workbench_api/vault.py:386-400`.

- `2026-05-19-search-pagination-and-input-caps.md` — Add
  `cursor` / `limit` to `/api/search`, cap `q` length at e.g. 256
  chars, drop single-character queries unless explicit
  `allow_short=true`. Add a `total` count. Pre-FTS quick win.
  Reference `apps/api/docs_workbench_api/main.py:362` and the
  current `list[SearchMatch]` return.

- `2026-05-20-search-multi-token-and-phrase.md` — Specify a small
  query grammar (`foo bar` = AND, `"foo bar"` = phrase,
  `-noise` = NOT), implement against substring scan first, port
  to FTS5 syntax when the index lands. Reference
  `vault.py:625-663` for the current single-needle behavior.

- `2026-05-21-search-result-grouping-and-dedup.md` — Group matches
  by file with one snippet per heading, suppress same-line dupes,
  surface heading anchors. Reference
  `vault.py:646-662` (the heading lookup is already there but
  collapsed by sort, not by group).

### File-type support

- `2026-05-18-extractors-module-shape.md` — Sibling-module to
  `file_parsers/`, not a child. Define the worker contract
  (sync function returning `ExtractionResult`, called from a
  background queue, idempotent via `(rel_path, mtime_ns, size)`
  manifest). Reference
  `ai_docs/discussions/local-rag-docling-rapidocr-strategy.md:53-74` and
  `apps/api/docs_workbench_api/file_parsers/__init__.py:11-26`.

- `2026-05-19-mdx-safe-parser-design.md` — `MdxParser` that strips
  JSX into Markdown-safe text while preserving fenced code,
  returns `renderer="mdx"`. Decide whether `.mdx` joins
  `TEXT_DOC_EXTENSIONS` (Search/Compare can index it) or stays
  separate. Reference
  `apps/api/docs_workbench_api/file_parsers/markdown.py:99-149`.

- `2026-05-20-encoding-detection-and-large-file-policy.md` —
  Add `charset-normalizer` to detect encoding, add a 10 MB read
  cap with a `truncated=true` flag in `ReadResult`, switch
  `doc_sha` to a streaming `sha256` so 100 MB annotations targets
  don't OOM. Reference
  `apps/api/docs_workbench_api/file_parsers/markdown.py:138`,
  `apps/api/docs_workbench_api/annotations.py:22`.

- `2026-05-21-view-only-metadata-extraction.md` — Pull cheap
  metadata at parse time (PDF page count via `pypdf`, DOCX
  paragraph count via `python-docx` headers, XLSX sheet names via
  `openpyxl` read-only mode) without changing the view-only
  contract. Populates `DocumentSummary` fields the FE could show
  in the tree. Reference
  `apps/api/docs_workbench_api/file_parsers/view_only.py:13-19`.

### API-side Implementation

- `2026-05-18-vault-py-split-plan.md` — Split plan with the
  package layout above, named-shim strategy
  (`vault/__init__.py` re-exports), import map for the seven
  current call sites. Reference
  `apps/api/docs_workbench_api/vault.py` (771 lines) and the
  callers in `main.py`, `annotations.py`, `bookmarks.py`,
  `vault_tokens.py`, `folder_picker.py`, `folder_opener.py`,
  `file_parsers/__init__.py`.

- `2026-05-19-sidecar-write-concurrency.md` — Define a sidecar
  write contract: read → check `doc_sha` matches → write to
  `.tmp` → `os.replace`. Add `If-Match: doc_sha` to PATCH/DELETE
  endpoints. Reference
  `apps/api/docs_workbench_api/annotations.py:94-103`,
  `bookmarks.py:102-111`.

- `2026-05-20-error-model-and-error-result.md` — Use the
  unused `ErrorResult` (`models.py:394-396`), define an
  `APIError` exception hierarchy, map to consistent status codes
  (400 = bad input, 404 = not found, 409 = state conflict,
  500 = internal). Bring SSE error events under the same model.
  Reference
  `apps/api/docs_workbench_api/main.py:223-224, 265-275, 695-696`.

- `2026-05-21-streaming-and-worker-lifecycle.md` — Specify the
  worker-thread contract for `ai_run_stream`: bounded queue,
  client-disconnect cancellation via
  `request.is_disconnected()`, max-duration cap, graceful join
  with timeout-on-shutdown. Wire to the future job queue for
  extractors/OCR. Reference
  `apps/api/docs_workbench_api/main.py:641-698`.

---

## Net verdict on cluster scores

| Dimension | Doc score | My read | Why |
|---|---:|---:|---|
| Search | 2.5 | **2** | Substring scan is right; the doc undercounts the gap (no pagination, no multi-token, no input caps, no encoding detection, 4096-entry LRU eviction). Also overcredits "Reach 4" because snippets/highlights are already shipped. |
| File-type support | 3 | **3** | Tier-1/2/3 split is accurate. View-only is *truly* metadata-empty, not "metadata-only" — the doc is generous. Encoding-detection and large-file gaps are unmentioned but don't change the score. |
| API-side Implementation | 3.5 | **3** | The FastAPI surface is clean, but error model inconsistency, missing `ErrorResult` usage, no concurrency guards on sidecars, SSE worker lifecycle, and no encoding detection pull this below 3.5. The doc's "controller → service → repository" Reach-5 misreads the current state — the missing layer is the **repository**, not the service. |

The Reach-4 plans are mostly credible and the file paths the roadmap
names are realistic for FastAPI. The biggest hidden risk is that **all
three Reach-4 deliverables (FTS5, extractors, sidecar invalidation)
depend on a fingerprint contract that today is a whole-tree walk** —
the roadmap should add an explicit "per-file fingerprint manifest"
deliverable as a prerequisite, or sequence the work so the first
change lands the manifest.
