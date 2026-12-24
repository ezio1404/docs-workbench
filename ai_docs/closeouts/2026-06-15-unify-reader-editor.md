# Closeout — Unify Reader + Editor into one CodeMirror workspace

**Date:** 2026-06-15
**Status:** Done — all 6 phases (A–F) complete, browser-verified; track closed.

## Scope

Reversed ADR-005's "Reader stays read-only forever" separation (owner decision)
and merged the read-only Reader and the standalone CodeMirror-6 Editor into **one
in-place document workspace** with an **Editor / Split / Preview** toggle.

- Default mode = **Editor**; user-selectable default in Settings → Editor;
  per-tab mode persists across reload.
- Editor = CM6 source; Split = source + live rendered preview; **Preview = the
  real Reader surface** (annotations / outline / about anchor there and
  re-validate on save).
- Office/view-only formats (PDF/DOCX/XLSX/CSV/HTML) stay view-only — no toggle.
- Standalone `editor` route/page, the Editor nav tab, and the `editor-enabled`
  flag removed → editing is default-on for `.md`/`.txt`. Closing a doc tears
  down its editor session with an unsaved-changes confirm.
- Reused, not rebuilt: `EditorPane` (CM6), `renderMarkdownWithMetadata`
  (preview), `useEditorSave` (API write loop). **No backend changes.**

Conflict surfaced before any code: the request was the alternative ADR-005 had
explicitly rejected; recorded the reversal in **ADR-010 (supersedes ADR-005;
ADR-006/Electron left untouched)**.

## Changed files (highlights)

- Decision/docs: `docs/2-architecture/adr/010-unified-reader-editor-workspace.md`
  (new), `005-*` + ADR `README.md` (Superseded), `docs/1-product/prd.md`,
  `docs/1-product/acceptance-criteria.md`, `DECISIONS.md`, `NOW.md`.
- Web (new): `apps/web/src/features/editor/{EditableDocumentBody,editorPreview,
  EditorConflictDialog}.tsx`.
- Web (changed): `apps/web/src/features/editor/{EditorProvider,editorPersistence,
  EditorWorkspace(deleted)}`, `routes/EditorRoute.tsx (deleted)`,
  `components/reader/ReaderPage.tsx`, `components/{WorkspacePageTabs,
  AppShellHeader,AppShellSourceColumn}.tsx`,
  `features/settings/{SettingsDialog,SettingsProvider}`,
  `features/workspace/{useAppShellController,WorkspaceProvider}`,
  `features/command-palette/useCommandItems.ts`,
  `lib/{workbench,urlState}`, `routes/{router,routePreload,searchValidators}`,
  `features/persistence/workspaceStorage.ts`.

Full per-file, per-phase detail is in the workstream record (see Source of truth).

## Verification

- Web `pnpm run lint` (line limits + `tsc --noEmit`) and `vite build` green at
  every phase and final.
- Browser (chrome-devtools, real dev stack + ai_docs vault): default Editor,
  all three modes, per-tab persistence, view-only gating, no Editor nav tab,
  editing default-on with the flag cleared. **End-to-end save round-trip** on a
  throwaway `.md` wrote to disk (`EDITED_BY_TEST_42`); **dirty-close confirm**
  cancel kept the tab, proceed discarded (unsaved edit never hit disk). Zero
  console errors. Screenshots in `apps/web/playwright/unify-reader-editor/`.
- A QA sub-agent reviewed each phase's diff + closeout (A PASS-WITH-NITS — doc
  artifact only; B–F PASS).
- `apps/api/` untouched (API source changes present in the working tree predate
  this session); Python suite unaffected, not re-run.

## Source of truth

- `docs/2-architecture/adr/010-unified-reader-editor-workspace.md` — the decision.
- `ai_docs/_DONE/unify-reader-editor/` — phase plan (`README.md`) + per-phase
  `CLOSEOUT-HANDOFF.md`; mirrored in `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`
  (row: Done).

## Remaining risk / follow-ups (non-blocking)

- `EDITOR_VIEWPORT` is a fixed-height calc (`h-[calc(100vh-13rem)]`); a later
  layout pass could make the editor pane true flex-fill.
- Annotation re-anchoring stays v1 "stale-flag on save, never delete" (smarter
  re-anchoring deferred per ADR-010).
- The Phase-B `openEditorTab` content-seed param is an unused forward hook until
  `ReadResult.mtime_ns` is precision-preserved (today it's a rounded number, so
  the surface opens the editor tab via the precision-safe fetch path).
- Not committed: all changes are in the working tree on `main`.
