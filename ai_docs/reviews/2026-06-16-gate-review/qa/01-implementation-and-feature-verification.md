# QA Verification — Implementation & Feature Claims

Date: 2026-06-16 · Stance: adversarial verification against the live repo · Verifier: QA subagent

Scope: verify or refute the technical and feature claims in
`../cto/TECHNICAL-CRITIQUE.md` and `../feature-comparison/zennotes-and-competitors.md`
against the working tree. Every verdict below is backed by a command, a file:line,
or a count.

---

## Summary Verdict Table

| # | Claim | Verdict | Evidence (short) |
|---|---|---|---|
| 1 | API test count ~426, suite passes | **REFUTED (number) / CONFIRMED (passes)** | `437 passed in 18.29s`; collect = `437 tests collected`. Real count is **437**, not 426. |
| 2 | God-files: useAppShellController ~898, readerResourceCacheStore ~899, lib/markdown/index ~951 | **CONFIRMED (exact)** | `wc -l` = 898 / 899 / 951 respectively. |
| 3 | No asserted web E2E test; screenshots only | **CONFIRMED** | No `@playwright/test`, no `.spec`/`.test` files, web `test` script = `tsc --noEmit`. `playwright/` is PNGs only. |
| 4 | `scan_fingerprint` slow-mount handling (scandir + short-TTL cache) | **CONFIRMED** | `vault.py:529-562` — TTL cache + single `os.scandir` pass. |
| 5 | markdown-render-cache / link-registry correctness finding is a real open note | **CONFIRMED** | `NOW.md:45` — `[HIGH] markdown render cache key ignores link-resolution registry`. |
| a | KaTeX / math rendering | **REFUTED (absent — claim was `❓`, now resolved ABSENT)** | No `katex`/`remark-math`/`rehype-katex` in `package.json` or `src`. |
| b | Hover-preview cards on wiki links | **PARTIAL** | `DocumentHoverPreview.tsx` exists but is wired ONLY to `ConnectionsPanel`, not document-body wiki links. |
| c | Searchable heading-jump palette vs only persistent outline | **REFUTED (palette EXISTS)** | `useCommandItems.ts:157-161` emits `Jump heading:` items → `reader.scrollToHeading`. Matrix understates this. |
| d | Settings search + font-family pickers | **PARTIAL** | Settings search CONFIRMED (`SettingsDialog.tsx:81-85`); font-family pickers ABSENT. |
| e | File lifecycle ops (rename/move/trash) backend + frontend wiring | **CONFIRMED (full UI coverage, not "partial")** | Backend `file_ops.py`; routes `main.py:477-521`; `lib/api.ts:272-281`; `useExplorerActions.ts`; `TreeContextMenu.tsx`. |
| f | `docsworkbench://` deep link functional vs stub | **CONFIRMED STUB** | `main.cjs:411` comment "Stub handler"; handler only surfaces+focuses window. |
| g | MCP server absent | **CONFIRMED ABSENT** | No MCP references anywhere under `apps/`. |

---

## Technical Claims — Detail

### 1. API test count — REFUTED on the number, CONFIRMED on passing

- `cd apps/api && uv run pytest --collect-only -q` → `437 tests collected in 0.42s`.
- `uv run pytest -q` → `437 passed in 18.29s`.
- The CTO doc states **"API: 426 pytest"** (line 84) and references a metadata
  track "411→426". The live suite is **437**, all passing. uv is available and
  the suite runs cleanly from this tree — it does NOT reproduce the
  "API test scripts fail from a clean uv install" note (that was about a clean
  `--extra dev` install, per `NOW.md:46-50`, not this populated tree).
- Verdict: backend trust is well-earned; **correct the count to 437.**

### 2. Web god-files — CONFIRMED exactly

```
898 features/workspace/useAppShellController.ts
899 features/reader-cache/readerResourceCacheStore.ts
951 lib/markdown/index.ts
```
All three match the CTO table to the line.

### 3. Web E2E gap — CONFIRMED (most important claim)

This is the load-bearing risk claim and it holds up under scrutiny:

- `apps/web/package.json`: no `@playwright/test` dependency; only `test` script is
  `"test": "tsc --noEmit"` — a type check, not a behavioral/asserted test.
- No `playwright*.config.*`, no `vitest.config.*`, no `*.spec.*` / `*.test.*` /
  `*.e2e.*` files under `apps/web/src` (or anywhere in the repo outside
  node_modules). `grep "from '@playwright/test'"` → zero hits.
- `apps/web/playwright/` contains only PNG screenshots and screenshot subfolders
  (`add-vault/`, `ide-explorer/`, `phase-5-tags-as-edges/`, `phase-6-faceted-filtering/`, …).
- Conclusion: there is **no asserted, runnable browser test with `expect()`**. Every
  refactor is validated by eyeball + screenshot. The "browser smoke test" gate is
  genuinely absent. CONFIRMED.

### 4. Performance landmine — CONFIRMED

`apps/api/docs_workbench_api/vault.py`:
- `_FINGERPRINT_TTL_S` env-tunable TTL (line 511), `_fingerprint_cache` +
  lock (512-513), `invalidate_scan_fingerprint` (516), `scan_fingerprint`
  serves from cache within TTL (529-542).
- `_compute_scan_fingerprint` uses a single `os.scandir` pass (546-562) with a
  comment explicitly about per-file `stat` cost ("hundreds of ms ... brief TTL
  coalesces the burst a single page load fires"). Matches the slow-mount story
  exactly. CONFIRMED.
- Note: the CTO's open question (cold scan + first read on a 10k-file slow-mount
  vault after metadata/facets) is a fair, unmeasured ask — I did not benchmark it
  (no slow mount available here), so that asterisk stands as genuinely unverified.

### 5. markdown-render-cache / link-registry note — CONFIRMED open

`NOW.md:44-52`: an adversarial Codex review surfaced
`[HIGH] markdown render cache key ignores link-resolution registry context`,
routed to `FE-PLAN.md Phase 5 gate + §6 risk row`. It is a real, tracked, open
correctness note (not resolved). CONFIRMED.

---

## Feature Claims — Detail

### a. KaTeX / math — ABSENT (resolves the `❓`)
No `katex`, `remark-math`, or `rehype-katex` in `apps/web/package.json`; no
`katex` token anywhere under `apps/web/src`. Math rendering is not shipped.

### b. Hover-preview cards on wiki links — PARTIAL
`apps/web/src/features/connections/DocumentHoverPreview.tsx` is a real, working
hover-preview component (polls the reader cache, renders a 480-char snippet on
hover). BUT its only consumer is
`features/connections/ConnectionsPanel.tsx:40` — it wraps **connection list
items**, not inline `[[wiki]]` links in the document body. So "lazy hover
previews" exist for the Connections panel, but the specific ZenNotes feature
"hover-preview cards on wiki links" is **not** wired to wiki links. PARTIAL.

### c. Searchable heading-jump palette — EXISTS (matrix understates)
`features/command-palette/useCommandItems.ts:157-161` maps the active document's
headings into command-palette items labeled `Jump heading: <title>` that call
`reader.scrollToHeading(heading)`. The feature matrix marks this `🟨` /
"searchable heading-jump palette `❓`" — but it is shipped inside the Cmd/Ctrl+K
palette. This row should be upgraded from `❓`/partial toward shipped.

### d. Settings search + font-family pickers — PARTIAL
- Settings search: CONFIRMED. `features/settings/SettingsDialog.tsx:77-85` —
  a "Search settings..." input with a Search icon and `aria-label="Search settings"`.
- Font-family pickers: ABSENT. No `font-family` / `fontFamily` / `typeface` /
  `uiFont` / `monoFont` controls under `features/settings`. The `🟨` on the font
  row resolves to: measure/width modes shipped, font-family pickers absent.

### e. File lifecycle ops — CONFIRMED, full front-to-back UI coverage
The matrix calls this `🟨` "UI coverage partial." That **understates** it:
- Backend `apps/api/docs_workbench_api/file_ops.py`: `move_file` (118),
  `copy_file`/duplicate (141), `create_directory` (159), `write_file` (186),
  `delete_file` (230) — with sidecar rewrite, recents/pins rewrite, conflict
  detection.
- Routes `main.py:477-521`: `/api/files/move`, `/rename`, `/copy`, `/delete`
  (+`/write`, `/open`).
- Web client `apps/web/src/lib/api.ts:272-281`: `renameFile`, `copyFile`,
  `deleteFile` (+ `createFolder`, `writeFileContent`).
- UI wiring: `features/explorer/useExplorerActions.ts` consumes those (rename 76,
  remove/delete 99, duplicate 118), surfaced through a real right-click context
  menu (`features/explorer/TreeContextMenu.tsx`, `components/DocumentTree.tsx:196`)
  and consumed by `AppShellSourceColumn.tsx` / `useAppShellController.ts`.
- There is no dedicated "Trash bucket" (delete is a real filesystem delete, not a
  trash-folder move) — that nuance is fair. But rename/move/duplicate/create/delete
  all have working UI. Stronger than `🟨`.

### f. `docsworkbench://` deep link — CONFIRMED STUB
`apps/desktop/main.cjs`: `registerDeepLink` registers the protocol
(`setAsDefaultProtocolClient`, 400-402), and `open-url`/`second-instance` handlers
exist (491, 498). But `handleDeepLink` (411) is explicitly commented
`// Stub handler — Phase 4 `dw edit` consumes this later. For now: surface + focus.`
— it only restores/focuses the window; it does NOT navigate to a doc. So:
protocol registration is real, payload handling is a stub. The matrix's `🟨`
"stub" is accurate.

### g. MCP server — CONFIRMED ABSENT
No `mcp`, `model context protocol`, or `@modelcontextprotocol` references under
`apps/` (Python, TS, or JSON). The CEO/feature doc's "MCP server ❌ — highest-leverage
missing integration" is correct.

---

## Claims found WRONG or OVERSTATED (for the main agent to correct)

1. **API test count is 437, not 426** (CTO doc line 84). Suite passes cleanly. The
   "411→426" framing and the "tests fail from clean uv install" implication should
   be updated — from this tree, `uv run pytest -q` → `437 passed`.
2. **Searchable heading-jump palette is shipped**, not `❓`/partial. It lives in the
   Cmd/Ctrl+K command palette (`useCommandItems.ts:157-161`). Feature matrix row A.5
   "Outline (jump palette + persistent panel)" should move toward ✅.
3. **File lifecycle ops are full front-to-back with a context-menu UI**, not `🟨`
   "UI coverage partial." Only the literal "Trash bucket" semantic is missing
   (delete is a hard delete). Matrix row A.3 understates this.
4. **Settings search exists** (`❓` → ✅). Only the font-family picker half of that
   row remains absent.

## Claims CONFIRMED exactly as written (no correction needed)

- God-file line counts (898 / 899 / 951).
- No asserted web E2E test — the single most important risk claim — holds.
- scan_fingerprint scandir + TTL cache.
- markdown render-cache / link-registry open HIGH note.
- KaTeX absent, hover-preview not on wiki links, font-family pickers absent,
  deep-link is a stub, MCP absent.

## Not independently verifiable here
- CLI `dw` test suite "covered" (not run in this pass).
- Slow-mount cold-scan re-measurement after metadata/facets (no slow mount
  available; the CTO's asterisk legitimately remains open/unmeasured).
