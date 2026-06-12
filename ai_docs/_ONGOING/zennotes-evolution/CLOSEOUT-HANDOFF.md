# ZenNotes Evolution — Closeouts & Handoffs (single file)

One entry per **completed** phase (Phase 5 gets two: Stage A and Stage B).
This is deliberately a single accumulating file — do not create per-phase
closeout files for this plan. Newest entry at the top, below the template.

When a phase completes:

1. Copy the template, fill it in, insert it above older entries.
2. Check the phase's **Closeout** box in `CHECKLIST.md`.
3. Update the status table in `README.md`.
4. Mirror a milestone row into `ai_docs/____Tracking/implementation-ledger.md`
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
- Living state: `docs/1-product/roadmap.md`, `BACKLOG.md`, `NOW.md`,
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
