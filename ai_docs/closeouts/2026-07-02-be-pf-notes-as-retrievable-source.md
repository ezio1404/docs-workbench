# Closeout — Notes as a retrievable source (P-f)

Date: 2026-07-02
Workstream: NEXT.md page-value spine — P-f (D10, "agreed"). Deps P-a (retrieve +
Citation) and D-16/D-17 (annotation graph + memory) were all already done, so
this was unblocked. Follows P-e (which made anchored notes the study-desk store).

## What shipped

`POST /api/retrieve` now grounds Ask on the user's own marginalia. Annotations
live in `.airead` sidecars, **not** the FTS index, so `retrieve.py` scans them
directly for the request scope and merges matches as `engine="note"` citations.

- Reuses the D-16 `read_vault_annotations(vault, paths=…)` reader (no new storage,
  no indexer hook). Scope maps: document → `[scope_path]`, saved-set →
  `request.paths`, folder/vault → read all then filter (folder = exact parent, to
  match FTS `scope_folder` semantics).
- Match = token-AND substring over `comment + selected_text + heading_title`
  (lowercased). No FTS for sidecars; this is the dependency-free equivalent.
- Note citations get `engine="note"` + a fixed `score=250` — the heading band, so
  a note the user wrote about the query term surfaces above plain body hits but
  below title matches. Merge = `sorted(fts + notes, -score)[:top_k]`, then re-rank
  1..N. **No matching notes → byte-identical FTS behaviour** (so the pre-existing
  4 retrieve tests are untouched).
- `line=1` placeholder (annotations are offset-anchored, not line-anchored; the
  Reader jump uses `heading_slug`). No schema change — `engine` already existed on
  `Citation`, so no api-types regen and notes flow into the existing Ask Sources
  panel + grounding automatically.

FE polish: `AskSourcesPanel` badges `engine==="note"` citations with a **NOTE**
chip + `StickyNote` icon and shows "your note" instead of the meaningless
"line 1".

## Files

- `apps/api/docs_workbench_api/retrieve.py` — `_note_citations()` + merge in
  `retrieve()`; imports `read_vault_annotations`, `source_for`.
- `apps/api/tests/test_retrieve.py` — +3 tests (inclusion via a term absent from
  all content; note out-ranks body-level FTS hits; folder-scope isolation).
- `apps/web/src/components/AskSourcesPanel.tsx` — NOTE badge + "your note" meta.

## Verification

- `.venv` pytest: `test_retrieve.py` 7/7; full API suite **496 passed, 2 skipped**
  (was 493 → +3), no regressions.
- `tsc --noEmit` exit 0; `pnpm run lint:lines` green.
- In-browser (real dev servers, `ai_docs` vault): created an annotation whose
  comment contained a term ("flibberjab") absent from all doc content →
  `POST /api/retrieve {query:"flibberjab"}` returned exactly one citation,
  `engine:"note"`, `score:250`, snippet = the comment. Ask page Sources panel
  rendered it with the **NOTE** badge + "your note" + a working "Use 1 as context"
  grounding button. Test note deleted afterward (`GET` → 0 remaining).
  Screenshot: `apps/web/playwright/pf-ask-note-as-source.png`.

## Out of scope / deferred

- **`ponytail:` linear sidecar scan per retrieve** — fine while annotations are
  few; promote to an FTS-indexed lane (hook annotation create/update/delete into
  the indexer) only if a real vault's note volume makes the scan drag.
- Bookmarks are not indexed — notes = annotations (Decision 2A); bookmark `message`
  is a label, not a note. Add if a use case appears.
- Per-note relevance weighting (fixed score 250 today) — add token-hit weighting
  only if notes prove mis-ranked against real FTS hits.
- Memory-promoted chats (D-17 `.chat.md`) as a source — separate follow-up; this
  slice covers annotations, the P-e study-desk note store.
