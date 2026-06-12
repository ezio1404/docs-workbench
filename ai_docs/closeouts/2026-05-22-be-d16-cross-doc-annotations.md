# BE D-16 — Cross-Document Annotation Graph

Date: 2026-05-22
Phase: D-16
Status: Complete

## What changed

### `apps/api/docs_workbench_api/models.py`

New models:
- `VaultAnnotation(doc: str, annotation: Annotation)` — one annotation entry with
  its parent document path.
- `VaultAnnotationListResult(total: int, items: list[VaultAnnotation])` — pageable
  result wrapper; `total` reflects the full count.

### `apps/api/docs_workbench_api/annotations.py`

New function `read_vault_annotations(vault, paths=None)`:
- Walks `<vault>/.airead/annotations/**/*.annotations.json` (sorted for
  deterministic ordering).
- Silently skips sidecar files that are unreadable, malformed JSON, wrong schema
  version, or have a non-matching doc field.
- Optional `paths` argument (list of vault-relative paths) filters results to
  annotations belonging to those documents only.
- Returns `VaultAnnotationListResult`.

### `apps/api/docs_workbench_api/main.py`

Two new routes, placed before the existing `GET /api/annotations`:

- `GET /api/annotations/vault?vault_id=` → `VaultAnnotationListResult`
  All annotations across the vault, across every document.

- `GET /api/annotations/by-tag?vault_id=&tag=` → `VaultAnnotationListResult`
  Resolves `tag` (case-insensitive, via `vault.tag_index()`) to a list of
  vault-relative paths, then delegates to `read_vault_annotations(..., paths=...)`.
  Returns an empty result if the tag has no documents or those documents have no
  annotations.

### `apps/api/tests/test_annotations.py`

Seven new tests appended to the existing file:

**vault endpoint:**
- `test_vault_annotations_empty_when_none_created`
- `test_vault_annotations_returns_all_annotations`
- `test_vault_annotations_items_have_annotation_fields`

**by-tag endpoint:**
- `test_annotations_by_tag_returns_matching_docs`
- `test_annotations_by_tag_review_returns_two_docs`
- `test_annotations_by_tag_empty_when_tag_has_no_docs`
- `test_annotations_by_tag_empty_when_tagged_doc_has_no_annotations`

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
198 passed in 6.66s
```

## Design decisions

**Walk the sidecars directly** — rather than reading each document and
re-deriving its annotation path, `read_vault_annotations` walks the
`.airead/annotations/` tree. This avoids loading every document's parse tree for
a read-only aggregation query.

**Silent skip on corrupt sidecars** — consistent with the recents/pins pattern;
a corrupt sidecar in one document must not break the vault-wide listing.

**`by-tag` defers to `tag_index()`** — the tag index is already built from
vault fingerprints (LRU-cached) so this adds no extra I/O beyond what the tag
endpoints already do.

**Routes placed before `GET /api/annotations`** — FastAPI matches routes in
registration order; `/api/annotations/vault` must be registered before
`/api/annotations` with its path-param-less signature to avoid FastAPI treating
`vault` as the `path` query param on a missing match.

## Next step

Phase D remains in progress (D-17 memory promotion, D-18 entity index deferred).
Next natural item: FE Phase 7 (operational routes, blocked on BE), or D-17
memory promotion, or cross-cutting E-20 file operations.
