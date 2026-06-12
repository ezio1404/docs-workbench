# Backlog

Use this file for prioritized product and technical work.

## Now

- [ ] Fill in `docs/1-product/prd.md`.
- [ ] Confirm acceptance criteria in `docs/1-product/acceptance-criteria.md`.
- [ ] Choose the initial stack and update `docs/2-architecture/system-design.md`.

## Next

- [ ] Replace template source examples with real application code.
- [ ] Add the first end-to-end smoke path.
- [ ] Wire deployment commands for the selected environment.

## Planned Track — ZenNotes-inspired evolution (2026-06-11)

Plan: `ai_docs/_ONGOING/zennotes-evolution/` (one file per phase).

- [x] Phase 0 — PRD flip (Markdown-only editing) + ADRs (CM6 editor workspace; Electron shell). Closed 2026-06-12; ADR-005/ADR-006 Accepted.
- [ ] Phase 1 — Reader borrowables: tags/backlinks UI, keyboard map + help sheet, reading typography.
- [ ] Phase 2 — `POST /api/files/write` + incremental FTS5/tags/links indexing.
- [ ] Phase 3 — Editor workspace (CodeMirror 6), separate from the read-only Reader.
- [ ] Phase 4 — ripgrep search mode + `dw` CLI.
- [ ] Phase 5 — Electron shell (Stage A dev shell, Stage B installers).

## Later

- [ ] Add release automation.
- [ ] Add observability dashboards.
- [ ] Add security scanning gates appropriate to the stack.
