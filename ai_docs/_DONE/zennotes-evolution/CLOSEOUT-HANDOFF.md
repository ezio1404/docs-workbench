# ZenNotes Evolution — Closeouts & Handoffs (single file)

One entry per **completed** phase (Phase 5 gets two: Stage A and Stage B).
This is deliberately a single accumulating file — do not create per-phase
closeout files for this plan. Newest entry at the top, below the template.

When a phase completes:

1. Copy the template, fill it in, insert it above older entries.
2. Check the phase's **Closeout** box in `CHECKLIST.md`.
3. Update the status table in `README.md`.
4. Mirror a milestone row into `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`
   per the AI documentation policy.

---

## Entry template

```markdown
## Phase N — <name> · CLOSED <YYYY-MM-DD>

**Summary:** 2–4 sentences: what shipped, in one breath.

**Delivered**
- Key artifacts (files/endpoints/commands) with paths and commit/PR refs.

**Verification**
- What was run (`just test`, lint, browser checklist items) and the result.
- Anything skipped, and why.

**Deviations from plan**
- Where reality diverged from the PHASE-N doc, and why. "None" is fine.

**Handoff — for whoever picks up the next phase**
- State the next phase can rely on (flags, endpoints, invariants now true).
- Known gaps / deferred items, each with where it's tracked (BACKLOG/TODO).
- Watch-outs discovered during this phase.
```

---

## Phase 5 Stage A — Electron dev shell · CLOSED 2026-06-13

**Summary:** "Docs Workbench as an app icon" landed as a dev shell. A new
`apps/desktop/` Electron app owns the backend lifecycle (spawns `uvicorn` on a
random free port, gates the window on `/api/health`, kills the child on every
exit path, offers relaunch on crash), serves the renderer from the Vite dev
server with a preload-injected absolute API base URL, swaps in a native folder
picker, persists window state, registers the `docsworkbench://` deep-link stub,
and generates native menu accelerators from the Phase 1 keyboard registry. The
browser flow is completely unchanged — every shell hook is behind a runtime
`window.__DOCS_WORKBENCH__` bridge that is `undefined` in the browser. A headless
WSLg self-test verified the whole boot loop end-to-end.

**Delivered**
- `apps/desktop/main.cjs` — single-instance lock; `findFreePort` → `startApi`
  (`uv run uvicorn docs_workbench_api.main:app`, cwd `apps/api`) → `waitForHealth`
  (poll `/api/health` for `{status:"ok"}`, 45s budget) → `createWindow`; child
  killed (SIGTERM→SIGKILL) on `before-quit`/`will-quit`/`window-all-closed`/
  `SIGINT`/`SIGTERM`/`process exit`; `onApiExit` shows a Relaunch/Quit dialog on
  unexpected backend death and restarts on the same port + reloads the window.
  Window bounds + maximized persisted to `userData/window-state.json`. Native
  menu (roles + a "Shortcuts" submenu) rebuilt from registry bindings pushed by
  the renderer; `keysToAccelerator` converts `mod+k`→`CmdOrCtrl+K` and skips bare
  vim keys so they can't hijack typing. `docsworkbench://` registered via
  `setAsDefaultProtocolClient` with `open-url`/`second-instance` stub handlers.
  `ipcMain.handle("dialog:pickFolder")` → `dialog.showOpenDialog({openDirectory})`.
  Guarded `DW_DESKTOP_SELFTEST` mode (in-page health fetch + screenshot + quit)
  for headless verification.
- `apps/desktop/preload.cjs` — sandboxed/contextIsolated bridge exposing
  `window.__DOCS_WORKBENCH__ = { desktop, apiBaseUrl, pickFolder, registerShortcuts,
  onMenuCommand }`. `apiBaseUrl` arrives via the window's `additionalArguments`
  (`--dw-api-base=`), so the sandboxed preload reads it from `process.argv`.
- `apps/desktop/package.json` — `start` (`electron .`) + `probe:wslg`
  (`electron probe.cjs --no-sandbox`); the item-1 WSLg probe preserved as
  `probe.cjs`/`probe.html`.
- Web (all additive, browser-safe fallbacks): `lib/desktop.ts` (typed bridge +
  `getDesktopBridge()`); `lib/openapiClient.ts` resolves the base per call from
  the bridge, else the build-time `VITE_API_BASE_URL` (covers JSON, assets,
  files, and streaming — every API URL flows through `openApiUrl`);
  `lib/api.ts::pickFolder` prefers the native bridge, else the server picker;
  `features/keyboard/useDesktopMenuBridge.ts` ships `{id,keys,description}` to
  main and routes menu clicks back to the matching binding handler, wired in via
  `useAppShortcuts.ts`.
