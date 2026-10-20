# Closeout — Board v2 Phase 1: never lose work + git-like history

Date: 2026-10-20
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/board-v2/README.md`

## What changed

**Backend**
- `boards.py`: saves are now
  - **atomic**: temp file + `os.replace`, retried on Windows locks;
  - **revisioned**: sha256 of the file bytes;
  - **conflict-checked**: `base_revision` = "" to create, the last revision to
    update; a stale or duplicate save returns **409**;
  - **size-capped** at 20 MB (**413**).

  PUT returns metadata only. The list is built from the file system (no
  parsing). Missing board / version → **404**.
- New `board_history.py`: one SQLite file per vault at
  `.airead/boards/history.sqlite3`.
  - Storage is content-addressed: each record is stored once, by the sha256 of
    its canonical JSON, gzip'd. A version is a manifest (record id → hash) plus
    the schema.
  - Only the document is versioned; the session/camera is not.
  - Auto checkpoint at most every 10 minutes, on save. Unchanged states are
    deduplicated.
  - Named versions are never pruned. Other versions keep the newest 20 plus
    one per day for 30 days, with mark-and-sweep garbage collection.
  - Restore checkpoints the current state first, so a restore can be undone.
  - Deleting a board deletes its history.
- Routes: `GET/POST /api/boards/{name}/versions`,
  `POST /api/boards/{name}/versions/{id}/restore`.

**Frontend**
- `features/board/useBoardPersistence.ts`:
  - autosave ~1 s after the last *authored* edit (shape, binding, page, asset,
    document; not tldraw's presence record);
  - status: New board / Unsaved / Saving / Saved hh:mm / Changed in another tab
    / Save failed;
  - reopens the last board per vault; "New board";
  - rename = save-as, and an autosaved `untitled …` draft is *moved*, not
    copied;
  - conflict banner (Load theirs / Keep mine);
  - `beforeunload` guard, and a flush when leaving the route;
  - loads run in `mergeRemoteChanges` and clear the undo history.
- `features/board/BoardHistoryMenu.tsx`: history panel with a "Save version",
  the list and Restore.
- `ApiError` carries the HTTP status. Board version clients and
  `qk.boards.versions` were added.
- Self-hosted tldraw assets (`@tldraw/assets@5.5.2`, `getAssetUrlsByImport`),
  with `@tldraw/assets` excluded from Vite `optimizeDeps`: pre-bundling turned
  its `?url` imports into `undefined` and the Board crashed in dev.
- Committed regression checks:
  - `tools/board-canvas-cdp-check.cjs`: cards, render scope, theme, and opening
    a board doesn't write it;
  - `tools/board-persistence-cdp-check.cjs`: autosave, rename-move, round trip,
    conflict, version + restore, no-CDN.

  Both create only throwaway boards and delete them.

## Bug found during verification (fixed)

Opening `research-desk` **rewrote its file**:
- tldraw adds a `user` presence record after a load, and that counted as a
  user edit;
- the save upgraded the stored schema (geo 11→12, plus the docCard sequence);
- no content changed.

Fix: autosave counts only authored record types. The file was restored from
git, and the canvas check now asserts that `research-desk`'s revision is
unchanged after opening it.

## Verification

- pytest: `tests/test_boards.py` 7 passed. The full API suite (earlier this
  session) is 511 passed.
- `pnpm run lint` (line gate + tsc) and `vite build` pass.
- Browser (dev, headless Chromium 1600×1000), all through the real UI:
  - autosave "Saved" ~1 s after drawing;
  - naming the draft moves it (no stray `untitled` file);
  - Reader → Board reopens the board with its shapes;
  - an API-simulated second-tab save shows the conflict banner, and "Keep mine"
    saves;
  - named version "milestone" → edit → Restore gives back the 3 shapes; history
    shows "Before restoring" + "Restored";
  - **0** requests to `cdn.tldraw.com`;
  - only `research-desk` remains afterwards, byte-identical (`4f1f1f6b…`), with
    **0** PUTs to it.

## Not done / next

- The server-side PDF spike was already validated by the independent reviewer
  (Chromium `printToPDF`, mixed page sizes). It moves to Phase 3 with the export
  dialog instead of a throwaway spike here.
- The IndexedDB crash-recovery journal (review addition #1) is not built.
  Autosave + `beforeunload` cover normal exits; a browser crash can lose at most
  ~1 s of edits.
- `history.sqlite3` is created on first real use. Whether `.airead/boards/` (and
  its history DB) should be committed to git is the owner's call; the search
  index DB under `.airead/index/` is currently tracked.
- Next: the Phase 2 spike of `getCustomDisplayValues` ink, then the drawing-board
  feel (paper backgrounds, grid/snap, palette + ink picker, rulers/crosshair).
