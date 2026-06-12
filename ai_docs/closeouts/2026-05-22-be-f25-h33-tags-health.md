# BE F-25 + H-33 — Health/Readiness and Tag/Frontmatter Aggregate

Date: 2026-05-22
Phases: F-25, H-33
Status: Complete

## Context

Heavy extractors (A-1 Docling, A-2 RapidOCR, A-3 MarkItDown) and their worker
infrastructure (A-4 sidecar cache, A-5 job control plane) were explicitly
deferred per user instruction (2026-05-22). A-4/A-5 are infrastructure for
parsers that don't yet exist; building them now would be overhead with no
payoff.

Instead shipped two lightweight, independently valuable features:

- **F-25**: `/api/ready` readiness endpoint (companion to the existing `/api/health`).
- **H-33**: Tag and frontmatter aggregate index endpoints.

## What changed

### `apps/api/docs_workbench_api/models.py`

New models:

- `TagCount(tag: str, count: int)`
- `TagListResult(tags: list[TagCount])`
- `TagDocumentsResult(tag: str, paths: list[str])`
- `FrontmatterValueCount(value: str, count: int)`
- `FrontmatterFieldValuesResult(field: str, values: list[FrontmatterValueCount])`

### `apps/api/docs_workbench_api/vault.py`

New module-level helpers:

- `FRONTMATTER_LIST_ITEM_RE` — regex for YAML block sequence items (`- value`).
- `frontmatter_list_field(frontmatter, key) -> list[str]` — parses a frontmatter
  field that may be a scalar (comma-separated), inline array (`[a, b]`), or block
  sequence (`- a\n- b`). Used for `tags`.
- `frontmatter_scalar_field(frontmatter, key) -> str | None` — thin wrapper
  around `frontmatter_scalars`.

New `Vault` methods:

- `Vault.tag_index() -> dict[str, list[str]]` — iterates all markdown documents
  in the vault via `scan_fingerprint` + `parse_document_cached`, collecting
  `tags` frontmatter values. Returns `{tag_lowercase: [sorted paths]}`.
- `Vault.frontmatter_field_values(field) -> dict[str, list[str]]` — same pattern
  but for scalar fields. Returns `{value: [sorted paths]}`.

Both methods reuse the existing `parse_document_cached` LRU cache so they add
no extra I/O when the scan is warm.

### `apps/api/docs_workbench_api/main.py`

New routes:

- `GET /api/ready` → `{"status": "ready"}` — readiness companion to
  `GET /api/health`.
- `GET /api/tags?vault_id=` → `TagListResult` — all tags sorted by count desc,
  then tag name asc.
- `GET /api/tags/{tag}/documents?vault_id=` → `TagDocumentsResult` — paths for
  a given tag (case-insensitive lookup via `.lower()`).
- `GET /api/frontmatter/{field}/values?vault_id=` → `FrontmatterFieldValuesResult`
  — unique scalar values for any frontmatter field, sorted by count desc.

### `apps/api/tests/test_tags_and_health.py` (new, 16 tests)

- `frontmatter_list_field` unit tests: scalar comma, inline array, block
  sequence, missing key, empty frontmatter.
- `/api/health` → 200 `{"status": "ok"}`.
- `/api/ready` → 200 `{"status": "ready"}`.
- `/api/tags` returns correct counts, sorted by count desc, excludes tagless docs.
- `/api/tags/{tag}/documents` returns correct paths, is case-insensitive, returns
  empty list for unknown tag.
- `/api/frontmatter/{field}/values` aggregates scalar fields, sorts by count,
  returns empty for unknown fields.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
138 passed in 4.43s
```

## Design decisions

**`frontmatter_list_field` handles three YAML forms without a YAML parser.**
Pulling in PyYAML for frontmatter parsing would add a dependency; the three
common forms (scalar, inline array, block sequence) are covered by simple string
logic. If YAML complexity grows, the function is the single place to upgrade.

**Tag normalization is `.lower()` only.** Whitespace is stripped at parse time.
No Unicode normalization yet — if vault authors use accented characters in tags,
NFC/NFD collisions are possible. Documented non-goal for this slice.

**`Vault.tag_index()` re-runs `scan_fingerprint` on each call.** The fingerprint
walk is O(file count) stat calls, but all parsing hits `parse_document_cached`.
For vaults with many files, the caller should cache the result at the request
layer if needed. A future improvement could cache the tag index alongside the
scan result.

## Deferred (per user instruction)

- A-1 DoclingParser (PDF/DOCX/PPTX/HTML/XLSX)
- A-2 RapidOCR parser
- A-3 MarkItDown wrapper
- A-4 Sidecar cache contract
- A-5 Extraction job control plane

Phase ledger updated to record deferral.

## Next step

Phase H has additional lightweight items: H-31 (wiki-link/backlink graph) and
H-35 (recent/pinned files). Phase B retrieval is blocked on Phase A parsers
unless scoped to markdown-only content.