- `justfile`: `desktop` (Vite dev + Electron, trap-kills Vite on exit) and
  `desktop-build` (renderer bundle). `docs/3-dev/setup-guide.md`: new
  "Desktop shell" subsection.

**Verification**
- `pnpm --dir apps/web lint` (line caps + `tsc --noEmit`) green; `pnpm smoke`
  (3 prefetch/seam policy checks + vite build) green — the bridge is invisible
  to the browser build.
- Headless WSLg self-test (`DW_DESKTOP_SELFTEST=1 electron apps/desktop
  --no-sandbox`, with a manual uvicorn already holding `:8787`): backend spawned
  on random port **40155** (port-collision requirement met), `backend healthy on
  http://127.0.0.1:40155` before the window showed, renderer loaded from the
  `:5173` dev server, `GET /api/paths → 200` against the shell's backend, in-page
  `fetch(apiBaseUrl + "/api/health")` returned `{httpOk:true,status:"ok"}`
  (proves the injected base + cross-origin CORS from the dev-server page), the
  real app rendered in a native window (screenshot 1280×833), exit 0, and **no
  orphan uvicorn** remained (only the pre-existing `:8787` backend). Window-state
  file written with bounds + `maximized`.
- API suite **not** re-run: zero Python changed this stage (all shell + web).

**Deviations from plan**
- **Stage A renderer source = the Vite dev server**, not packaged built files.
  This is a true "dev shell" and keeps the preload base-injection mechanism fully
  exercised with zero CORS changes (`:5173` is already an allowed origin).
  Loading packaged built files (custom protocol) moves to **Stage B** with
  electron-builder — it belongs with packaging, which the phase already splits
  out. The plan's "API base URL injected via preload" is honored; the renderer
  talks straight to the shell's random API port.
- **Menu single-source via renderer→main push.** The keyboard registry lives in
  the renderer (TS) and main is a separate CJS context, so rather than duplicate
  the binding list, the renderer pushes it over IPC and main builds the menu from
  it — the registry stays the one source of truth (matches the Phase 1 handoff
  note). Bare-key bindings deliberately get no accelerator.
- **`--no-sandbox` for the WSLg dev self-test.** `webPreferences.sandbox` is
  `true`, but the chrome-sandbox setuid-root requirement under WSLg means dev
  launches pass `--no-sandbox` (same caveat the probe documented). Runtime
  sandboxing was therefore not exercised here; production sandbox wiring remains
  a Stage A deferral.
- **No CI update.** `.github/workflows/` has no workflow to extend; the
  repo-hygiene "stack change → justfile + CI + setup docs together" rule was
  satisfied by the justfile + setup-guide updates.

**Handoff — for whoever picks up Stage B (or finishes Stage A GUI verification)**
- The renderer reaches the API only through `openApiUrl`/`getDesktopBridge` — to
  load packaged built files in Stage B, register a privileged standard scheme
  (e.g. `dwapp://`) serving `apps/web/dist`, keep injecting `apiBaseUrl`, and add
  that scheme's origin to `DOCS_WORKBENCH_CORS_ORIGINS` when spawning uvicorn
  (the main process can pass the env). Same-origin (API serving the SPA) was
  considered and rejected to keep the API pure, per ADR-006.
- `DW_DEV_SERVER_URL` overrides the renderer origin; `DW_DESKTOP_SELFTEST=1` +
  `DW_SHOT` give a scriptable boot check. Relaunch reuses the same API port.
- **Deferred GUI verification** (tracked here, no BACKLOG row yet): native vault
  pick dialog, full read/search/compare/ask against a real vault, second-launch-
  focuses-first, and the relaunch-on-crash modal. The code paths exist and the
  non-GUI half is verified; exercise them on a desktop session before Stage B.
- **Deferred Stage A polish:** real renderer sandbox (chrome-sandbox setuid) so
  dev/prod launches drop `--no-sandbox`. `docsworkbench://` is a focus+log stub —
  Phase 4's `dw edit <path>` is the intended first consumer (parse the URL → open
  the editor tab for that path).
- Electron binary fetch depends on the `onlyBuiltDependencies: [electron]`
  allowlist in `pnpm-workspace.yaml` (pnpm 10); confirm on a fresh clone.

