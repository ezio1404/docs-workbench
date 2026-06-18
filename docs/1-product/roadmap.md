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

---

## Track — ZenNotes Visual Parity (added 2026-06-13)
**Goal:** close the visual "polish" gap vs ZenNotes — a structured multi-theme
system (GitHub family first), real syntax highlighting, a Settings → Appearance
home, a large-resolution scaling fix, and denser reader/tree chrome — without
touching the read-only product semantics.
**Plan:** `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md` (one big plan, 1
topic = 1 phase; **0 / 8 complete**).
**Gate:** Phase 0 (product decision on paper) must ratify the 5 recommended
defaults with the owner before any code; Phase 1 is independent and can ship
first.

- [ ] Phase 0 — Product decision on paper (CPO + 2 ADRs: theme architecture; highlight.js)
- [ ] Phase 1 — Large-resolution layout & reading-measure fix (independent)
- [ ] Phase 2 — Theme token architecture (Family × Mode × Variant); GitHub + keep Warm
- [ ] Phase 3 — Code & diagram syntax highlighting (highlight.js; theme-matched diagrams)
- [ ] Phase 4 — Settings → Appearance surface + header theme picker
- [ ] Phase 5 — Reader chrome: breadcrumb + status-bar metrics
- [ ] Phase 6 — Sidebar/tree density: count badges, sort, empty states
- [ ] Phase 7 — Additional theme families (Nord, Catppuccin, Solarized, Tokyo Night, One, Gruvbox) — parked
