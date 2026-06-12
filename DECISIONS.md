# Decisions

Use this file for lightweight decisions. Use an ADR under
`docs/2-architecture/adr/` for architectural decisions with long-term
consequences.

| Date | Decision | Rationale | Follow-up |
|---|---|---|---|
| 2026-06-12 | ADR-005 (Markdown-only editing in a separate CM6 Editor workspace) and ADR-006 (Electron shell wrapping the existing web + API pair) accepted by owner | Closes ZenNotes-evolution Phase 0; unblocks code phases 1–5 | `docs/2-architecture/adr/005-editor-workspace-codemirror.md`, `docs/2-architecture/adr/006-electron-shell.md`; next: Phase 1 or 2 per `ai_docs/_ONGOING/zennotes-evolution/CHECKLIST.md` |
| 2026-06-11 | No stack migration toward ZenNotes; adopt CodeMirror 6 as a component in a separate Editor workspace, Electron as an additive shell | Both products already share React+TS+Vite; migration would discard office viewers, FTS5 search, and the Python API for zero gain | ADR-005 and ADR-006 (Proposed → accept to unblock code phases); plan at `ai_docs/_ONGOING/zennotes-evolution/` |
| 2026-05-18 | Use Hybrid Lightweight Closeout as the default AI documentation workflow | Every meaningful AI/dev session needs compact memory, while only durable bugs, concerns, handoffs, refactors, performance findings, reviews, case studies, or ADR-worthy choices need specialized docs | Follow `docs/3-dev/ai-documentation-policy.md` and write default closeouts under `ai_docs/closeouts/` |
| 2026-05-13 | Use sidecar Markdown memory under `.airead/` for AI chat context | Keeps normal reader and compare trees clean while preserving human-readable chat memory as source of truth | Implement `.airead/**` scan exclusion, prompt packing, and optional source-doc stamping |
| <!-- YYYY-MM-DD --> | Keep `.agent/` as shared AI guidance source | Claude, Codex, Cursor, and Gemini should read the same durable context | Keep linked tool folders in sync |
