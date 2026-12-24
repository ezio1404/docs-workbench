# Unify Reader + Editor — Phase Plan

Date: 2026-06-15
Status: **Complete — all phases A–F closed (2026-06-15)**
Decision: ADR-010 (supersedes ADR-005); DECISIONS.md 2026-06-15
Plan file (approved): `~/.claude/plans/create-the-plan-the-soft-muffin.md`

## Decision summary

- Reverse ADR-005's Reader/Editor separation. One **document workspace** in the
  middle column reads and edits in place.
- Editable surface = `.md`/`.txt`: CodeMirror 6 with **Editor | Split | Preview**.
  Default mode = **Editor**, with a user setting for the default. Per-tab
  last-used mode persists and wins once a tab is touched.
- Office/view-only formats (PDF/DOCX/XLSX/CSV/HTML) keep their read-only viewers;
  the mode toggle is hidden (Preview only).
- Right column keeps its current panels (Outline / Annotations / Bookmarks /
  Library / Connections).
- Annotation/bookmark anchors **re-validate on save**, never silently deleted
  (ADR-005's v1 stance carried forward).
- Reuse, don't rebuild: `features/editor/EditorPane.tsx` (CM6 host),
  `renderMarkdownWithMetadata` + `ReaderDocumentSurface` (preview),
  `features/editor/useEditorSave.ts` (API save loop + reader-cache refresh).
- Build behind the existing `editor-enabled` flag; flip the default on last.
- ADR-006 (Electron shell) is independent and untouched.

## Phases

| Phase | Scope | Status |
|---|---|---|
| A | Decision records & living docs (ADR-010, PRD, acceptance, roadmap, DECISIONS) | **Closed 2026-06-15** |
| B | Unified document/tab model (per-tab mode + default-mode setting; seedable lazy CM6 session). Tab source-of-truth moved to C (observable there) | **Closed 2026-06-15** |
| C | Unified middle surface (`EditableDocumentBody` in `ReaderPage`: Editor/Split/Preview toggle; Preview = Reader surface; office → Preview-only). Reuses the reader tab strip (no merge needed) | **Closed 2026-06-15** |
| D | Right column binding (panels already bind to unified active doc — verified, no code) + reader-tab close tears down editor session with unsaved-changes guard | **Closed 2026-06-15** |
| E | Routing / nav / flag cleanup — deleted `editor` route+page, removed Editor nav tab + enable/disable palette command, retired `editor-enabled` gate (editing default-on) | **Closed 2026-06-15** |
| F | Final verification — full lint + smoke green; end-to-end browser save round-trip (real disk write) + dirty-close guard verified | **Closed 2026-06-15** |

## Process for every phase

Implement → verify (`just lint` + `just smoke`; browser where UI changed) →
append a closeout entry to `CLOSEOUT-HANDOFF.md` (single accumulating file) +
mirror a ledger row → run a QA sub-agent to review the diff **and** the closeout
(PASS / PASS-WITH-NITS / FAIL) → address findings before the next phase.

## Status tracking

- `CLOSEOUT-HANDOFF.md` — one accumulating entry per completed phase.
- Mirror milestones into `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`.
