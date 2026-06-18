# ADR-010: Unified Reader/Editor Workspace (CodeMirror 6 in place)

**Date:** 2026-06-15
**Status:** Accepted (2026-06-15)
**Supersedes:** ADR-005

---

## Context

ADR-005 (Accepted 2026-06-12) made Markdown/text editing a scoped Must-Have but
deliberately confined it to a **separate Editor workspace**, with the Reader
"read-only as a stated invariant." Its rejected-alternatives table called out
"Edit/Split/Preview toggle on Reader tabs (ZenNotes-style in-place editing)" and
rejected it to protect annotation anchors, scroll restore, and `App.tsx` debt.

That separation shipped (Phase 3 + the Preview-mode addendum): a CodeMirror 6
surface (`features/editor/`) with an **Editor | Split | Preview** toggle behind
the `editor-enabled` flag, reached only by an explicit "Edit in Workbench" hop.

In use, the mandatory Reader→Editor hop is friction for the primary loop —
reading a note and fixing it in place. The owner has decided the in-place
editing experience is worth reversing the invariant. The building blocks already
exist and are reused, not rebuilt:

- CM6 host with the one-`EditorView`-per-tab invariant (`EditorPane.tsx`).
- The shared markdown renderer used for preview (`renderMarkdownWithMetadata`).
- The API-mediated save loop with 409 conflict handling and reader-cache refresh
  (`useEditorSave.ts`), plus Phase-2 incremental indexing + anchor stale-flagging
  on write.

This ADR does **not** touch ADR-006 (Electron shell), which is independent.

---

## Decision

1. **One workspace surface.** The Reader and the standalone Editor merge into a
   single document surface in the middle column. Opening a document no longer
   requires a page hop; editing is in place.
2. **Editable surface = `.md`/`.txt`** (via `isEditablePath`). These render in a
   CM6 source editor with an **Editor | Split | Preview** toggle. Office/
   view-only formats (PDF/DOCX/XLSX/CSV/HTML) keep their read-only viewers and
   show Preview only — the toggle is hidden.
3. **Default mode = Editor**, overridable by a user setting (default document
   mode: Editor / Split / Preview). A tab's last-used mode persists and wins
   over the default once the tab is touched.
4. **Annotation/bookmark anchors re-validate on save**, not live. This keeps
   ADR-005's v1 anchor stance (stale-flag on save, never silently delete) as the
   single well-defined invalidation point — now a save within the same surface
   rather than across two.
5. **Saves still go through the API** (`POST /api/files/write`, expected-mtime
   check); the frontend never writes files directly.
6. **The right column keeps its panels** (Outline / Annotations / Bookmarks /
   Library / Connections), bound to the unified active document across modes.

---

## Reasons

- The explicit hop contradicted the product's primary loop (read → fix → read);
  removing it is the whole point of adopting CM6.
- Everything needed already exists behind the flag; unification is a wiring and
  state-ownership change, not new editor machinery.
- Re-validate-on-save was already ADR-005's accepted anchor stance; keeping it
  means the anchor risk does not grow — edits still only invalidate at a save.
- One surface removes the "two workspaces show the same file" freshness seam
  that ADR-005 listed as a trade-off.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Keep ADR-005 (separate Editor workspace, Reader read-only forever) | The mandatory Reader→Editor hop is the friction this change exists to remove; owner has reversed the invariant |
| Unify the entry only (route `.md` into the Editor page, keep providers fully separate) | Still two surfaces under the hood; tab/active state stays duplicated and the freshness seam remains |
| Live anchor re-validation while editing | No real usage data yet; per-keystroke re-anchoring is complex and was already deferred in ADR-005 |
| Make office formats editable too | Unchanged from ADR-005: view-only office support is the moat, not a gap |

---

## Consequences

**Positive:**
- Read and edit are one surface; no page hop. Editing becomes the default for
  `.md`/`.txt` (Editor mode), one toggle from rendered Preview.
- The CM6 component, preview renderer, and save loop are reused as-is.
- The duplicate Reader/Editor tab + freshness machinery collapses to one.

**Negative / Trade-offs:**
- Reader stability is **no longer structurally guaranteed** by feature
  separation; it now rests on save-event re-validation. Annotation anchors can
  be stale between an edit and the next save.
- Office formats and editable formats share one surface that must branch by file
  type (toggle hidden / Preview-only for view-only).

**Risks:**
- Anchoring annotations against the rendered preview DOM while a live CM6 buffer
  exists for the same path. Mitigation: anchors operate on Preview; re-validate
  on save; never silently delete (carry ADR-005's stance forward).
- Folding two mature providers/controllers into one tab source of truth without
  regressing scroll restore, workspace snapshot, or URL state. Mitigation: build
  behind `editor-enabled`, verify in-browser, flip the default last.