## Phase 4 — ripgrep backend + `dw` CLI · CLOSED 2026-06-13

**Summary:** Two additive surfaces shipped. (1) An exact/regex *line* search
mode: `GET /api/search?mode=exact|regex` shells out to `rg --json`, mapped onto
the existing `SearchResultPage` shape, with a Ranked|Exact|Regex chip in the
Search workspace. (2) The `dw` CLI (`apps/cli/`), a dependency-free, API-only,
pipe-friendly surface over the vault that is also the substrate for future
synthesis/canvas work. FTS5 stays the ranked default; the rg backend is opt-in
and degrades to 501 when `rg` is absent.

**Delivered**
- `apps/api/docs_workbench_api/rg_search.py`: `rg_search(...)` →
  `SearchResultPage`. Shells `rg --json --no-ignore --hidden` with `-g` globs
  that re-declare the scanner's ignore rules (`IGNORED_SCAN_DIR_NAMES` +
  `.airead` + `*.egg-info`) and restrict to `TEXT_DOC_EXTENSIONS` — rg's own
  `.gitignore` handling is disabled so the two backends can't drift in scope.
  Streaming `Popen` parse with a 2s deadline + 500-match cap, then terminates
  the child. rg byte offsets → char offsets for `SearchHighlight`. `RgUnavailable`
  when `rg` is missing.
- `apps/api/docs_workbench_api/main.py`: `/api/search` gained
  `mode=fts|exact|regex` (`fts` default → existing FTS path); `exact`/`regex` →
  `rg_search`, `RgUnavailable` → **501**. `/api/health` now also returns
  `regex_search: available|unavailable` so the UI can probe.
- `apps/cli/` — new package `docs_workbench_cli` + `dw` console script
  (`pyproject.toml`), **stdlib-only** (`urllib`) so it installs with no wheels.
  `client.py` (pluggable `Transport`; default urllib, `ConnectionFailed`/`ApiError`),
  `__main__.py` (argparse subcommands). Vault resolved per-invocation via
  `POST /api/scan` from `--vault`/`DOCS_WORKBENCH_VAULT` (default cwd);
  `DOCS_WORKBENCH_API_URL` default `http://127.0.0.1:8787`.
  Commands: `list [path]`, `read <path>`, `search <q> [--regex|--exact]`,
  `tags [tag]`, `backlinks <path>`, `append <path>` (stdin → mtime-checked
  read-modify-write through `/api/files/write`). Global `--json`.
- `apps/cli/README.md`: API-only invariant, config env vars, command table,
  exit-code table (0/1/2/3/4), `--json` envelope shapes, `uv tool install` steps.
- Frontend: `searchMode` ("fts"|"exact"|"regex") threaded through
  `lib/api.ts` (`SearchDocsOptions.mode`, only sent when non-fts) →
  `SearchProvider` (state/action/setter, in queryKey filters) →
  `searchHelpers.SearchRunOptions` → `useSearchInteractions`
  (`handleSearchModeChange`) → `useAppShellController` →
  `SearchWorkspace.tsx` (Ranked|Exact|Regex segmented toggle; match-kind select
  disabled for rg modes since rg only does body matches).
- Tests: `apps/api/tests/test_rg_search.py` (8) + `apps/cli/tests/test_cli.py`
  (10). Root `pyproject.toml` pytest `pythonpath` gained `apps/cli`.
- Regenerated `apps/web/src/lib/generated/api-types.ts` (search `mode` param +
  health field).

**Verification**
- API + CLI pytest: **408 passed** (388 prior + 8 rg + 10 cli; +2 reconciled).
  rg tests skip cleanly if `rg` is absent (`skipif`); the 501 + health tests run
  regardless.
- `pnpm --dir apps/web lint` (line caps + `tsc --noEmit`) green; `pnpm smoke`
  (vite build) green.
- Manual end-to-end against a live uvicorn (temp vault): `dw list`, `dw search
  "^TODO" --regex --json` (line-accurate: alpha.md line 3), `dw tags`, `dw
  backlinks`, `dw append` (52-byte RMW) → the appended text re-surfaced
  immediately via `dw search --exact` (proving the API-only write keeps the
  index consistent). Server-down (dead port) → exit **3** with the
  "Start the workbench" message.
- Follow-up discussion doc written:
  `ai_docs/discussions/2026-06-13-dw-cli-synthesis-and-ideas-canvas.md`.

