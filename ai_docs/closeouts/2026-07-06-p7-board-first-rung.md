# Closeout — Visual Source Board (P7) first rung: tldraw canvas + sidecar persistence

- **Date / status:** 2026-07-06 · shipped (first rung)
- **Scope:** Resolved the last open `[DECIDE]` before the Board (canvas SDK =
  **tldraw**, the NEXT.md-recommended pick; v5.2.2, React 19-compatible) and
  shipped the Board's first rung: a standalone `/board` route (bare page like
  `/indexing`, outside the workspace shell) with a full-bleed tldraw canvas,
  search-to-add doc cards, and save/load to `.airead/boards/<name>.json`.
  - BE: `boards.py` (list/get/save/delete, one JSON file per board, schema
    `airead.board.v1`, snapshot stored opaquely — the BE never interprets it),
    `BoardMeta`/`BoardDoc`/`BoardSaveRequest`/`BoardListResult` models,
    `GET/PUT/DELETE /api/boards[...]` in `main.py`.
  - FE: `BoardRoute.tsx` — header (board name, Save, Load select, "Add
    source…" vault-search box) over `<Tldraw>`; adding a source creates a
    built-in note shape carrying `meta.path` (seam for a future "open in
    Reader"); arrows/groups/etc. are tldraw built-ins. `listBoards/getBoard/
    saveBoard` in `api.ts`; `qk.boards.list`; route registered in `router.tsx`
    and added to `STANDALONE_PREFIXES`.
- **Changed files:** `apps/api/docs_workbench_api/{boards.py,models.py,main.py}`,
  `apps/api/tests/test_boards.py` (new, 3 tests),
  `apps/web/src/routes/{BoardRoute.tsx,router.tsx}`,
  `apps/web/src/app/AppProviders.tsx`, `apps/web/src/lib/{api.ts,queryKeys.ts}`,
  `apps/web/src/lib/generated/api-types.ts` (regenerated offline),
  `apps/web/package.json` (+ tldraw ^5.2.2).
- **Verification:** 507 API tests green (`uv run pytest`); `tsc` + line-lint
  green; e2e in-browser (headless chromium, ai_docs vault): search-to-add two
  doc cards → draw a bound arrow → Save → sidecar at
  `ai_docs/.airead/boards/research-desk.json` holds 2 note shapes with
  `meta.path` + 1 arrow with 2 bindings → full page reload → Load restores the
  layout exactly. Screenshots: `apps/web/playwright/p7-board-*.png`.
- **Source of truth:** `NEXT.md` (Board section), `DECISIONS.md` 2026-07-06
  (tldraw pick), this closeout.
- **Remaining risk / next rungs:** tldraw shows a "Made with tldraw" watermark
  without a license key (free 100-day trial exists; fine for local-first use,
  revisit before any distribution). Deferred: custom card shapes (title +
  snippet instead of a note), double-click card → open in Reader (meta.path is
  already there), left sources rail, Assistant Console with previewed board
  ops, nav entry (reachable via `/board` URL only, same as `/indexing`),
  delete/rename board UI (DELETE API exists). The demo sidecar in the real
  vault is harmless and can be deleted from the Board page later.
