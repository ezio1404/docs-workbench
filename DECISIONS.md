# Decisions

Use this file for lightweight decisions. Use an ADR under
`docs/2-architecture/adr/` for architectural decisions with long-term
consequences.

| Date | Decision | Rationale | Follow-up |
|---|---|---|---|
| 2026-06-15 | Reverse the Reader/Editor separation: unify into one document workspace with in-place CodeMirror editing (Editor / Split / Preview, default Editor + user-selectable default). Office formats stay view-only; annotation anchors re-validate on save | The mandatory Reader→Editor hop is friction for the read→fix→read loop; CM6 + preview renderer + API save loop already exist and are reused, so this is a wiring/state-ownership change, not new editor machinery | ADR-010 (Accepted, supersedes ADR-005; ADR-006 Electron untouched); phased build behind `editor-enabled`, flip default last; plan at `ai_docs/_ONGOING/unify-reader-editor/` |
| 2026-06-13 | Owner ratified the zennotes-polish Phase 0 defaults: theme model = Family × Mode × Variant via `data-theme`/`data-variant` (`.dark` kept in sync, user-level persistence); families v1 = GitHub (Light/Dark/Dark-Dimmed) + keep Warm; syntax highlighting = highlight.js (over Shiki); default reading measure ~76ch | Unblocks the theming code phases; closes Phase 0 of `zennotes-polish` | ADR-007, ADR-008 (Proposed); Phases 1 & 2 since closed and verified in-browser — `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md` (3/8); next Phase 3 (highlight.js) |
| 2026-06-11 | No stack migration toward ZenNotes; adopt CodeMirror 6 as a component in a separate Editor workspace, Electron as an additive shell | Both products already share React+TS+Vite; migration would discard office viewers, FTS5 search, and the Python API for zero gain | ADR-005 and ADR-006 (Proposed → accept to unblock code phases); plan at `ai_docs/_ONGOING/zennotes-evolution/` |
| 2026-05-18 | Use Hybrid Lightweight Closeout as the default AI documentation workflow | Every meaningful AI/dev session needs compact memory, while only durable bugs, concerns, handoffs, refactors, performance findings, reviews, case studies, or ADR-worthy choices need specialized docs | Follow `docs/3-dev/ai-documentation-policy.md` and write default closeouts under `ai_docs/closeouts/` |
| 2026-05-13 | Use sidecar Markdown memory under `.airead/` for AI chat context | Keeps normal reader and compare trees clean while preserving human-readable chat memory as source of truth | Implement `.airead/**` scan exclusion, prompt packing, and optional source-doc stamping |
| <!-- YYYY-MM-DD --> | Keep `.agent/` as shared AI guidance source | Claude, Codex, Cursor, and Gemini should read the same durable context | Keep linked tool folders in sync |
