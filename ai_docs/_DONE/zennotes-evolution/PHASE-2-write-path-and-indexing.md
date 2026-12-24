# Phase 2 — Write Path + Incremental SQLite Indexing

Status: Closed 2026-06-13 — see `CHECKLIST.md` and the `CLOSEOUT-HANDOFF.md` entry
Size: M (backend-first; small frontend surface)
Depends on: Phase 0
Blocks: Phase 3 (Editor), Phase 4 write commands

The API's first content-write endpoint. This is the gate where the PRD flip
becomes real, so it lands before any editor UI exists.

## CTO decisions

- All writes go through the API, never the frontend filesystem APIs:
  vault-path scoping, index consistency, and vault logging live in one place.
- Optimistic concurrency via expected `mtime` (or content hash): the server
  rejects stale writes with 409; the client owns the conflict UX.
- The SQLite index is updated **incrementally** in the same request — no
  full vault rescan on save (keeps save latency flat on large vaults).

## Steps

1. `POST /api/files/write` in `apps/api/docs_workbench_api/main.py` +
   `file_ops.py`:
   - Body: `path`, `content`, `expected_mtime` (or hash).
   - Reuse the existing vault-escape guards (same checks as
     `/api/files/move|rename|delete`).
   - Markdown/text extensions only; reject view-only formats server-side
     (defense in depth — the UI never offers it either).
   - On mtime mismatch → 409 with current mtime + server content hash so the
     client can offer "reload theirs / keep mine".
   - Append an entry via `vault_log.py`.
2. `search_index.py` — incremental upsert:
   - On successful write, re-parse only that document and upsert its FTS5
     row, tag rows, and link rows inside one transaction.
   - Add a `delete-document` index op for the existing `/api/files/delete`
     path while in here (today's behavior after delete should be checked and
     covered by a test).
3. Annotation anchor handling on write:
   - After save, re-validate anchors for that path; mark orphaned anchors as
     `stale` rather than deleting them (Reader renders stale anchors with a
     distinct affordance later; data is never silently dropped).
4. Regenerate frontend types: `pnpm --dir apps/web typegen:api`.

## Verification

API unit tests (alongside existing API tests):

- Vault-escape attempts rejected (`../`, absolute paths, symlink tricks
  consistent with existing guard tests).
- Write with stale `expected_mtime` → 409; fresh → 200 and file content on
  disk matches.
- After write, `/api/search` finds new text and no longer finds removed text
  (proves incremental upsert).
- Tag added/removed in the edit is reflected in `/api/tags`.
- Write to a `.pdf` path → 4xx.
- Orphaned annotation anchor is flagged stale, not deleted.

`just test` for the suite; `just lint`.

## Risks

- Anchor re-validation is the hard problem of the whole evolution; v1 stance
  (flag stale, never drop) is deliberately conservative. Revisit smarter
  re-anchoring (diff-based) only after real usage data.
- Concurrent external writers (agents editing the vault) are covered at
  save-time only; live watching stays opt-in per the PRD runtime-cost metric.

## Exit criteria

Endpoint + incremental indexing merged with tests green. No UI yet — the
endpoint is exercised by tests and `curl` only. Ledger row added.