**Deviations from plan**
- The phase doc's manual example uses `jq '.results[].path'`; the actual API
  envelope key is **`items`** (`SearchResultPage.items`), so the real one-liner
  is `dw search TODO --json | jq '.items[].path'`. README documents `items`.
- Added a third search mode (`exact`, `--fixed-strings`) beyond the doc's
  `regex`, because the frontend chip is labeled "Exact/Regex" — exact = literal
  ripgrep, regex = pattern. `fts` stays the default.
- `/api/health` gained a `regex_search` capability field (not in the doc) as the
  concrete mechanism for "UI hides the mode" when `rg` is absent; the chip can
  also just handle the 501.
- ripgrep returns no global `--max-count`, so the result cap + 2s timeout are
  enforced by a streaming `Popen` reader that breaks early and terminates the
  child, rather than a flag.
- CLI is dependency-free (stdlib `urllib`) rather than adding `httpx`/`requests`
  — keeps `uv tool install ./apps/cli` wheel-free. Tests inject a
  `TestClient`-backed transport via the `Transport` protocol.

**Handoff — for whoever picks up the next phase**
- Phase 5 `dw edit <path>` deep-link is the planned next CLI command; it should
  reuse the same `Client` + vault-resolution flow and the `docsworkbench://`
  scheme (Phase 5 Stage A registers it).
- The rg backend shares ignore rules with the scanner **by re-declaring them**
  in `rg_search._build_args` (rg can't read the Python scanner's set). If
  `IGNORED_SCAN_DIR_NAMES` / `AIREAD_DIR` / `TEXT_DOC_EXTENSIONS` change, that
  glob list must change with them — there's a single call site to update.
- `dw append` is a Python client, so it is **unaffected** by the Phase 3
  JS-mtime-precision issue (no `Number` rounding); it sends `expected_mtime_ns`
  as a plain int from `GET /api/files/content`.
- Watch-out: the TOCTOU window from Phase 2 (mtime check → `os.replace`, no
  lock) now has a real second writer in `dw append`. Still acceptable for
  single-user v1; the 409 path is the safety net (`dw append` exits 4).
- Watch-out: rg `mode` ignores `scope=saved-set`/`source`/`match_kind` filters
  (only `scope_path`/`scope_folder`/`extension` map to rg path args + globs);
  the UI disables the match-kind select for rg modes, but the other filters are
  simply not applied server-side for rg. Document or wire them if needed.

## Phase 3 — Editor workspace (CodeMirror 6) · CLOSED 2026-06-13

**Summary:** The in-app Markdown/text Editor workspace shipped behind a feature
flag. The `features/editor/` files (`EditorProvider`, `EditorPane`,
`EditorWorkspace`, `useEditorSave`, `editorPersistence`) and the `/editor` route
were scaffolded in a prior session but were **unreachable** — nothing called
`openEditorTab`, and the reader/palette "editor" actions opened the file in the
OS app, not the in-app workspace. This pass wired the three explicit entry
points, fixed a save-blocking mtime-precision bug that only a JS client
exposes, fixed a false-dirty-after-reload bug, and verified the whole loop in a
browser. Reader stays read-only; office/view-only formats show no edit
affordance.

**Delivered**
- `apps/web/src/lib/workbench.ts`: `isEditablePath(path)` — `.md`/`.txt` guard
  matching the server's `TEXT_DOC_EXTENSIONS`; single source for entry-point
  gating.
- `apps/web/src/features/workspace/useAppShellController.ts`: mounts
  `useEditor()`, adds `handleEditInWorkbench(path)` (`openEditorTab` + activate
  `/editor`), and threads `editorEnabled` + the handler into the command items,
  reader `pageProps`, source column, and the header (gates the Editor nav tab).
- `apps/web/src/features/command-palette/useCommandItems.ts`: "Edit current
  file in Workbench" (flag + `isEditablePath` gated) and "Enable/Disable Editor
  workspace"; the OS-open command relabeled "Open current file in OS editor".
- `apps/web/src/components/reader/ReaderPage.tsx`: additive flag-gated,
  editable-gated "Edit in Workbench" toolbar button next to the kept OS-open
  "Editor" button.
- `apps/web/src/components/DocumentTree.tsx` + `AppShellSourceColumn.tsx`:
  right-click context menu on file rows ("Edit in Workbench"), shown only when
  the flag is on and the path is editable; single menu element owned by the
  source column, closes on click/scroll/Escape.
