# ZenNotes Evolution — Master Checklist

Source of truth for execution status. Derived from the phase docs in this
folder; if a phase doc and this checklist disagree, fix the drift before
working. When a phase completes, check its closeout box here **and** append
its entry to `CLOSEOUT-HANDOFF.md`.

Legend: `[ ]` not started · `[x]` done. Keep per-item notes inline (dates,
PR/commit refs) rather than in separate files.
IMPORTANT: IF ALL IS COMPLETED, inform.
---

## Phase 0 — Product Decision on Paper (S, blocks all)

Drafted 2026-06-11 per the README status table; remaining work is owner
acceptance of the ADRs and the consistency pass.

- [x] PRD (`docs/1-product/prd.md`): remove "Editing source documents inside the app" from Won't-Have
- [x] PRD: add Must-Have — "Edit Markdown/text vault files in a separate Editor workspace; Reader remains read-only"
- [x] PRD: add Won't-Have — "Editing view-only formats (PDF/DOCX/XLSX/CSV/HTML)"
- [x] Acceptance criteria: opening `.md` from tree/palette defaults to Reader
- [x] Acceptance criteria: Editor reachable only via explicit "Edit in Workbench" actions
- [x] Acceptance criteria: Editor save reflected in open Reader tab and Search without restart
- [x] Acceptance criteria: saving over an externally-modified file prompts a conflict dialog
- [x] Acceptance criteria: office-format tabs never show an edit affordance
- [x] ADR A (`/adr`): "Markdown-only in-app editing with CodeMirror 6, in a separate Editor workspace" — Proposed
- [x] ADR B (`/adr`): "Desktop shell: Electron wrapping the existing web + API pair" — Proposed
- [x] ADR A + ADR B accepted by owner — 2026-06-12, both flipped to Accepted (ADR-005, ADR-006)
- [x] Living state updated: `ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md`, `BACKLOG.md`, `NOW.md`, `DECISIONS.md` line pointing at both ADRs — 2026-06-12
- [x] Verify: PRD, acceptance criteria, and ADR index (`docs/2-architecture/adr/README.md`) are mutually consistent — 2026-06-12, see closeout entry
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-12

## Phase 1 — Reader Borrowables (M, depends on 0)

Closed 2026-06-13; see `CLOSEOUT-HANDOFF.md` entry for verification detail.

### Tags + backlinks UI
- [x] Pre-flight: exercise `/api/tags`, `/api/backlinks`, `/api/links/resolve` contracts; `pnpm typegen:api`; fix server-side shape gaps first — 2026-06-13; gap fixed with new `GET /api/links` (outgoing links + resolution) since per-link `/api/links/resolve` calls would be N requests per doc; `api-types.ts` was stale and regenerated
- [x] `apps/web/src/features/connections/` — Tags view (browse tags → documents) — shipped as third source-column mode (Tree | Sources | Tags)
- [x] Connections panel on reader tabs: backlinks + unresolved links with hover-preview cards — fifth side-panel tab; URL param `r=c`
- [x] Hover previews reuse `useReaderPrefetch.ts` / `features/reader-cache/` (lazy fetch, cached) — intent prefetch + `peekDocument` polling in `DocumentHoverPreview.tsx`
- [x] Palette entries in `useCommandItems.ts`: "Show tags", "Show connections"
- [x] Perf: panels `React.memo`-wrapped; hover-card state local (hover never re-renders reader pane)

### Keyboard map + help sheet
- [x] `apps/web/src/features/keyboard/` registry (id, keys, description, handler); single `window` keydown dispatcher in `useRef` — palette's own `mod+k` listener removed
- [x] Focused-element guard from day one (no firing while typing in inputs / later CM6) — covers input/textarea/select/contenteditable
- [x] Seed bindings: palette, next/prev reader tab, outline jump, focus search, toggle connections, `?` help — `mod+k`, `]`/`[`, `o`, `/`, `c`, `?`
- [x] `?` shortcuts sheet generated from the registry (single source of truth)
- [x] Registry shaped to feed Electron menu accelerators later (Phase 5) — plain `keys` strings ("mod+k") parseable per binding

