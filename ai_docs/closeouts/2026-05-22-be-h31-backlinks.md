# BE H-31 — Wiki-link / Backlink Graph

Date: 2026-05-22
Phase: H-31
Status: Complete

## What changed

### `apps/api/docs_workbench_api/file_parsers/markdown.py`

New function `extract_wikilink_targets(content: str) -> list[str]`:
- Iterates unfenced lines (reuses `iter_unfenced_lines` to skip code blocks).
- Applies `WIKILINK_RE` to find `[[target]]` patterns.
- Skips embedded files (`![[image.png]]`).
- Strips alias suffix (`[[Target|Alias]]` → `"Target"`).
- Strips heading anchor (`[[Target#Heading]]` → `"Target"`).
- Returns deduplicated list in order of first appearance.

### `apps/api/docs_workbench_api/file_parsers/__init__.py`

Exported `extract_wikilink_targets` in the import and `__all__`.

### `apps/api/docs_workbench_api/vault.py`

New `Vault` methods:

- `Vault.resolve_wikilink(link_target, *, from_path=None) -> str | None`
  — Obsidian shortest-unique-path resolution:
  1. Strip extension from target (handles `[[note.md]]` and `[[note]]` equally).
  2. Case-insensitive stem match against all text documents.
  3. If `from_path` provided, prefer a match in the same directory.
  4. Tie-break by fewest path components then alphabetically.
  5. Returns `None` if no match.

- `Vault.backlink_index() -> dict[str, list[str]]`
  — Builds a reverse link map:
  1. Parse all text documents via `parse_document_cached` (LRU cached).
  2. For each outgoing `[[link]]`, resolve it to a vault path.
  3. Accumulate source paths under the resolved target.
  4. Sort each backlink list.

### `apps/api/docs_workbench_api/models.py`

New models:
- `BacklinkResult(path: str, backlinks: list[str])`
- `LinkResolveResult(link: str, resolved: str | None)`

### `apps/api/docs_workbench_api/main.py`

New routes:
- `GET /api/backlinks?path=...&vault_id=...` → `BacklinkResult`
  — Returns all documents that contain a `[[link]]` resolving to `path`.
  — Returns empty list for unknown or unlinked paths (no 404).
- `GET /api/links/resolve?link=...&vault_id=...&from_path=...` → `LinkResolveResult`
  — Resolves a wiki-link target to a vault-relative path.
  — `resolved: null` if no match.

### `apps/api/tests/test_backlinks.py` (new, 18 tests)

Unit tests for `extract_wikilink_targets`: simple, alias, heading anchor, embedded
image, deduplication, fenced-block skipping, empty content.

Integration tests:
- `/api/links/resolve`: simple, case-insensitive, unknown link → null, `.md`
  extension in link target, `from_path` same-folder preference.
- `/api/backlinks`: incoming links, multiple sources, orphan → empty, unknown
  path → empty, results sorted.

## Acceptance evidence

```
$ .venv/bin/pytest apps/api/tests/ -x --tb=short -q
156 passed in 4.99s
```

## Design decisions

**Path query param for backlinks** (not `/{path}`): vault-relative paths contain
forward slashes. Using a query param avoids encoding issues and matches the
existing pattern for `/api/read`, `/api/annotations`, `/api/bookmarks`.

**No 404 for unknown backlink target**: an unlinked or nonexistent path returns
`{backlinks: []}`. The FE can use this to show "0 backlinks" without special
casing.

**Shortest-unique-path, not vault-wide unique**: Obsidian's spec says prefer the
same-folder match, then shortest path. This is the Obsidian default behavior.
Global-unique resolution (always shortest regardless of folder) was not
implemented — it would require sorting all candidates globally, which can return
surprising results in deep vault trees.

**Only `.md` and `.txt` in backlink index**: view-only formats (PDF, DOCX) don't
have wiki-link syntax; including them would add overhead with no benefit.

## Next step

H-35 (recent/pinned files) is the remaining lightweight H-series item.
