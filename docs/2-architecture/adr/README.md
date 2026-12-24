# Architecture Decision Records (ADR)

ADRs document **why** a technical decision was made — not just what was decided. Future you will thank present you.

## Format

Files are numbered sequentially: `001-decision-name.md`

## When to write an ADR

Write one when you:
- Choose a technology, framework, or library
- Decide on a pattern or architecture
- Choose NOT to do something obvious
- Make a trade-off with real consequences

## Index

| # | Decision | Status | Date |
|---|----------|--------|------|
| 001 | (unused: the scaffold's example ADR, archived at `ai_docs/_ARCHIVE/scaffold/docs/2-architecture/adr/001-example.md`) | n/a | n/a |
| [002](./002-reader-resource-etag-swr.md) | Reader Resource ETag And SWR | Accepted | 2026-05-16 |
| [003](./003-compare-selection-reducer-consolidation.md) | Compare Selection Reducer Consolidation | Accepted | 2026-05-18 |
| [004](./004-extraction-lane.md) | Extraction Lane for View-Only Formats | Accepted | 2026-05-22 |
| [005](./005-editor-workspace-codemirror.md) | Markdown-Only Editing in a Separate Editor Workspace (CodeMirror 6) | Superseded by #010 | 2026-06-12 |
| [006](./006-electron-shell.md) | Desktop Shell: Electron Wrapping the Existing Web + API Pair | Accepted | 2026-06-12 |
| [007](./007-theme-family-mode-variant.md) | Theme Architecture: Family × Mode × Variant Token Tables | Accepted | 2026-06-13 |
| [008](./008-syntax-highlighting-highlightjs.md) | Syntax Highlighting via highlight.js in markdown-it + CM6 | Accepted | 2026-06-13 |
| [009](./009-open-metadata-model-typed-lenses.md) | Open, Provenance-Tagged Metadata Model with Typed Lenses | Accepted | 2026-06-14 |
| [010](./010-unified-reader-editor-workspace.md) | Unified Reader/Editor Workspace (CodeMirror 6 in place) | Accepted | 2026-06-15 |
| [011](./011-backend-foundation-boundary.md) | Backend / DB Foundation Boundary | Accepted | 2026-06-19 |

## Statuses

- **Proposed** — under consideration
- **Accepted** — decision made, in use
- **Deprecated** — no longer applies
- **Superseded by #NNN** — replaced by a newer ADR
