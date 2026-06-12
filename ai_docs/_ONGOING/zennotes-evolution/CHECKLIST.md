# ZenNotes Evolution — Master Checklist

Source of truth for execution status. Derived from the phase docs in this
folder; if a phase doc and this checklist disagree, fix the drift before
working. When a phase completes, check its closeout box here **and** append
its entry to `CLOSEOUT-HANDOFF.md`.

Legend: `[ ]` not started · `[x]` done. Keep per-item notes inline (dates,
PR/commit refs) rather than in separate files.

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
- [x] Living state updated: `docs/1-product/roadmap.md`, `BACKLOG.md`, `NOW.md`, `DECISIONS.md` line pointing at both ADRs — 2026-06-12
- [x] Verify: PRD, acceptance criteria, and ADR index (`docs/2-architecture/adr/README.md`) are mutually consistent — 2026-06-12, see closeout entry
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated — 2026-06-12

## Phase 1 — Reader Borrowables (M, depends on 0)

### Tags + backlinks UI
- [ ] Pre-flight: exercise `/api/tags`, `/api/backlinks`, `/api/links/resolve` contracts; `pnpm typegen:api`; fix server-side shape gaps first
- [ ] `apps/web/src/features/connections/` — Tags view (browse tags → documents)
- [ ] Connections panel on reader tabs: backlinks + unresolved links with hover-preview cards
- [ ] Hover previews reuse `useReaderPrefetch.ts` / `features/reader-cache/` (lazy fetch, cached)
- [ ] Palette entries in `useCommandItems.ts`: "Show tags", "Show connections"
- [ ] Perf: panels `React.memo`-wrapped; hover-card state local (hover never re-renders reader pane)

### Keyboard map + help sheet
- [ ] `apps/web/src/features/keyboard/` registry (id, keys, description, handler); single `window` keydown dispatcher in `useRef`
- [ ] Focused-element guard from day one (no firing while typing in inputs / later CM6)
- [ ] Seed bindings: palette, next/prev reader tab, outline jump, focus search, toggle connections, `?` help
- [ ] `?` shortcuts sheet generated from the registry (single source of truth)
- [ ] Registry shaped to feed Electron menu accelerators later (Phase 5)

### Reading typography
- [ ] `ThemeProvider.tsx` → settings object: reading width, font size, line height
- [ ] Applied as CSS variables on the reader container (render-free changes)
- [ ] Persisted via `features/persistence/` workspace restore
- [ ] Toolbar popover UI (`@radix-ui/react-popover`)

### Verify & close
- [ ] `pnpm --dir apps/web lint`
- [ ] Browser verification: tags view, connections panel, hover preview (no layout shift), every shortcut fires + listed in `?`, typography live + survives reload
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated

## Phase 2 — Write Path + Incremental Indexing (M, depends on 0; blocks 3 and 4-write)