- `apps/web/src/lib/api.ts`: **mtime-precision fix** — `mtime_ns` /
  `current_mtime_ns` carried as decimal strings on the client
  (`parseJsonPreservingMtime` quotes the oversized ints before `JSON.parse`);
  `writeFileContent` sends `expected_mtime_ns` as a string (the API's `int`
  field coerces it losslessly). `EditorProvider`/`useEditorSave` thread the
  token as `string`.
- `apps/web/src/features/editor/EditorPane.tsx` + `EditorProvider.tsx`:
  `BaselineReplace` CM6 annotation tags the reload-theirs `view.dispatch` so the
  change listener skips it (no false dirty flag).
- `apps/web/package.json`: added `@codemirror/view` and `@codemirror/state`
  (imported directly; not resolvable as transitive deps under pnpm).

**Verification**
- `pnpm --dir apps/web lint` (line caps + `tsc --noEmit`) green; `pnpm smoke`
  (vite build + 4 static policy checks) green. EditorRoute is lazily
  code-split (~646 kB CM6 chunk; advisory size warning only).
- Browser (headless Chromium via CDP against the live dev pair, 2026-06-13):
  flag-off hides the Editor nav tab, the reader button, and the tree menu;
  enabling (persisted flag) surfaces all three. Reader→"Edit in Workbench"
  opens the editor at the file with content loaded; tree context menu opens it
  too. Typing shows the dirty dot; Save/`Mod+S` clears it and writes to disk.
  An open Reader tab on the saved file refetches the new text in place
  (freshness). An external modification produces the 409 conflict dialog;
  "reload theirs" loads the external content with **no** lingering dirty flag.
  A dirty tab triggers the `beforeunload` warning. A `.html` view-only doc
  shows no edit affordance (neither button nor tree menu). Zero console errors.
- API test suite **not** re-run: this phase made no backend changes (the
  mtime fix is client-side; the API's `int` field already coerces the string).
- Multi-thousand-line typing-latency profiler check **deferred**: the
  memo/ref/`view.dispatch`-only isolation holds by construction and was not
  re-profiled. Tracked as a watch-out below.

**Deviations from plan**
- The phase doc assumed a "reader tab menu" and "tree context menu" already
  existed; neither did. Entry points landed as a reader-toolbar button (next to
  the pre-existing OS-open "Editor" button, which was kept per owner decision),
  a net-new tree right-click context menu, and palette commands.
- **mtime-precision bug (not anticipated):** epoch-nanosecond mtimes (~1.8e18)
  exceed JS `Number.MAX_SAFE_INTEGER` (~9e15), so `JSON.parse` rounded the
  token and every save 409'd. Phase 2 was backend-only (tested in Python, no
  precision loss), so Phase 3 is the first consumer to hit it. Fixed entirely
  client-side by carrying the token as a string; the backend contract and the
  388 Python tests are untouched.
- `@codemirror/view` and `@codemirror/state` added beyond the three deps the
  phase doc named — the scaffolding imports them directly and pnpm does not
  hoist transitive deps to the top level.
- Save uses CM6's own `Mod-s` keymap entry (with `preventDefault`), not a
  Phase 1 registry binding — keeps the save shortcut scoped to a focused editor
  and out of the global dispatcher.

**Handoff — for whoever picks up the next phase**
- The Editor ships **dark**: `localStorage["docs-workbench.editor-enabled.v1"]`
  must be `"1"` (toggle via the palette) before the nav tab or any entry point
  appears. Phase 5's menu accelerators / deep links should respect this flag.
- **mtime tokens are strings on the web client.** Any new JS caller of
  `/api/read`, `/api/files/content`, or `/api/files/write` must preserve
  `mtime_ns`/`current_mtime_ns` as strings (reuse `parseJsonPreservingMtime`)
  and send `expected_mtime_ns` as a string. Phase 4's `dw append` is a Python
  client and is unaffected (no JS Number rounding). Consider documenting this
  on the endpoints, or moving to string typing server-side, if more JS callers
  appear.
- Editor persistence is its own per-vault localStorage key
  (`docs-workbench.editor.v1:<vaultId>`), not the workspace snapshot — same
  pattern as Phase 1 reading typography.
- Stale-annotation rendering (Phase 2 handoff) is still not surfaced in the UI;
  the Editor save path triggers `revalidate_annotations` server-side but the
  Reader shows no distinct affordance for `stale` anchors yet — add to BACKLOG
  when the Reader↔Editor seam is next touched.
- Watch-out: typing latency on very large docs was not profiled this pass. The
  isolation (memo'd pane, ref-held view, doc changes only via `view.dispatch`,
  250ms-debounced listener) is designed to avoid per-keystroke React renders;
  verify with the React DevTools profiler if a large-doc slowdown is reported.
- Watch-out: Split-mode preview is seeded on active-tab change and updated by
  the debounced change listener, so a reload-theirs swap does not refresh the
  preview until the next keystroke (pre-existing; acceptable for v1).

## Phase 2 — Write path + incremental indexing · CLOSED 2026-06-13

**Summary:** The API's first content-write endpoint shipped: `POST
/api/files/write` with optimistic concurrency (`expected_mtime_ns`, 409 with
current mtime + sha256 on staleness), Markdown/text-only enforcement, vault
logging, same-request incremental search indexing, an explicit
delete-from-index op on `/api/files/delete`, and conservative annotation
anchor re-validation (orphans flagged `stale`, never deleted). Backend-only
by design — the endpoint is exercised by tests; no UI exists yet.

**Delivered**
- `apps/api/docs_workbench_api/file_ops.py`: `write_file` (atomic
  temp+`os.replace` write through `_safe_write_path`, the same guard as
  move/rename) + `WriteConflictError` carrying `conflict_kind`
  (`file_modified` / `file_exists` / `file_missing`), `current_mtime_ns`,
  `current_sha256`.
- `main.py`: `POST /api/files/write` (write → annotation revalidation →
  unpinned index upsert → vault-log `write` event → result with fresh
  `mtime_ns`/`version_token`); `files_delete` now calls
  `remove_file_from_index`.
- `search_index.py`: `index_single_file` gained `pin: bool = True` — the
  write path passes `pin=False` so later **external** edits still surface in
  the fingerprint diff (pinned rows are invisible to `_update_index`); new
  `remove_file_from_index` drops a document row pinned or not.
- `annotations.py`: `revalidate_annotations` — anchors valid at their offsets
  are kept, anchors whose text relocated to a unique spot are rebased
  (prefix+text+suffix first, bare text second), the rest flagged
  `stale=True` (cleared again if a later write restores them); best-effort,
  never fails the save. `models.py::Annotation` gained `stale: bool = False`.
- `models.py`: `FileWriteRequest` / `FileWriteResult`; `ReadResult` gained
  `mtime_ns` so Reader/Editor clients can round-trip the concurrency token.
- `apps/api/tests/test_file_write.py` (20 tests) + regenerated
  `apps/web/src/lib/generated/api-types.ts`.

**Verification**
- API pytest: 388 passed (368 pre-phase + 20 new). New tests cover traversal
  / absolute-path / symlink-escape / `.airead` / view-only-format rejection,
  create + fresh-mtime overwrite + all three 409 conflict kinds, search
  reflecting added and removed text in the same request, external edit after
  a write still being indexed (the no-pin regression), tag add/remove via
  `/api/tags`, delete removing the doc from search, stale-anchor flagging,
  unique-relocation rebase, untouched-anchor stability, and the vault-log
  entry.
- `pnpm --dir apps/web lint` (line caps + tsc) green; `pnpm smoke` green
  including the four static policy checks.
- `just test` / `just lint` skipped as written: `just` is not installed in
  this environment and the template `justfile` does not cover `apps/`; the
  equivalents above were run instead.
- Typegen ran against a temporary uvicorn on :8799 because the long-running
  :8787 dev server predated these changes.

**Deviations from plan**
- "FTS5 + tag + link rows in one transaction": only FTS rows exist in
  SQLite. Tags, backlinks, and link resolution are computed per request from
  the mtime-keyed `parse_document_cached` — a write busts that cache
  naturally, so tag/link freshness needed no index work (proven by test).
- `ReadResult.mtime_ns` was added (not in the phase doc): without it a client
  has no way to obtain the `expected_mtime_ns` it must send on save —
  `version_token` is a hash and can't be inverted. Phase 3's save loop and
  Phase 4's `dw append` both need it.
- Anchor handling does slightly more than "flag stale": uniquely relocatable
  anchors are rebased to their new offsets first (10 lines, `str.find`), so
  prepending a paragraph doesn't orphan every annotation. Diff-based
  re-anchoring remains deferred per the phase doc's risk note.

**Handoff — for whoever picks up the next phase**
- Save contract for Phase 3: `GET /api/read` → keep `mtime_ns` → `POST
  /api/files/write {path, content, expected_mtime_ns}` → on 200 store the
  returned `mtime_ns` for the next save; on 409 read
  `detail.conflict_kind/current_mtime_ns/current_sha256` and run the
  conflict dialog. Omitting `expected_mtime_ns` is create-only (409
  `file_exists` if the file appeared meanwhile).
- Search, tags, backlinks, and `/api/links` are all fresh immediately after
  a 200 — no rescan, no restart. The Reader's client-side caches are NOT:
  Phase 3 must still invalidate the reader-cache entry and
  `["connections", vaultId]` Query keys on save (per the Phase 1 handoff).
- Annotations now carry `stale: bool`; the Reader renders stale anchors with
  a distinct affordance "later" per the phase doc — not yet tracked anywhere,
  add to BACKLOG when Phase 3 touches the Reader↔Editor seam.
- Watch-out: writes are last-checked-then-written without a lock (TOCTOU
  window between the mtime check and `os.replace`); acceptable single-user
  v1, revisit if agent traffic (Phase 4 `dw append`) makes races real.
- Watch-out: `index_single_file` defaults to `pin=True` for the AI-memory
  path. Any new write-ish endpoint must pass `pin=False` or its documents
  stop tracking external edits.

## Phase 1 — Reader borrowables · CLOSED 2026-06-13

**Summary:** The three Reader-only ZenNotes borrowables shipped: a Tags view
(third source-column mode) plus a Connections panel (backlinks + outgoing
links with hover-preview cards) backed by the previously-unexercised tag/link
endpoints; a single-dispatcher keyboard registry with a `?` shortcuts sheet
generated from it; and render-free reading typography (width / font size /
line height) behind a reader-toolbar popover. One server-side contract gap
was fixed first: a new `GET /api/links` endpoint returning a document's
outgoing wiki-links with resolution status.

**Delivered**
- API: `GET /api/links` (`main.py`, `vault.py::outgoing_links`,
  `models.py::OutgoingLink/DocumentLinksResult`) + 3 tests in
  `apps/api/tests/test_backlinks.py`. Regenerated
  `apps/web/src/lib/generated/api-types.ts` (was very stale — 1,300+ lines of
  missing endpoint types).
- `apps/web/src/features/connections/`: `useConnectionsData.ts` (TanStack
  Query hooks, `qk.connections.*` keys), `TagsView.tsx`,
  `ConnectionsPanel.tsx`, `DocumentHoverPreview.tsx` (hover state local to
  the card; previews peek `ReaderResourceCache` after an intent prefetch).
- Wiring: source column gained a `tags` mode (`AppShellSourceColumn.tsx`),
  reader side panel gained a `connections` tab (`ReaderSidePanel.tsx`,
  `ReaderUrlPanel` + URL param `r=c`), palette entries "Show tags" / "Show
  connections" (`useCommandItems.ts`).
- `apps/web/src/features/keyboard/`: `keyboardRegistry.ts` (binding model,
  matcher, text-entry guard incl. contenteditable for future CM6),
  `useKeyboardDispatcher.ts` (one stable `window` keydown listener),
  `useAppShortcuts.ts` (seeds: `mod+k`, `]`/`[`, `o`, `/`, `c`, `?`),
  `ShortcutsSheet.tsx` (generated from the registry). The palette's own
  `mod+k` listener was removed (single-dispatcher rule).
- Typography: `ThemeProvider.tsx` holds a `ReadingSettings` ref and writes
  `--reading-font-size/--reading-line-height/--reading-width` CSS variables;
  `ReadingSettingsPopover.tsx` (radix popover, 3 sliders + reset) in the
  reader toolbar; load/save helpers in
  `features/persistence/workspaceStorage.ts`.

**Verification**
- `apps/api` pytest: 368 passed. `pnpm --dir apps/web lint` (line caps +
  tsc) green; `pnpm smoke` green including all four static prefetch/seam
  policy checks.
- Browser (headless Chromium via CDP against the live dev pair): Tags view
  lists vault tags with counts and expands to documents; Connections panel on
  `__test/test1.md` shows 1 backlink + 5 resolved outgoing links
  ([[README]] correctly resolves same-folder); hover preview renders cached
  content with zero layout shift; every seeded shortcut fired (`]`/`[` cycle
  tabs, `o` outline, `c` toggles connections, `/` opens Search and focuses
  the input, `mod+k` palette, `?` sheet lists all 7 bindings); typing in an
  input does not trigger bare-key bindings; typography sliders apply live
  (computed 19px / 70ch) and survive reload; no console errors/warnings.

**Deviations from plan**
- Reading settings persist under their own localStorage key
  (`docs-workbench.reading-settings.v1`, helpers in `features/persistence/`)
  rather than inside the per-vault workspace snapshot: typography is a
  user-level preference, and the snapshot path is render-coupled while the
  settings are deliberately kept out of React state (render-free sliders).
- Tags view lives in the source column (Tree | Sources | Tags) rather than a
  separate route — matches the ZenNotes sidebar shape with less surface.
- Connections tab shows no count badge: counts would require eager fetching
  for every open document; the panel fetches lazily on first open instead.

**Handoff — for whoever picks up the next phase**
- The keyboard registry is the single source for bindings; Phase 5 menu
  accelerators should consume `KeyboardBinding.keys` strings ("mod+k" form).
  The dispatcher already guards contenteditable, so CM6 (Phase 3) gets the
  focused-element guard for free; CM6-internal bindings (e.g. `Mod+S` save)
  should still call `event.preventDefault()` inside CM6 before the window
  listener sees them, or be registered with `allowInTextEntry`.
- `GET /api/links` exists for outgoing-link resolution; Phase 2's anchor
  re-validation and Phase 3's save loop can reuse it. Note `/api/backlinks`
  and `/api/links` recompute per request (no index cache) — fine at current
  vault sizes; revisit if Connections feels slow on large vaults (tracked
  nowhere yet; add to BACKLOG if observed).
- `qk.connections.*` Query keys use 30s staleTime; Phase 2's write endpoint
  should invalidate `["connections", vaultId]` alongside the reader-cache
  entry on save.
- Watch-out: the committed generated `api-types.ts` drifts silently — run
  `pnpm typegen:api` against a running API whenever server models change.

<!-- Entries accumulate below, newest first. -->

## Phase 0 — Product Decision on Paper · CLOSED 2026-06-12

**Summary:** The product decision is on paper and owner-accepted. Markdown/text
editing graduates from Won't-Have to a scoped Must-Have living in a separate
Editor workspace (CodeMirror 6); the Reader stays read-only as a stated
invariant; office formats stay view-only; the desktop story is an Electron
shell wrapping the existing web + API pair. ADR-005 and ADR-006 were accepted
by the owner on 2026-06-12.

**Delivered**
- `docs/1-product/prd.md`: Won't-Have "Editing source documents inside the
  app" retired; Must-Have "Edit Markdown/text vault files in a separate
  Editor workspace" added; Won't-Have "Editing view-only formats
  (PDF/DOCX/XLSX/CSV/HTML)" added.
- `docs/1-product/acceptance-criteria.md`: Editor Workspace criteria block
  (Reader-default open, explicit-only Editor entry, save freshness in
  Reader/Search, conflict dialog on external modification, no edit affordance
  on office formats, flag-off parity).
- `docs/2-architecture/adr/005-editor-workspace-codemirror.md` — **Accepted**
  2026-06-12.
- `docs/2-architecture/adr/006-electron-shell.md` — **Accepted** 2026-06-12.
- Living state: `ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md`, `BACKLOG.md`, `NOW.md`,
  `DECISIONS.md` (acceptance row added 2026-06-12), ADR index updated.

**Verification**
- Docs-only phase; no tests apply. Consistency pass run 2026-06-12: PRD
  Must-Have/Won't-Have wording, the acceptance-criteria Editor block, and the
  ADR index (`docs/2-architecture/adr/README.md`) all agree on
  Markdown-only editing, separate Editor workspace, read-only Reader, and
  view-only office formats. No drift found.

**Deviations from plan**
- None. All Phase 0 checklist items completed as written.

**Handoff — for whoever picks up the next phase**
- Both ADRs are Accepted; Phases 1 (Reader borrowables) and 2 (write path +
  incremental indexing) are unblocked and independent of each other. Phase 3
  depends on 2; Phase 4 depends on 2 for write commands; Phase 5 Stage A can
  start after 1.
- Invariants now binding: Reader never edits (no CM6 import under
  `features/reader/`); all saves go through `POST /api/files/write` with an
  expected-mtime check; office formats never show edit affordances.
- Sequencing watch-out: code phases start only after the upgrade-plan P0
  gates pass, or by explicit owner decision (see `NOW.md`).
- The PRD Must-Have for editing is intentionally unchecked — it checks off
  when Phase 3 ships, not at decision time.
