# Closeout — BE/DB Phase 1.1 Document Identity Read Model

Date: 2026-06-19
Workstream: `ai_docs/_ONGOING/upgrade-plan` — BE/DB foundation track, Phase 1.1.
Depends on: Phase 0 complete (P0.1/P0.2/P0.3, ADR-011 Accepted).

## Goal

Give FE Phase 7 a stable document ID + a minimal detail read model so it can
route to `/documents/$id` without the body fetch. No optimistic mutation guard
yet (`version_token` is informational here).

## What changed (server-only, additive)

- **`vault_tokens.py`** — `document_id_for(vault_id, rel_path)` and
  `document_from_id(id) -> (Vault, vault_id, rel_path)`. The id is
  `base64url(JSON{v, p})` with **no new secret**: the embedded `vault_id` is
  already HMAC-signed (root can't be forged) and `Vault.safe_path` rejects any
  path that escapes the vault, so the path needs no separate signature. Reuses
  the existing `b64encode`/`b64decode`/`vault_from_id` primitives.
- **`models.py`** — `DocumentDetail` = `id` + `vault_id` + `version_token` +
  `size` + embedded `DocumentSummary` (no field duplication / drift).
- **`vault.py`** — `Vault.document_detail(rel_path)` returns
  `(summary, version_token, size)` from one stat (TOCTOU-guarded like `read()`).
- **`main.py`** — `build_document_detail()` helper + two routes:
  - `GET /api/documents?path=&vault_id=` — detail by path; returns the stable
    `id` so the FE mints `/documents/$id` links from a scan list it already holds.
  - `GET /api/documents/{id}` — detail by stable id; self-contained, takes no
    `vault_id` query param.

## Verification

- New `apps/api/tests/test_document_identity.py` (14 tests): id round-trip,
  stability, malformed / non-object / tampered-vault_id rejection, both routes,
  missing file, delete-then-stale, path-traversal rejection, malformed-id → 400.
- Full suite: **453 passed** (was 439; +14). No existing route touched; reader
  behavior unchanged.

## Decisions / notes

- All `VaultError`s map to **400** via the existing `vault_error` helper —
  including missing/stale file — to match `/api/read` and the rest of the app.
  Did not introduce a 404 path (would need fragile string-matching on the error
  to distinguish not-found from malformed; not worth it for one status).
- The id is opaque-ish but **not** a secret — it embeds the (already-signed)
  vault_id. Same handling note as vault ids: keep out of shared/durable logs.

## Handoff / next

Phase 1.2 — indexing status read model (`/indexing`): indexed count, last build
time, current fingerprint, whether Search-4 is durable. Then 1.3 health/readiness
(largely present — confirm `/api/health` + `/api/ready` and the preview API
routing gate). FE Phase 7 reopens once 1.1+1.2 read models exist.
