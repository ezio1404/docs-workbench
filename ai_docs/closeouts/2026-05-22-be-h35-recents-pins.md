# BE H-35 — Recent / Pinned Files

Date: 2026-05-22
Phase: H-35
Status: Complete

## What changed

### `apps/api/docs_workbench_api/recents.py` (new)

Full implementation of recents and pins persistence:

- `RECENTS_MAX = 50` — maximum recent entries stored per vault.
- Recents sidecar: `<vault>/.airead/recents.json` → `{"recents": [{path, ts}, ...]}`.
- Pins sidecar: `<vault>/.airead/pins.json` → `{"pins": [path, ...]}`.
- `record_recent(vault, rel_path)` — inserts at front, deduplicates, caps at 50.
- `read_recents(vault, limit=20)` — returns newest-first slice.
- `read_pins(vault)` → `list[str]`.
- `add_pin(vault, rel_path)` — idempotent; appends if not present.
- `remove_pin(vault, rel_path)` — safe no-op if not present.

All load helpers silently swallow `OSError` and `json.JSONDecodeError` and
return empty defaults so a missing or corrupt sidecar never breaks the read
path.

### `apps/api/docs_workbench_api/models.py`

New models:
- `RecentEntry(path: str, ts: float)`
- `RecentsResult(entries: list[RecentEntry])`
- `PinRequest(path: str)` — request body for POST /api/pins.
- `PinsResult(pins: list[str])`

### `apps/api/docs_workbench_api/main.py`

- Import `RECENTS_MAX`, `add_pin`, `read_pins`, `read_recents`, `record_recent`,
  `remove_pin` from `.recents`.
- `GET /api/read` handler now calls `record_recent(vault, path)` after a
  successful read. Wrapped in `try/except OSError` so a filesystem write failure
  never breaks the read response.
- New routes:
  - `GET /api/recents?vault_id=&limit=20` → `RecentsResult`
  - `GET /api/pins?vault_id=` → `PinsResult`
  - `POST /api/pins?vault_id=` body `{path}` → `PinsResult`
  - `DELETE /api/pins?path=...&vault_id=...` → `PinsResult`

### `apps/api/tests/test_recents_pins.py` (new, 19 tests)

Unit tests for `record_recent`, `read_recents`, `add_pin`, `remove_pin`,
`read_pins`: record-and-read, move-to-front, limit, cap-at-max, idempotency,
safe removal.

Integration tests: `GET /api/read` side-effect records recent; recents empty
before any read; `limit` param; pins CRUD full lifecycle.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
175 passed in 5.74s
```

## Design decisions

**Sidecar location** — `.airead/recents.json` and `.airead/pins.json` at the
vault root. Consistent with annotations, bookmarks, and search index placement.

**Silently ignore OSError on record_recent** — recording a recent is a best-effort
side-effect; if the `.airead/` dir is on a read-only filesystem the read should
still succeed.

**DELETE /api/pins uses query param** — vault-relative paths contain forward
slashes. Using `path` as a path segment would require URL encoding. Query param
is consistent with `/api/read`, `/api/backlinks`, etc.

**Pins order = insertion order** — pins are stored in the order they were added.
The FE can display them in any order it chooses.

## Next step

All lightweight H-series items are now shipped (H-31 backlinks, H-33 tags,
H-35 recents/pins). Remaining H items (H-30 version-aware compare, H-32 git
history, H-34 share-bundle) depend on heavier infrastructure or user direction.
