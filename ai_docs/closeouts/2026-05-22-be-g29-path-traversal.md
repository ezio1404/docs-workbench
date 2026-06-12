# BE G-29 — Path-Traversal Regression Suite

Date: 2026-05-22
Phase: G-29
Status: Complete

## What changed

### Bug fix: `vault.safe_path` — null-byte handling

**Before:** paths containing `\x00` caused Python's `os.path.realpath` to raise
`ValueError` (not `VaultError`). This would have surfaced as a 500 instead of
a 400 at any endpoint calling `safe_path`.

**After:** `safe_path` now explicitly checks for null bytes before calling
`.resolve()` and raises `VaultError("Path contains null bytes")`. A surrounding
`try/except (ValueError, OSError)` on the `.resolve()` call catches any
remaining platform-level path errors and converts them to `VaultError`.

### Bug fix: `file_ops._safe_write_path` — null-byte handling

Same fix applied to `_safe_write_path` (the boundary for move/rename
destinations): explicit null-byte check + `try/except (ValueError, OSError)` on
`.resolve()`.

### `apps/api/tests/test_path_traversal.py` (new, 56 tests)

Comprehensive parametrized coverage of both boundaries (`vault.safe_path` and
`file_ops._safe_write_path`) plus API-level smoke tests.

**`vault.safe_path` — traversal vectors rejected (14 paths tested):**
- Classic `..` traversal: `../outside.md`, `../../etc/passwd`,
  `reads/../../../etc/passwd`, `reads/../../outside.md`
- Leading slash / absolute: `/etc/passwd`, `//etc/passwd`
- Windows mixed separators: `reads\\..\\..\\outside.md`, `..\\outside.md`
- URL-encoded dot-dot: `%2e%2e/outside.md`,
  `reads/%2e%2e/../../etc/passwd`
- Null bytes: `reads/alpha\x00.md`, `reads/alpha.md\x00`
- Trailing slash tricks: `..//outside.md`

**`.airead` sidecar paths rejected (7 paths):** memory, annotations, bookmarks,
search index, recents, pins, and `.airead/../reads/alpha.md`.

**Blank paths rejected (4 variants):** `""`, `"   "`, `"\t"`, `"\n"`.

**Symlink escape tests (2 tests):** file symlink and directory symlink pointing
outside vault root. Both raise `VaultError` because `.resolve()` follows
symlinks and `relative_to(vault.root)` then fails.

**Valid paths still accepted (3 tests):** simple relative, nested, and leading-
slash-normalised paths.

**`_safe_write_path` traversal vectors (4 paths):** `..` traversal, Windows
separators, null byte. Note: `/etc/passwd` is explicitly NOT a traversal vector
here — `lstrip("/")` normalises it to `etc/passwd` (inside the vault). This
behaviour is documented in the test comment.

**`_safe_write_path` airead rejection (2 paths):** cache and memory sidecars.

**`_safe_write_path` valid path test:** nonexistent destination is accepted
without error.

**API-level endpoint smoke tests:**
- `GET /api/read` — 4 bad paths → 400
- `GET /api/annotations` — 3 bad paths → 400
- `GET /api/bookmarks` — 3 bad paths → 400
- `POST /api/files/move` — 4 (source, dest) pairs → 400
- `POST /api/files/delete` — 3 bad paths → 400
- `GET /api/git/history` — 3 bad paths → 200 (empty) or 400; no 500, no escape

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
277 passed in 9.00s
```

## Findings

**Null-byte paths were not wrapped:** both `safe_path` and `_safe_write_path`
propagated raw `ValueError` from the OS. Fixed in this phase.

**Leading-slash normalisation is intentional:** `safe_path("/etc/passwd")` and
`_safe_write_path("/etc/passwd")` normalise to `vault_root/etc/passwd` via
`lstrip("/")`. This means they never escape to the real `/etc/passwd`. The test
suite documents this explicitly rather than treating it as a traversal vector.

**`hypothesis` not installed:** fuzz tests using the `hypothesis` library would
require the `[dev]` optional extra (`uv pip install -e 'apps/api[dev]'`). The
parametrized tests above cover the canonical bypass patterns from OWASP and
CVE history. Hypothesis can be added later as a CI matrix slot.

## Next step

Phase G-27 (per-vault sandbox token enforcement on every path-touching endpoint)
is the next security item. Alternatively, Phase H-30 (version-aware compare) or
FE Phase 7.
