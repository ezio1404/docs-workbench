# Decisions

Use this file for lightweight decisions. Use an ADR under
`docs/2-architecture/adr/` for architectural decisions with long-term
consequences.

| Date | Decision | Rationale | Follow-up |
|---|---|---|---|
| 2026-05-18 | Use Hybrid Lightweight Closeout as the default AI documentation workflow | Every meaningful AI/dev session needs compact memory, while only durable bugs, concerns, handoffs, refactors, performance findings, reviews, case studies, or ADR-worthy choices need specialized docs | Follow `docs/3-dev/ai-documentation-policy.md` and write default closeouts under `ai_docs/closeouts/` |
| 2026-05-13 | Use sidecar Markdown memory under `.airead/` for AI chat context | Keeps normal reader and compare trees clean while preserving human-readable chat memory as source of truth | Implement `.airead/**` scan exclusion, prompt packing, and optional source-doc stamping |
| <!-- YYYY-MM-DD --> | Keep `.agent/` as shared AI guidance source | Claude, Codex, Cursor, and Gemini should read the same durable context | Keep linked tool folders in sync |
