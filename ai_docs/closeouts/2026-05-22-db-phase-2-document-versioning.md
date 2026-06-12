# DB Phase 2 — Document Versioning

Date: 2026-05-22
Phase: DB Phase 2
Status: Complete

## What changed

### `vault.py`
- Added `hashlib` import.
- Added `VaultConflictError(Exception)` — carries `current_version_token`, `current_etag`, `conflict_kind`; mapped to HTTP 409 in the router.
- Added `compute_version_token(path: Path) -> str`: cheap, stat-based token. Computes `sha256(f"{mtime_ns}:{size}:{parser_name}:1")[:16]` where `parser_name` is derived from the file extension (`"markdown"` / `"text"` / `"default"`). Does not read file bytes.
- `Vault.read()` now includes `version_token` in `ReadResult`.

### `models.py`
- `ReadResult`: added `version_token: str = ""`
- `Annotation`: added `document_version: str = ""`
- `AnnotationListResult`: added `version_token: str = ""`
- `AnnotationCreateRequest`: added `document_version: str | None = None`
- `AnnotationUpdateRequest`: added `document_version: str | None = None`
- `Bookmark`: added `document_version: str = ""`
- `BookmarkListResult`: added `version_token: str = ""`
- `BookmarkCreateRequest`: added `document_version: str | None = None`
- `BookmarkUpdateRequest`: added `document_version: str | None = None`

All new fields have defaults so existing callers without `version_token` continue to work.

### `annotations.py` and `bookmarks.py`
- `empty_*_data`: includes `version_token` in the returned dict.
- `read_*_data`: after loading an existing JSON file, injects `version_token = compute_version_token(source)` and lazy-stamps any annotation/bookmark records missing `document_version` — in memory only, no file write on GET.
- `*_result`: passes `version_token` through to the list result model.
- `write_*_data`: stamps `version_token` into the JSON payload before writing.
- `create_*`: validates `request.document_version` if provided; raises `VaultConflictError` on mismatch; stamps new record with current token.
- `patch_*`: validates `request.document_version` if provided; re-stamps updated record.
- `delete_*`: accepts `document_version: str | None = None`; validates if provided.

### `main.py`
- Imports `VaultConflictError`.
- `conflict_error(exc)` helper → `HTTPException(409, detail={current_version_token, current_etag, conflict_kind})`.
- `annotation_delete` and `bookmark_delete` routes: added `document_version: str | None = Query(default=None)` parameter.
- All six annotation/bookmark mutation routes now catch `VaultConflictError` before `VaultError`.

### `tests/test_version_token.py` (new, 14 tests)
- `compute_version_token` produces a 16-char hex token that changes on size change.
- `GET /api/read` response includes `version_token`.
- `GET /api/annotations` and `GET /api/bookmarks` include `version_token`.
- Create with correct token stamps `document_version` on the annotation record.
- Create/patch/delete with stale token → 409 with structured `conflict_kind` body.
- Create/patch/delete without token → 200 (no-check pass-through).
- Full annotation lifecycle with correct tokens succeeds end-to-end.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
122 passed in 3.93s
```

## Design decisions

**Token transport**: `document_version` as optional body field for POST/PATCH, optional query param for DELETE. HTTP-idiomatic alternative would be `If-Match` header, but body/query keeps validation in the business logic layer consistent with the existing pattern. Noted for FE integration: send `document_version` in the request body on create/patch, as a query param on delete.

**Optional-when-absent, strict-when-present**: No token → pass. Wrong token → 409. This allows existing clients (and FE before Phase 8 ships) to continue without token and FE Phase 8 can opt in when ready.

**Parser name/version**: Hardcoded from extension and `parser_version="1"`. When parsers gain version metadata, `compute_version_token` should receive `parser_name` and `parser_version` from the parser result rather than deriving from extension. Token will change when parser version changes — intentional, since parsed output may differ.

**Lazy back-stamp**: Existing JSON sidecar records missing `document_version` get the current token injected in-memory on read. Persisted on next write. No background migration needed.

**`doc_sha` preserved**: Full-content SHA256 still written to JSON sidecars and returned in list results. Serves as integrity field; `version_token` is the conflict gate. They are complementary.

**`current_etag` in 409 body**: Set to `current_version_token` for now (the reader-resource ETag from `reader_resource_etag()` covers both source and sidecar; the version token is source-only). FE Phase 8 can use `current_version_token` to refresh. If the richer ETag is needed, thread the resource type through `VaultConflictError`.

## Next step

DB Phase 3 — Optional Postgres + pgvector mirror (gated: Phase 1 and Phase 2 must ship first, and SQLite must be the documented bottleneck).
