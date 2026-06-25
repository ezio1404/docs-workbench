# Closeout — BE/DB P0.3 Foundation-Boundary ADR

Date: 2026-06-19
Workstream: `ai_docs/_ONGOING/upgrade-plan` — BE/DB foundation track, Phase 0.

## Context

reader-perf closed (Gate A = fetch-bound; Phases 2–3 dropped). Picked up the
BE/DB foundation track as the next priority. Ledger showed P0.1 (manifest) and
P0.2 (durable SQLite FTS5 `MATCH` + `bm25()`) already complete — NOW.md was
stale on this. The genuinely-next item was **P0.3: the foundation-boundary ADR**.

## What changed

- **New:** `docs/2-architecture/adr/011-backend-foundation-boundary.md` (Status:
  **Proposed**). Codifies the default-vs-optional boundary: local-first SQLite is
  the only required datastore; Postgres + pgvector is an optional read-only
  mirror, never the source of truth; extraction parsers + worker tiers are
  optional; `version_token` and citation `engine`/`confidence` are
  parser-independent contracts. Defers extraction-lane specifics to ADR-004
  rather than restating them — ADR-011 generalizes ADR-004's boundary.
- **Linked (P0.3 acceptance "BE/DB plans link to the ADR"):** ADR README index,
  `BE-DB-FOUNDATION-PLAN.md` (P0.3 section + status), `BE-PLAN.md` and
  `DB-PLAN.md` execution notes.
- **Ledger:** `upgrade-plan-phase-ledger.md` Phase 0 row → "P0.3 ADR drafted
  (Proposed), awaiting owner ratification"; next executable = Phase 1.1.

## Verification

Docs-only change; no code touched. ADR follows the repo template; README index
updated. No tests run (none applicable).

## Handoff / open

- **Owner ratified ADR-011 → Accepted (2026-06-19)** in the same session. Phase 0
  (P0.1/P0.2/P0.3) is now fully complete. Acceptance gates the start of the
  extraction lane (Phase A, deferred per "skip heavy deps") — not in flight.
- **Next executable foundation slice:** Phase 1.1 — document identity read model
  (stable IDs for `/documents/$id`), then 1.2 indexing status, 1.3
  health/readiness — these unblock FE Phase 7.