- [ ] `POST /api/files/write` (`main.py` + `file_ops.py`): `path`, `content`, `expected_mtime`/hash
- [ ] Reuse existing vault-escape guards (parity with move/rename/delete)
- [ ] Markdown/text extensions only; view-only formats rejected server-side
- [ ] Stale mtime → 409 with current mtime + server content hash
- [ ] Vault log entry via `vault_log.py` on every write
- [ ] `search_index.py` incremental upsert: re-parse only the saved doc; FTS5 + tag + link rows in one transaction
- [ ] `delete-document` index op for `/api/files/delete` (check today's behavior, cover with a test)
- [ ] Anchor re-validation on write: orphaned anchors flagged `stale`, never deleted
- [ ] `pnpm --dir apps/web typegen:api`
- [ ] Tests: vault-escape rejected; stale-mtime 409 / fresh 200; search reflects added+removed text; tags reflect edit; `.pdf` write → 4xx; stale-anchor flagging
- [ ] `just test` + `just lint` green
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated

## Phase 3 — Editor Workspace, CodeMirror 6 (L, depends on 2)

- [ ] Deps added with documented rationale: `codemirror`, `@codemirror/lang-markdown`, `@codemirror/language-data` (Vim is a follow-up, not v1)
- [ ] `features/editor/EditorProvider.tsx` — tabs, active tab, dirty flags, layout; **nothing added to `ReaderProvider` or `App.tsx`**
- [ ] `EditorPane.tsx` — one `EditorView` per tab: created in effect, `useRef`-held, destroyed on unmount; `React.memo`; `useMemo` extensions; changes out via debounced `updateListener`, in via `view.dispatch` only
- [ ] `editorPersistence.ts` slice registered with `features/persistence/`
- [ ] Editor workspace route (TanStack Router) + tab strip; Source/Split toggle (preview reuses `useReaderMarkdownRender`; scroll-sync not v1)
- [ ] Entry points (explicit, never default): reader tab menu, tree context menu, command palette; absent on office-format tabs
- [ ] Save loop: `Mod+S` via Phase 1 registry (CM6-focus guard) → write endpoint with tracked mtime; 409 → conflict dialog (reload theirs / keep mine / cancel); dirty dot + close warning
- [ ] On save: invalidate reader-cache entry for that path (TanStack Query)
- [ ] Feature flag (settings boolean) so the Editor ships dark
- [ ] Guard: if wiring forces `App.tsx` growth, stop and do the decomposition first
- [ ] `pnpm --dir apps/web lint`; `just smoke`
- [ ] Browser verification: Reader→Edit hop; dirty/save cycle; Reader freshness; Search finds new text; external-touch conflict dialog; PDF has no edit affordance; typing smooth on multi-thousand-line doc (DevTools profiler — no re-render per keystroke)
- [ ] Implementation-ledger row added; `docs/context/current.md` updated
- [ ] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated

## Phase 4 — ripgrep Backend + `dw` CLI (M, depends on 2 for writes; parallel with 3)

### ripgrep search backend
- [ ] `GET /api/search?mode=regex` + `rg_search.py`: `rg --json`, vault-root cwd, scanner-shared ignore rules
- [ ] Map `rg` events to existing `SearchResultPage` shape (path, line, column, snippet)
- [ ] `rg` absent → 501 with clear message; UI hides the mode
- [ ] Timeout + result cap (~2s / 500 matches)
- [ ] Frontend "Exact/Regex" chip in Search; same results list + reader handoff

### `dw` CLI
- [ ] Package (`apps/cli/` or `tools/dw/`), console script in `pyproject.toml`; HTTP to API (`DOCS_WORKBENCH_API_URL`, default `http://127.0.0.1:8787`)
- [ ] Commands with `--json` + plain output: `dw list`, `dw read`, `dw search [--regex]`, `dw tags`, `dw backlinks`, `dw append` (stdin, mtime-checked read-modify-write)
- [ ] API-only invariant: `dw` never touches files directly; server-down → clear "start the workbench" error
- [ ] `apps/cli/README.md`: exit codes + `--json` envelopes documented

### Verify & close
- [ ] API tests: regex line-accuracy; 501 when `rg` missing (monkeypatch); result cap
- [ ] CLI tests: each command against a test API; `--json` parses; `dw append` visible in `dw search`
- [ ] Manual: `dw search TODO --json | jq '.results[].path'` end-to-end
- [ ] Follow-up discussion doc: NotebookLM-style synthesis + canvas on `dw` + Ask
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated

## Phase 5 — Electron Shell (L; Stage A after 1, full value after 3)

### Stage A — dev shell
- [ ] **First:** decide where the desktop dev loop lives (WSL2/WSLg flakiness — likely code in WSL, run on Windows) before writing shell code
- [ ] `apps/desktop/`: Electron main + preload; `contextIsolation: true`, `nodeIntegration: false`, sandboxed renderer; single-instance lock
- [ ] Backend lifecycle: spawn uvicorn on a free port, poll `/api/health` before showing window, kill child on quit, relaunch offer on crash
- [ ] Native folder picker via `dialog.showOpenDialog` IPC; web mode keeps `folder_picker.py`
- [ ] Window-state persistence (bounds, maximized) beside workspace restore
- [ ] `docsworkbench://` scheme registered (stub handlers; Phase 4 `dw edit` consumes later)
- [ ] Menu accelerators generated from the Phase 1 keyboard registry
- [ ] `justfile` `desktop` / `desktop-build` targets; `docs/3-dev/setup-guide.md` + CI updated together
- [ ] Verify Stage A: window only after health green; native vault pick; full read/search/compare/ask loop; no orphan uvicorn on quit; second launch focuses first; port-collision test (manual uvicorn on 8787)
- [ ] **Stage A closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated

### Stage B — packaged installers (parked until A + Phases 1–4 stable)
- [ ] PyInstaller sidecar — core API only; extras (`[docling]`, `[ocr]`, `[markitdown]`) stay pip-install
- [ ] electron-builder: Windows exe first, Linux AppImage second, macOS unsigned later
- [ ] Won't-Have confirmed: auto-update, code signing, crash reporting
- [ ] Verify Stage B: packaged app runs on a machine with no Python/uv/node
- [ ] **Stage B closeout:** entry appended to `CLOSEOUT-HANDOFF.md`; README status table updated