### Reading typography
- [x] `ThemeProvider.tsx` → settings object: reading width, font size, line height
- [x] Applied as CSS variables on the reader container (render-free changes) — ref + inline `--reading-*` vars, no React state on drag
- [x] Persisted via `features/persistence/` workspace restore — deviation: own localStorage key (user-level pref, render-free path); helpers in `workspaceStorage.ts`
- [x] Toolbar popover UI (`@radix-ui/react-popover`)

### Verify & close
- [x] `pnpm --dir apps/web lint` — green 2026-06-13 (line caps + tsc); `pnpm smoke` + policy checks also green; API pytest 368 passed
- [x] Browser verification: tags view, connections panel, hover preview (no layout shift), every shortcut fires + listed in `?`, typography live + survives reload — all verified via CDP 2026-06-13, zero console errors
- [x] Implementation-ledger row added — zennotes row in `_ARCHIVE/tracking/implementation-ledger.md` updated 2026-06-13
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-13

## Phase 2 — Write Path + Incremental Indexing (M, depends on 0; blocks 3 and 4-write)

Closed 2026-06-13; see `CLOSEOUT-HANDOFF.md` entry for verification detail.

- [x] `POST /api/files/write` (`main.py` + `file_ops.py`): `path`, `content`, `expected_mtime`/hash — `expected_mtime_ns` (None = create-only); response carries `mtime_ns`, `size`, `version_token`, `created`, `indexed`. `ReadResult` gained `mtime_ns` so clients can round-trip the token
- [x] Reuse existing vault-escape guards (parity with move/rename/delete) — `_safe_write_path` (same as move dst); symlink-escape + traversal covered by tests
- [x] Markdown/text extensions only; view-only formats rejected server-side — `TEXT_DOC_EXTENSIONS` (`.md`/`.txt`); `.pdf`/`.xlsx`/`.html` → 400
- [x] Stale mtime → 409 with current mtime + server content hash — detail: `conflict_kind` (`file_modified`/`file_exists`/`file_missing`) + `current_mtime_ns` + `current_sha256`
- [x] Vault log entry via `vault_log.py` on every write — `write` event with size/created/indexed detail
- [x] `search_index.py` incremental upsert: re-parse only the saved doc; FTS5 + tag + link rows in one transaction — `index_single_file(pin=False)` (new `pin` param; pinning would hide later external edits from the fingerprint diff). Deviation: no tag/link rows exist in SQLite — tags/backlinks compute from the mtime-keyed parse cache and self-update on write; only FTS rows needed the upsert
- [x] `delete-document` index op for `/api/files/delete` (check today's behavior, cover with a test) — today unpinned rows self-healed on next search's fingerprint diff but pinned rows lingered forever; new `remove_file_from_index` drops the row (pinned or not) in-request
- [x] Anchor re-validation on write: orphaned anchors flagged `stale`, never deleted — `Annotation.stale` field added; `revalidate_annotations` keeps valid offsets, rebases uniquely-relocatable text (prefix+text+suffix, then bare text), flags the rest stale and un-flags on recovery; best-effort (never fails the write)
- [x] `pnpm --dir apps/web typegen:api` — regenerated 2026-06-13 against a temp uvicorn on :8799 (the running :8787 dev server had pre-change code)
- [x] Tests: vault-escape rejected; stale-mtime 409 / fresh 200; search reflects added+removed text; tags reflect edit; `.pdf` write → 4xx; stale-anchor flagging — 20 tests in `apps/api/tests/test_file_write.py`, incl. external-edit-after-write (no-pin regression) and delete-removes-from-search
- [x] `just test` + `just lint` green — `just` not installed; equivalents run: API pytest 388 passed, `pnpm --dir apps/web lint` green, `pnpm smoke` (incl. policy checks) green
- [x] Implementation-ledger row added — zennotes row updated 2026-06-13
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-13

## Phase 3 — Editor Workspace, CodeMirror 6 (L, depends on 2)

Closed 2026-06-13; see `CLOSEOUT-HANDOFF.md` entry for verification detail. The
editor feature files were scaffolded in a prior session but were unreachable
(no entry point called `openEditorTab`); this pass wired the entry points,
fixed an mtime-precision save bug surfaced by the first JS client, and verified.

- [x] Deps added with documented rationale: `codemirror`, `@codemirror/lang-markdown`, `@codemirror/language-data` — plus `@codemirror/view` and `@codemirror/state` (imported directly by `EditorPane`/`EditorProvider`; not transitively resolvable under pnpm). Vim deferred.
- [x] `features/editor/EditorProvider.tsx` — tabs, active tab, dirty flags, layout; nothing added to `ReaderProvider` or the app shell beyond the new `EditorProvider` mount + flag-gated header tab
- [x] `EditorPane.tsx` — one `EditorView` per tab: created in effect, `useRef`-held, destroyed on unmount; `React.memo`; `useMemo` extensions; changes out via debounced (250ms) `updateListener`, in via `view.dispatch` only (baseline swaps tagged with a `BaselineReplace` annotation so reload-theirs doesn't false-flag dirty)
- [x] `editorPersistence.ts` slice — own localStorage key per vault (deviation, like Phase 1 typography); not folded into the workspace snapshot
- [x] Editor workspace route (TanStack Router, `/editor`) + tab strip; Source/Split toggle (preview reuses `renderMarkdownWithMetadata`; scroll-sync not v1)
- [x] Entry points (explicit, never default): reader toolbar "Edit in Workbench" button, document-tree right-click context menu, command palette ("Edit current file in Workbench" + "Enable/Disable Editor workspace"); all gated on the flag + `isEditablePath` (`.md`/`.txt`) so absent on office/view-only formats. Existing OS-open "Editor" button kept (relabeled "Open in OS editor" in the palette)
- [x] Save loop: `Mod+S` via CM6 keymap → `POST /api/files/write` with tracked mtime; 409 → conflict dialog (reload theirs / overwrite mine / cancel); dirty dot + `beforeunload` close warning
- [x] On save: invalidate reader-cache entry for that path + reload active reader doc in place (TanStack Query)
- [x] Feature flag (`docs-workbench.editor-enabled.v1`) so the Editor ships dark (Editor nav tab + all entry points hidden when off)
- [x] Guard: `App.tsx` not grown; all new state behind `EditorProvider`, wiring through the existing `useAppShellController` hub
- [x] `pnpm --dir apps/web lint` green; `pnpm smoke` (vite build + 4 policy checks) green — `just` not installed (same as prior phases)
- [x] Browser verification (headless Chromium via CDP, 2026-06-13): flag-off hides nav tab + all entry points; Reader→"Edit in Workbench" hop opens editor at the file; tree context menu opens it; dirty dot on type, `Mod+S`/Save clears it; Reader freshness (open reader tab refetches saved text); external-touch → conflict dialog; reload-theirs loads external content with no false dirty; `beforeunload` warns on dirty close; `.html` view-only doc shows no edit affordance (button or tree menu); zero console errors. **mtime-precision save bug** found + fixed (see closeout). Multi-thousand-line profiler check deferred (memo/ref isolation holds by construction; not re-profiled).
- [x] Implementation-ledger row added; `docs/context/current.md` updated — 2026-06-13
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-13

## Phase 4 — ripgrep Backend + `dw` CLI (M, depends on 2 for writes; parallel with 3)

Closed 2026-06-13; see `CLOSEOUT-HANDOFF.md` entry for verification detail.

### ripgrep search backend
- [x] `GET /api/search?mode=regex` + `rg_search.py`: `rg --json`, vault-root cwd, scanner-shared ignore rules — also `mode=exact` (`--fixed-strings`); shares `IGNORED_SCAN_DIR_NAMES` + `.airead` + `*.egg-info` excludes and `TEXT_DOC_EXTENSIONS` with the scanner via `--no-ignore --hidden -g` globs (rg's own `.gitignore` handling disabled so the two backends can't drift)
- [x] Map `rg` events to existing `SearchResultPage` shape (path, line, column, snippet) — `match` events → `SearchMatch` (path/line/snippet/highlights); rg byte offsets converted to char offsets for `SearchHighlight`; `match_kind="body"`, `score=0`
- [x] `rg` absent → 501 with clear message; UI hides the mode — `RgUnavailable` → 501; `/api/health` now reports `regex_search: available|unavailable` for the UI to probe
- [x] Timeout + result cap (~2s / 500 matches) — streaming `Popen` parse, breaks at the 2s deadline or 500 matches then terminates the child
- [x] Frontend "Exact/Regex" chip in Search; same results list + reader handoff — Ranked|Exact|Regex segmented toggle in the filter row (`searchMode` state through `SearchProvider`→`useSearchInteractions`→`SearchWorkspace`); kind filter disabled for rg modes; results/handoff unchanged

### `dw` CLI
- [x] Package (`apps/cli/` or `tools/dw/`), console script in `pyproject.toml`; HTTP to API (`DOCS_WORKBENCH_API_URL`, default `http://127.0.0.1:8787`) — `apps/cli/` (`docs_workbench_cli`), `dw` console script; stdlib-only `urllib` transport (dependency-free install); vault resolved per-invocation via `POST /api/scan` from `--vault`/`DOCS_WORKBENCH_VAULT` (default cwd)
- [x] Commands with `--json` + plain output: `dw list`, `dw read`, `dw search [--regex]`, `dw tags`, `dw backlinks`, `dw append` (stdin, mtime-checked read-modify-write) — also `dw search --exact`; `append` does `GET /api/files/content` → concat → `POST /api/files/write` with `expected_mtime_ns`
- [x] API-only invariant: `dw` never touches files directly; server-down → clear "start the workbench" error — verified: dead port → exit 3 with "Start the workbench" message; 409 conflict → exit 4
- [x] `apps/cli/README.md`: exit codes + `--json` envelopes documented — exit-code table (0/1/2/3/4) + per-command `--json` envelope shapes + `uv tool install` instructions

### Verify & close
- [x] API tests: regex line-accuracy; 501 when `rg` missing (monkeypatch); result cap — `apps/api/tests/test_rg_search.py` (8 tests: regex/exact line accuracy, ignored-dir + `.airead` exclusion, char-offset highlights, extension filter, `result_cap`, monkeypatched-501, health capability)
- [x] CLI tests: each command against a test API; `--json` parses; `dw append` visible in `dw search` — `apps/cli/tests/test_cli.py` (10 tests via a `TestClient`-backed transport; append round-trips and re-surfaces in search; connection-failure exit code)
- [x] Manual: `dw search TODO --json | jq '.results[].path'` end-to-end — verified against a live uvicorn on a temp vault; note the envelope key is `.items[].path` (not `.results`); regex hit was line-accurate, append re-surfaced in search immediately
- [x] Follow-up discussion doc: NotebookLM-style synthesis + canvas on `dw` + Ask — `ai_docs/discussions/2026-06-13-dw-cli-synthesis-and-ideas-canvas.md`
- [x] Implementation-ledger row added — zennotes row updated 2026-06-13
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-13

## Phase 5 — Electron Shell (L; Stage A after 1, full value after 3)

### Stage A — dev shell
- [x] **First:** decide where the desktop dev loop lives — 2026-06-13: **single-environment in WSL via WSLg** (no Windows-side split). Validated with a minimal Electron 42.4.0 window (`apps/desktop/` probe; `pnpm --filter @docs-workbench/desktop run probe:wslg`): rendered cleanly under WSLg (`DISPLAY=:0`/`wayland-0`) with the intended security config (`contextIsolation`+`sandbox`, `nodeIntegration` off); screenshot captured (1000×673), no GPU/render-process/child-process crash, exit 0. Launched with `--no-sandbox` to isolate the WSLg *rendering* question from the chrome-sandbox setuid-root requirement (dev-only flag; production sandbox wiring is a later Stage A item). **Install watch-out:** pnpm 10.28 did not auto-run Electron's postinstall on `add`/`install`/`rebuild`; binary fetched via `node install.js` in the store pkg dir. `onlyBuiltDependencies: [electron]` now set in `pnpm-workspace.yaml` (pnpm-10 location) — confirm fresh-clone binary fetch when building the `apps/desktop` workspace item below.
- [x] `apps/desktop/`: Electron main + preload; `contextIsolation: true`, `nodeIntegration: false`, sandboxed renderer; single-instance lock — 2026-06-13; `main.cjs` + `preload.cjs` (probe kept as `probe.cjs`). `webPreferences` set as required; `requestSingleInstanceLock` acquired in the verified run. Deviation: the WSLg dev self-test launches with `--no-sandbox` (chrome-sandbox setuid-root requirement, same caveat the probe documented), so `sandbox: true` is config-correct but not runtime-exercised here — production sandbox wiring stays a Stage A deferral
- [x] Backend lifecycle: spawn uvicorn on a free port, poll `/api/health` before showing window, kill child on quit, relaunch offer on crash — 2026-06-13; verified: free port (40155), `uv run uvicorn` spawn, health-gate before window show, child killed on quit (no orphan uvicorn). Relaunch-on-crash dialog implemented (same-port restart + `webContents.reload()`); the modal path is not GUI-exercised headlessly
- [x] Native folder picker via `dialog.showOpenDialog` IPC; web mode keeps `folder_picker.py` — 2026-06-13; `ipcMain.handle("dialog:pickFolder")` + preload bridge; `lib/api.ts::pickFolder` uses the bridge when present, else falls back to `POST /api/folders/pick` (web build unchanged, verified by lint/smoke). Dialog click not GUI-tested headlessly
- [x] Window-state persistence (bounds, maximized) beside workspace restore — 2026-06-13; verified `~/.config/@docs-workbench/desktop/window-state.json` written with bounds + `maximized` on quit; restored on next create
- [x] `docsworkbench://` scheme registered (stub handlers; Phase 4 `dw edit` consumes later) — 2026-06-13; `setAsDefaultProtocolClient("docsworkbench")` + `open-url`/`second-instance` argv handlers (stub: focus + log). OS registration under WSLg not asserted
- [x] Menu accelerators generated from the Phase 1 keyboard registry — 2026-06-13; renderer pushes its registry bindings over IPC (`useDesktopMenuBridge.ts`), main builds the menu + converts `keys`→accelerators (`keysToAccelerator`), menu clicks dispatch back by binding `id`. Bare vim-style keys (`o`/`c`/`[`/`]`/`/`/`?`) get menu items but NO accelerator so they don't hijack typing; only chords (e.g. `mod+k`) become accelerators. Menu interaction not GUI-tested headlessly
- [x] `justfile` `desktop` / `desktop-build` targets; `docs/3-dev/setup-guide.md` + CI updated together — 2026-06-13; `just desktop` (starts Vite dev + Electron, traps to kill Vite on exit) and `just desktop-build` (builds the renderer bundle) added; setup-guide gained a "Desktop shell" section. No CI workflow exists in `.github/workflows/` to update (noted)
- [x] Verify Stage A — 2026-06-13. **Verified (automated, headless WSLg self-test + process checks):** window shown only after `/api/health` green; **port-collision** — a manual uvicorn held `:8787`, the shell came up on its own random port `40155`; renderer→API connectivity proven by an in-page `fetch(apiBaseUrl + "/api/health")` returning `{httpOk:true,status:"ok"}` (injected base + CORS from the `:5173` page to `:40155`); native window rendered the real app under WSLg (screenshot 1280×833); **no orphan uvicorn** after quit (exit 0); web lint + smoke green. **Deferred (GUI interaction, not exercised headlessly):** native vault pick dialog, full read/search/compare/ask with a real vault (the ephemeral backend had no valid vault — it showed the expected "Open a local docs workspace" landing), second-launch-focuses-first (single-instance lock code present + acquired), relaunch-on-crash modal
- [x] **Stage A closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-13

### Stage B — packaged installers (parked until A + Phases 1–4 stable)

Park condition (Stage A + Phases 1–4 stable) **met 2026-06-13**, but the owner
elected on 2026-06-13 to **keep Stage B parked** pending a dedicated Windows
build session: PyInstaller cannot cross-compile, so the plan's primary
"Windows `.exe` first" sidecar must be built on Windows, not from this
WSL2/Linux environment (only the Linux AppImage target is buildable/verifiable
here). All non-parked ZenNotes-evolution work is complete. Unpark by explicit
owner go.

- [ ] PyInstaller sidecar — core API only; extras (`[docling]`, `[ocr]`, `[markitdown]`) stay pip-install
- [ ] electron-builder: Windows exe first, Linux AppImage second, macOS unsigned later
- [ ] Won't-Have confirmed: auto-update, code signing, crash reporting
- [ ] Verify Stage B: packaged app runs on a machine with no Python/uv/node
- [ ] **Stage B closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated
