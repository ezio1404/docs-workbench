# Unify Reader + Editor — Closeout & Handoff

One accumulating entry per **completed** phase (single file by design — do not
create per-phase files). Newest at the bottom.

---

## Phase A — Decision records & living docs · CLOSED 2026-06-15

**Status:** Done (no code).

**Scope:** Record the owner's reversal of ADR-005's Reader/Editor separation and
align all living product/architecture docs with the unified document workspace,
before any code lands.

**Changed files:**
- `docs/2-architecture/adr/010-unified-reader-editor-workspace.md` — **new
  ADR-010** (Accepted 2026-06-15, supersedes ADR-005). Decision: one unified
  document workspace; `.md`/`.txt` edit in place via CM6 Editor/Split/Preview
  (default Editor, user-selectable default); office formats view-only; anchors
  re-validate on save; saves via API; right column keeps panels.
- `docs/2-architecture/adr/005-editor-workspace-codemirror.md` — status →
  **Superseded by ADR-010**; added a superseded note at the top (body kept as
  history).
- `docs/2-architecture/adr/README.md` — index: ADR-005 marked Superseded by
  #010; added missing ADR-009 row and the new ADR-010 row.
- `docs/1-product/prd.md` — must-have rewritten to in-place editing in the
  unified workspace (was "separate Editor workspace … Reader read-only,
  ADR-005"); Won't-Have note updated (retired by ADR-005, then unified by
  ADR-010).
- `docs/1-product/acceptance-criteria.md` — "Editor Workspace (ADR-005)" section
  retitled and rewritten to "Unified Document Workspace (ADR-010)": default
  Editor mode, default-mode setting, office Preview-only, save-refreshes-preview,
  anchors re-validate on save; dropped the flag-off byte-for-byte criterion.
- `ai_docs/_ONGOING/zennotes-evolution/README.md` — decision-summary
  "Reader/Editor separate, read-only forever" bullet struck through with the
  2026-06-15 reversal note.
- `DECISIONS.md` — new 2026-06-15 row (unify; reuse existing CM6/preview/save;
  phased behind flag).
- `ai_docs/____Tracking/implementation-ledger.md` — new "In Progress" row for
  this workstream.
- `ai_docs/_ONGOING/unify-reader-editor/README.md` + this file — initiative
  folder created.

**Deviation from approved plan:** the plan text said "supersede ADR-005/006."
On reading ADR-006 it is the **Electron desktop shell** decision, unrelated to
the Reader/Editor split. Only **ADR-005** encodes the read-only invariant, so
only ADR-005 is superseded; ADR-006 stays Accepted. The plan also referenced
appending to the zennotes-evolution closeout; instead this is tracked in a new
`_ONGOING/unify-reader-editor/` folder (mirrors the repo's per-initiative
convention) since the zennotes plan is a separate, mostly-closed workstream.

**Verification:** docs-only; no lint/smoke/tests run. Cross-references between
ADR-010 ↔ ADR-005 ↔ index ↔ PRD ↔ acceptance ↔ DECISIONS ↔ ledger checked for
consistency by inspection.

**Source of truth:** ADR-010 for the decision; this folder's README for the
phase plan; `~/.claude/plans/create-the-plan-the-soft-muffin.md` for the full
approved plan.

**Remaining risk:** none for Phase A (docs only). The substantive risks land in
Phases B–C (anchor re-validation against the preview DOM with a live CM6 buffer;
folding two providers into one tab source of truth without regressing scroll
restore / workspace snapshot / URL state).

**Handoff → Phase B:** unify the open-tab list + `activePath` into one source of
truth both Reader read-state and CM6 sessions consume; create the CM6
`EditorSession` lazily per tab; add per-tab mode + a default-mode user setting
(`SettingsDialog` + `workspaceStorage`/`editorPersistence`).

---

## Phase B — Unified document/tab model (model groundwork) · CLOSED 2026-06-15

**Status:** Done; web `lint` + `smoke` green.

**Scope:** The provider/persistence/settings groundwork the unified surface needs:
per-tab mode, a user-selectable default document mode (default = Editor), and a
seedable lazy CM6 session — without changing any existing page's behavior yet.

**Changed files:**
- `apps/web/src/features/editor/editorPersistence.ts` — exported
  `normalizeLayout(value)`; added `modeByPath: Record<string, EditorLayout>` to
  `StoredEditorState` (+ `DEFAULT_EDITOR_STATE`, load/save round-trip, defensive
  parse); new device-level **default document mode** pref under
  `docs-workbench.default-doc-mode.v1` (`loadDefaultDocumentMode` /
  `saveDefaultDocumentMode`, default `"source"` = Editor).
- `apps/web/src/features/editor/EditorProvider.tsx` — new `defaultMode` state
  (init from `loadDefaultDocumentMode`) + `setDefaultMode` (persists);
  `modeByPath` state + `getMode(path)` (per-tab mode ?? default) +
  `setMode(path, mode)`; hydrate/persist `modeByPath` in the existing
  effects; `openEditorTab(path, seed?)` accepts an optional
  `{content, mtimeNs}` seed so the unified surface can hand CM6 the content the
  reader already loaded (no refetch); `closeEditorTab` drops the tab's mode;
  context type + value + deps extended.
- `apps/web/src/features/settings/SettingsProvider.tsx` — `SettingsCategoryId`
  gained `"editor"`.
- `apps/web/src/features/settings/SettingsDialog.tsx` — new **Editor** category +
  `EditorPanel` with a "Default document mode" segmented control (Editor / Split
  / Preview) wired to `useEditor().defaultMode` / `setDefaultMode`.

