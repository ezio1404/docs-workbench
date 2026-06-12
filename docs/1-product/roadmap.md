# Roadmap

**Project:** <!-- name -->
**Start Date:** <!-- YYYY-MM-DD -->
**Target Launch:** <!-- YYYY-MM-DD -->

---

## Milestone 1 — Foundation
**Goal:** Project is runnable locally with core structure in place.
**Target:** <!-- date -->

- [ ] Repo initialized from template
- [ ] PRD approved
- [ ] Architecture documented
- [ ] Dev environment working
- [ ] CI/CD pipeline set up

---

## Milestone 2 — MVP
**Goal:** Core feature works end-to-end.
**Target:** <!-- date -->

- [ ] <!-- feature 1 -->
- [ ] <!-- feature 2 -->
- [ ] Unit + integration tests passing
- [ ] E2E tests written for happy path

---

## Milestone 3 — Hardening
**Goal:** Production-ready quality.
**Target:** <!-- date -->

- [ ] Security checks passing
- [ ] All acceptance criteria met
- [ ] Performance acceptable
- [ ] Docs up to date

---

## Milestone 4 — Launch
**Goal:** Deployed and usable.
**Target:** <!-- date -->

- [ ] Staging deployed and tested
- [ ] Production deployed
- [ ] Monitoring in place

---

## Track — ZenNotes-Inspired Evolution (added 2026-06-11)
**Goal:** Markdown editing in a separate Editor workspace, CLI surface, and a
desktop shell — without a stack migration and without touching the read-only
Reader.
**Plan:** `ai_docs/_ONGOING/zennotes-evolution/` (one file per phase).
**Gate:** starts after the upgrade-plan P0 gates pass, or by explicit owner
decision. Phase 0 must complete before any code phase.

- [x] Phase 0 — PRD flip + ADR-005 (CM6 Editor workspace) + ADR-006 (Electron shell) — closed 2026-06-12, both ADRs Accepted
- [ ] Phase 1 — Reader borrowables: tags/backlinks UI, keyboard map + help sheet, reading typography
- [ ] Phase 2 — `POST /api/files/write` + incremental FTS5/tags/links indexing
- [ ] Phase 3 — Editor workspace (CodeMirror 6), feature-flagged
- [ ] Phase 4 — ripgrep search mode + `dw` CLI
- [ ] Phase 5 — Electron shell (Stage A dev shell, Stage B installers)
