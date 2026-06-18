# Phase 3 Addendum — Editor "Preview" layout mode

Date: 2026-06-14
Status: **Done — implemented & browser-verified 2026-06-14**
Extends: `PHASE-3-editor-workspace.md` (Editor workspace, CodeMirror 6)
Size: S
Flag: `docs-workbench.editor-enabled` (unchanged)

Add a third layout to the Editor workspace so the toggle reads
**Editor | Split | Preview**. CodeMirror stays the editing surface (Editor +
the left half of Split); the existing `EditorPreview` — which already reuses the
Reader's `renderMarkdownWithMetadata` pipeline — becomes the full-width surface
in Preview mode. No Reader changes, no backend changes, no new dependencies.

## CPO decision

Users editing Markdown want to read the rendered result full-width without
keeping the source pane open, alongside the existing source-only and
side-by-side modes. Additive, low-risk, flag-gated.

## CTO decisions

- **Reuse the one renderer.** Preview is rendered HTML from `lib/markdown`
  (`renderMarkdownWithMetadata`), the same consumer Split already uses. We do
  **not** unify the display UI on CodeMirror: CodeMirror = source, shared
  renderer = preview, Reader = reading + non-text formats (PDF/DOCX/sheets).
- **Stay inside `features/editor/`.** Two files change:
  `editorPersistence.ts` and `EditorWorkspace.tsx`.
- **Label vs. stored value.** The "Source" button is relabelled **Editor**, but
  the persisted layout value stays `"source"` — no migration. New value
  `"preview"` is added; default remains `"source"`.

## Steps

1. `editorPersistence.ts` — extend `EditorLayout` to
   `"source" | "split" | "preview"`; relax the parse guard (line ~54) to accept
   `"split"` and `"preview"`, defaulting to `"source"`.
2. `EditorWorkspace.tsx` — preview freshness: a `showsPreview` boolean
   (`layout === "split" || layout === "preview"`) drives both the seed effect
   (~`:167`) and `handleDocChanged` (~`:177`) so `previewContent` stays current.
3. `EditorWorkspace.tsx` — toggle UI: relabel Source → **Editor**; add a third
   **Preview** button (lucide `Eye`) wired to `setLayout("preview")`.
4. `EditorWorkspace.tsx` — render branch: hide `EditorPane` in `preview`;
   show `EditorPreview` full-width for `preview`, side-by-side for `split`;
   the editor column is full width only in `source`.
5. Guards: Preview shows nothing/placeholder when no tab is open or the active
   tab is not `ready`, mirroring the Split preview gate.

## Verification

- `just lint` + `just smoke` (web) stay green.
- Browser (CDP, chromium on :9222): open a `.md`, cycle Editor → Split →
  Preview; confirm Preview renders full-width formatted Markdown, edits made in
  Editor appear after switching to Preview, and frontmatter is stripped in
  Preview (matches Split). Screenshot under `playwright/`.
- Reload and confirm a persisted `preview` layout rehydrates.

## Risks / open questions

- Stale preview on `source → preview`: the seed effect must re-run on that
  transition (reads `session.view` if present, else `initialContent`).
- Label/stored-value drift is intentional (comment it so it isn't "fixed").
- No keyboard accelerator for layout switching in this change (toolbar-only);
  revisit if requested.

## Verification result (2026-06-14)

- `tsc --noEmit` (lint) + `pnpm smoke` (build) green.
- Browser via CDP: toggle renders **Editor | Split | Preview**; Split shows both
  panes; Preview is full-width (738px) with the editor pane mounted-but-hidden.
- Edit-reflection: typed `# PREVIEW_SYNC_MARKER_42` in Editor, switched to
  Preview → it rendered as the H1, confirming the source→preview seed reads the
  live CM6 view (the stale-preview risk is resolved by keeping the pane mounted).
- `layout: "preview"` persists to the editor localStorage slice.
- Screenshots under `apps/web/playwright/editor-mode-{1-editor,2-split,3-preview,4-preview-edit-synced}.png`.
- Files changed: `editorPersistence.ts`, `EditorWorkspace.tsx` (no backend, no new deps).