**Deviation from plan:** the plan listed "single source of truth for open
tabs + `activePath`" under Phase B. That refactor is only observable/verifiable
once the unified surface renders, so it moves to **Phase C** (which absorbs
`EditorWorkspace` and drives the surface off the reader's tabs). Phase B delivers
the model pieces that unification needs: per-tab mode, the default-mode setting,
and seedable lazy session opening. No behavior change to Reader/Editor pages yet;
the new setting is the only user-visible addition.

**Verification:** `node tools/check-web-file-lines.cjs` pass (features ≤ 900,
components ≤ 500); `tsc --noEmit` clean; `vite build` green (only the pre-existing
advisory chunk-size warning). Not browser-verified — no rendered surface consumes
the new APIs until Phase C; the Settings → Editor control will be exercised in
the Phase C/F browser pass.

**Source of truth:** ADR-010; `editorPersistence.ts` for persistence keys/shapes.

**Remaining risk:** none new in isolation. `layout`/`setLayout` (global) and the
new per-path `getMode`/`setMode` coexist transitionally; Phase C removes the
global `layout` + `EditorWorkspace` so there is one mode notion.

**Handoff → Phase C:** build `DocumentWorkspace` (middle column) that drives off
the reader's active document + tabs as the single source of truth: editable
`.md`/`.txt` → CM6 (`EditorPane`) / preview (`ReaderDocumentSurface`) / split by
`getMode(path)`, seeding the session via `openEditorTab(path, {content,
mtimeNs})` from the loaded `ReadResult`; office formats → Preview-only (toggle
hidden); merge the Reader + Editor tab strips into one.

---

## Phase C — Unified middle surface · CLOSED 2026-06-15

**Status:** Done; web `lint` + `smoke` green; **browser-verified** (CDP).

**Scope:** Render the unified editing surface in place of the read-only Reader
body for editable docs, driven off the reader's active document. Three modes
(Editor / Split / Preview), default Editor, behind the `editor-enabled` flag.

**Changed files:**
- `apps/web/src/features/editor/editorPreview.tsx` — **new**: `EditorPreview`
  (live rendered preview of a CM6 buffer) + `stripFrontmatter`, extracted from
  `EditorWorkspace`.
- `apps/web/src/features/editor/EditorConflictDialog.tsx` — **new**:
  `EditorConflictDialog` (+ `conflictMessage`), extracted from `EditorWorkspace`.
- `apps/web/src/features/editor/EditableDocumentBody.tsx` — **new**: the unified
  body. Editor → `EditorPane`; Split → `EditorPane` + live `EditorPreview`;
  Preview → the passed-in Reader surface. Mode from `getMode(path)` via the
  toolbar toggle (`setMode`); opens/activates the editor tab with
  `openEditorTab(path)`; registers the Mod+S save handler; Save button gated on
  dirty; conflict dialog. CM6 pane kept mounted (hidden) in Preview so unsaved
  edits survive a toggle.
- `apps/web/src/components/reader/ReaderPage.tsx` — builds the Reader surface as
  a node; for `editorEnabled && editable(.md/.txt) && !viewOnly` renders
  `<EditableDocumentBody preview={readerSurface}/>`, else the surface as before.
- `apps/web/src/features/editor/EditorWorkspace.tsx` — refactored to import the
  shared `EditorPreview`/`EditorConflictDialog` (removed its local copies);
  dropped now-unused imports.

**Key design decisions:**
- **Preview = the real Reader surface** (annotations/bookmarks/outline anchor
  there, refreshes on save); **Split's right pane = the lightweight live
  `EditorPreview`** (reflects unsaved edits as you type); **Editor = CM6**. This
  keeps annotations working (ADR-010: anchors operate on Preview, re-validate on
  save) while giving live in-edit feedback in Split. The Phase-A acceptance
  criterion was reworded to match (Split=live, Preview=saved/refresh-on-save).
- **mtime safety:** the tab is opened via the fetch path (`readFileContent`,
  precision-preserved string token), **not** seeded from `ReadResult.mtime_ns`
  (a rounded number — would cause spurious 409s). The Phase-B `openEditorTab`
  seed param stays a forward hook for when `ReadResult` preserves precision.
- **Layout:** the editor/split panes are height-bounded (`EDITOR_VIEWPORT` =
  `h-[calc(100vh-13rem)]`, CM6 scrolls internally) instead of refactoring the
  `<main>`/`ReaderTabs` flex chain, so the Reader's page-scroll + per-path
  scroll-restore (on `readerScrollRef`) stay intact in Preview/view-only.

**Deviation from plan:** the plan called for a `DocumentWorkspace` that fully
absorbs `EditorWorkspace` and merges the two tab strips. Implemented as
`EditableDocumentBody` embedded in `ReaderPage` (reuses the reader's existing tab
strip = the single source of truth, so no strip merge needed). `EditorWorkspace`
+ the standalone `editor` route still exist; they are removed in **Phase E**.

**Verification:** `node tools/check-web-file-lines.cjs` pass; `tsc --noEmit`
clean; `vite build` green. Browser (chrome-devtools on the running dev stack,
ai_docs vault): a `.md` opens in **Editor** by default (CM6 source, syntax
highlighted); **Split** shows source + live rendered preview; **Preview** shows
the full Reader surface (About panel, mermaid Code/Diagram, pagination, outline);
**per-tab mode persisted** (reopening the doc restored its last mode = Preview,
over the Editor default); a `.html` (view-only) shows **no** toggle and **no**
CM6 editor; Save is disabled when not dirty; **zero console errors/warnings**.
Screenshots in `apps/web/playwright/unify-reader-editor/` (`c1-editor-mode`,
`c2-split-mode`, `c3-preview-mode`). The dirty→save→disk round-trip is reused
verbatim from Phase 3 (not re-written here); it will be re-exercised on a
throwaway file in the Phase F end-to-end pass to avoid mutating real docs.

**Source of truth:** ADR-010; `EditableDocumentBody.tsx` for the surface.

**Remaining risk:** (1) editable docs now create an editor tab/session per
opened reader doc; closing a reader tab does not yet close its editor session
(stale dirty buffers possible) — wire in Phase D/E. (2) Two mode notions still
coexist (global `layout`/`EditorWorkspace` vs per-path `getMode`); Phase E
removes the former. (3) `EDITOR_VIEWPORT` is a fixed calc approximation; a later
layout pass could replace it with true flex-fill.

**Handoff → Phase D:** confirm/adjust the right-column panels against the unified
active doc across modes; wire reader-tab close → editor-tab close so dirty
buffers don't leak; ensure annotation re-validation on save surfaces in the
Annotations panel.

---

## Phase D — Right column binding & tab-close sync · CLOSED 2026-06-15

**Status:** Done; web `lint` + `smoke` green; browser-verified (CDP).

**Scope:** Ensure the right-column panels work against the unified active document
across all modes, and stop in-place editor sessions from leaking after their
document tab closes.

**Outcome on the panels (no code needed):** the right rail (Outline / Annotations
/ Bookmarks / Library / Connections) already binds to the reader's
`activeDocument`, which is unchanged by the unified surface — Preview *is* the
Reader surface, and Editor/Split keep the same active document. The Phase C
browser pass already showed all panels rendering/binding across Editor, Split,
and Preview (Outline headings, About panel, Connections), so no panel code
changed. Annotation re-validation on save is the existing
`refreshReaderAfterSave` (`useEditorSave`) + Phase-2 anchor stale-flagging, reused
unchanged.

**Changed files (tab-close sync):**
- `apps/web/src/features/editor/EditorProvider.tsx` — new `closeAllEditorTabs()`
  (clears sessions, `modeByPath`, tabs, activePath) added to the context type,
  value, and deps.
- `apps/web/src/features/workspace/useAppShellController.ts` — destructure
  `closeEditorTab` / `closeAllEditorTabs` / `tabs` from `useEditor`; new
  `handleCloseReaderTab` / `handleCloseAllReaderTabs` that close the matching
  editor session(s) alongside the reader tab(s), each guarded by a
  `window.confirm` when the editor buffer is dirty (no silent edit loss); wired
  to the reader tab strip's `onCloseTab` / `onCloseAll`. The existing
  `useReaderLifecycle` close logic (URL cleanup) still runs (the wrappers call
  it).

**Verification:** line check + `tsc --noEmit` clean; `vite build` green. Browser
(CDP): closed a clean document tab → it was removed and its editor session torn
down with **no console errors** (no confirm shown since the buffer was clean);
panels confirmed across modes in Phase C. The dirty-buffer `confirm` path is
straightforward branch logic exercised in the Phase F end-to-end pass (needs a
dirty buffer, deferred to avoid mutating real files here).

**Source of truth:** ADR-010; `useAppShellController.ts` for the close wiring.

**Remaining risk:** none new. The dirty-confirm branch is untested in-browser yet
(Phase F). Two mode notions still coexist until Phase E removes the standalone
editor page.

**Handoff → Phase E:** collapse the standalone `editor` route + `EditorWorkspace`
into the unified page; remove the Editor nav tab + its command-palette items;
retire the `editor-enabled` gate so in-place editing is the default; repoint
`handleEditInWorkbench` (currently still switches to the `editor` page) at the
reader; migrate/retire the persisted editor slice as needed.

---

## Phase E — Routing / nav / flag cleanup · CLOSED 2026-06-15

**Status:** Done; web `lint` + `smoke` green; browser-verified (CDP).

**Scope:** Make in-place editing the default and remove the now-redundant
standalone Editor page, its route/nav/palette entries, and the `editor-enabled`
flag.

**Changed / deleted files:**
- **Deleted** `apps/web/src/features/editor/EditorWorkspace.tsx` and
  `apps/web/src/routes/EditorRoute.tsx` (the standalone page).
- `apps/web/src/features/editor/editorPersistence.ts` — removed
  `EDITOR_FLAG_KEY`, `loadEditorEnabled`, `saveEditorEnabled`.
- `apps/web/src/features/editor/EditorProvider.tsx` — removed `enabled` /
  `setEnabled` (state, context type, value, deps, imports).
- `apps/web/src/routes/router.tsx` — removed the `editor` route.
- `apps/web/src/routes/routePreload.ts` — removed the `editor` preload branch +
  `/editor` from the target union.
- `apps/web/src/lib/workbench.ts` — `WorkspacePage` drops `"editor"`; `pageLabel`
  drops its branch.
- `apps/web/src/features/persistence/workspaceStorage.ts` — `WORKSPACE_PAGES`
  drops `"editor"`.
- `apps/web/src/features/workspace/WorkspaceProvider.tsx`,
  `apps/web/src/lib/urlState.ts`, `apps/web/src/routes/searchValidators.ts` —
  removed `"editor"`/`"e"`/`"/editor"` page mappings.
- `apps/web/src/components/WorkspacePageTabs.tsx` — removed the Editor nav tab
  (`editorPage`), the `editorEnabled` prop, the 5-col layout (now always 4), and
  the unused `SquarePen` import.
- `apps/web/src/components/AppShellHeader.tsx` — removed the `editorEnabled` prop
  + pass-through.
- `apps/web/src/components/AppShellSourceColumn.tsx` — tree context menu no
  longer gates on `editorEnabled` (only `isEditablePath`); prop removed.
- `apps/web/src/components/reader/ReaderPage.tsx` — editable gate drops
  `editorEnabled`; removed the now-redundant "Edit in Workbench" toolbar button
  (+ `editorEnabled`/`onEditInWorkbench` props, unused `FilePen` import).
- `apps/web/src/features/command-palette/useCommandItems.ts` — removed the
  "Enable/Disable Editor workspace" command; "Edit current file in Workbench" →
  "Edit current file" (no flag reference); `editor` config trimmed to
  `openInEditor`.
- `apps/web/src/features/workspace/useAppShellController.ts` — dropped
  `enabled`/`setEnabled` from `useEditor`; `handleEditInWorkbench` now
  `activateWorkspacePage("reader")`; removed `editorEnabled` from header,
  source-column, and reader pageProps, and `onEditInWorkbench` from reader
  pageProps; trimmed the command-palette `editor` config.

**Verification:** line check + `tsc --noEmit` clean; `vite build` green. Browser
(CDP): the workspace nav now shows **Reader / Compare / Search / Ask** (no Editor
tab); with `docs-workbench.editor-enabled.v1` **removed** from localStorage, a
`.md` still opens in **Editor mode by default** with the Editor/Split/Preview
toggle — confirming the flag is retired; per-tab mode **persists across a full
reload** (`editor.v1` slice carries `modeByPath`); the view-only `.html` creates
no editor tab; **zero console errors**. Screenshot
`apps/web/playwright/unify-reader-editor/e1-no-editor-tab-default-on.png`.

**Deviation from plan:** none material. The "Edit in Workbench" affordance is
retained only as the tree right-click + a command-palette item (repointed to open
the doc in the reader, which now edits in place); the redundant reader-toolbar
button was removed. The `editor` route is fully gone (not redirected); old
`/editor` deep links fall through to the index redirect.

**Source of truth:** ADR-010; `router.tsx` + `lib/workbench.ts` for the page set.

**Remaining risk:** persisted state with `activePage: "editor"` from before this
change is coerced to `reader` by `isWorkspacePage`/`pageFromParam` (verified by
inspection). No other known risk.

**Handoff → Phase F:** full `just lint` + `just smoke` (web) and the API test
suite; end-to-end browser pass including a real edit→save→preview-refresh on a
**throwaway** file (and the dirty-close confirm); update roadmap/ledger status to
complete.

---

## Phase F — Final verification · CLOSED 2026-06-15

**Status:** Done — track complete.

**Scope:** Full-suite gates + an end-to-end browser pass exercising the real
save/disk round-trip and the dirty-close guard that earlier phases deferred.

**Verification:**
- Web `pnpm run lint` (line check + `tsc --noEmit`) green; `vite build` green.
- **API untouched:** zero edits under `apps/api/` this session (the API files
  shown as modified in `git status` predate this work — they were already in the
  working tree at session start), so the unification is web-only and the Python
  suite is unaffected; not re-run.
- **End-to-end save round-trip (CDP, real file):** created a throwaway
  `zz-unify-editor-test.md` in the vault; it opened in **Editor** mode by default
  and auto-appeared in the tree (vault watch). Typed into CM6 → Save enabled +
  tab dirty → clicked Save → **the file on disk gained the edit**
  (`EDITED_BY_TEST_42`) and the button returned to "Saved"/disabled.
- **Dirty-close guard:** edited again (dirty), clicked the tab's close →
  `window.confirm("Discard unsaved changes in zz-unify-editor-test.md?")`:
  **cancel kept the tab open**; **proceed closed it** and the discarded edit
  (` MORE`) **never reached disk** (disk still showed only the saved
  `EDITED_BY_TEST_42`). Throwaway file deleted; **no console errors** throughout.

**Whole-feature acceptance (cumulative across phases, all browser-verified):**
default **Editor** mode; **Editor/Split/Preview** toggle; Split live preview;
Preview = the annotation-bearing Reader surface; per-tab mode persists across
reload; office/view-only formats stay view-only (no toggle/editor); no standalone
Editor page or nav tab; editing default-on with the flag retired; save via API
with disk write + reader-cache refresh; dirty-close confirm.

**Source of truth:** ADR-010; `ai_docs/_ONGOING/unify-reader-editor/` for the
phase record.

**Remaining (non-blocking) follow-ups:** (1) `EDITOR_VIEWPORT` fixed-height calc
could become true flex-fill in a later layout pass; (2) annotation re-anchoring
on save is still the v1 "stale-flag, never delete" stance (smarter re-anchoring
deferred per ADR-010); (3) the Phase-B `openEditorTab` seed param is an unused
forward hook until `ReadResult.mtime_ns` is precision-preserved.
