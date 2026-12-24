# Docs Workbench — Master Plan & Roadmap Status

**As of 2026-06-18** · Source-of-truth files in `ai_docs/_ONGOING/` + `ai_docs/_ARCHIVE/tracking/`

There isn't *one* plan — there's a **north-star roadmap** plus several **execution tracks** running underneath it.

## 1. The big picture

```
NORTH STAR ─────────────────────────────────────────────────────────────
  Local Knowledge Workbench Roadmap   (9 phases, direction-only, 0 active)
       │  "local-first NotebookLM-style workbench for project docs"
       ▼
ENGINEERING FOUNDATION (in flight) ──────────────────────────────────────
  Upgrade Plan ── FE  ████████████████░░░░░░  6/9
                  BE  ███░░░░░░░░░░░░░░░░░░░░  1/9 (+2 partial)
                  DB  ███████████░░░░░░░░░░░░  2/4
       ▼
PRODUCT TRACKS (shipped on top) ─────────────────────────────────────────
  ZenNotes Evolution   ██████████████████████  6/6  closed
  ZenNotes Polish      ██████████████████████  8/8  closed
  Metadata Model       ██████████████████████  6/6  closed
  Unify Reader/Editor  ██████████████████████  6/6  closed
```

## 2. Master status table

| Track | Role | Phases | Done | In flight | Blocked/Parked | Status |
|---|---|---:|---:|---:|---:|---|
| **Local Knowledge Workbench** | North-star direction | 9 | 0 | 0 | — | Direction only (no phase active) |
| **Upgrade Plan — FE** | Frontend foundation | 9 | 6 | 1 (soak) | 2 | In flight |
| **Upgrade Plan — BE** | Backend foundation | 9 | 1 | 2 (partial) | 6 | In flight |
| **Upgrade Plan — DB** | Data layer | 4 | 2 | 0 | 2 (gated) | In flight |
| **ZenNotes Evolution** | Editor/CLI/Electron | 6 | 6 | 0 | 1 (Stage B) | Closed |
| **ZenNotes Polish** | Visual parity | 8 | 8 | 0 | 0 | Closed |
| **Metadata Model** | Provenance metadata | 6 | 6 | 0 | 0 | Closed |
| **Unify Reader/Editor** | ADR-010 merge | 6 | 6 | 0 | 0 | Closed |

**Bottom line:** 4 product tracks fully shipped & browser-verified. The engineering foundation (FE/BE/DB) is the only thing still moving — FE is ~⅔ done, DB half done, BE barely started (by design — heavy parsers were deliberately deferred).

## 3. North star — Local Knowledge Workbench Roadmap

9 sequenced phases, **none active** — a promoted *direction*, not an execution plan. A phase only starts when someone writes a narrower phase-plan for it.

| # | Phase | Intent | Heavy deps? |
|---|---|---|---|
| 0 | Roadmap hygiene | Resume without stale state | — |
| 1 | **Version-aware compare** | Treat dated siblings as one doc's history | No ← recommended next |
| 2 | Read-only editor + preview page | Source/preview inspection, no saves | No |
| 3 | Extraction lane | PDF/DOCX/XLSX/HTML/image → searchable | Yes (opt-in) |
| 4 | Citation-first retrieval | Ask cites real source locations | No |
| 5 | FE operational routes | `/indexing`, job status pages | Blocked on BE |
| 6 | Grounded Ask + Studio | Citations required for AI output | Yes |
| 7 | Visual source board | tldraw canvas + Assistant Console | New surface |
| 8 | Hardening & scale | Benchmarks, E2E, optional Postgres/Redis | Evidence-gated |

> Phase 1 (version-aware compare) is partly represented downstream as upgrade-plan **H-30**, currently *deferred pending a config-design decision*. Cleanest no-heavy-deps next step.

## 4. Engineering foundation — Upgrade Plan

### FE — 6/9 complete
```
P0 done  P1 done  P2 done  P3 done  P4 soak  P5 done  P6 done  P7 blocked  P8 blocked
```
| Phase | Status |
|---|---|
| 0 Measurement / bundle audit | Complete |
| 1 Lazy-load heavy viewers | Complete |
| 2 TanStack Query | Complete |
| 3 AppShell decomposition | Complete (`AppShell.tsx` → 29 lines) |
| 4 TanStack Router | 4.1+4.2 landed; **compatibility soak** open |
| 5 Reader cache Query wrap | Complete |
| 6 Prefetch / deferred data | Complete (+ loader & sidecar-consumer migrations) |
| 7 Operational routes | Blocked on BE A-5 / B-6 / H-30 |
| 8 Optimistic UI | Blocked on BE+DB version guards |

### BE — 1/9 complete (+G, +H partial)
```
P0 wip  A deferred  B blocked  C blocked  D blocked  E blocked  F blocked  G wip  H wip
```
| Phase | Status |
|---|---|
| 0 Preconditions | P0.1 + P0.2 done; **P0.3 ADR** is next |
| A Extraction lane | **Deferred** — owner: skip heavy deps (2026-05-22) |
| B Retrieval lane | Blocked (needs A) |
| C Studio lane | Blocked (needs citations) |
| D Annotation/memory/resume | Blocked |
| E File I/O lane | Blocked |
| F Streaming/observability | Blocked (F-24/F-25 slices done) |
| G Security hardening | G-27 done, G-29 done, G-28 deferred |
| H Workbench-native | H-31…35 done; **H-30 (compare) deferred** |

### DB — 2/4 complete
```
P1 done  P2 done  P3 gated  P4 gated
```
| Phase | Status |
|---|---|
| 1 Search-4 durable SQLite FTS5 | `MATCH`+`bm25()`, incremental update, 108 tests |
| 2 Document versioning everywhere | `version_token` + 409-on-mismatch, 122 tests |
| 3 Optional Postgres + pgvector | Gated on a documented SQLite bottleneck |
| 4 Optional Celery + Redis | Gated on Phase 3 |

## 5. Shipped product tracks (all closed & browser-verified)

| Track | Phases | What landed |
|---|---|---|
| **ZenNotes Evolution** | 0–5 (6/6) | Reader borrowables, write path (`POST /api/files/write` + incremental index), CM6 editor, ripgrep search + `dw` CLI, Electron dev shell. *Stage B installers parked.* |
| **ZenNotes Polish** | 1–8 (8/8) | Multi-theme system (GitHub + Warm + Nord/Catppuccin/Solarized/Tokyo Night/One/Gruvbox), highlight.js syntax, Settings→Appearance, large-res scaling fix, reader chrome (breadcrumb + status bar), tree density badges. |
| **Metadata Model** | 0–5 (6/6) | Provenance-tagged property bag + typed lenses; frontmatter/sidecar/path merge; folder-entity metadata; tags-as-edges in Connections. 422 API tests. |
| **Unify Reader/Editor** | A–F (6/6) | ADR-010 reversed the Reader/Editor split → one in-place workspace (Editor / Split / Preview). Office formats stay view-only. |

> **Caveat:** `NOW.md:185` notes much of the Polish + Unify work "lives in a large uncommitted working-tree diff (not yet committed)" — matching the ~50 modified files in `git status`. The tracks are *done and verified* but a chunk isn't committed yet.

## 6. What to do next (decision points)

1. **BE P0.3** — write the extraction-lane ADR (cheapest gate to clear).
2. **H-30 / Roadmap Phase 1** — make the version-aware-compare config decision → unblocks FE Phase 7.
3. **Retire FE Phase 4 soak** — explicitly close compatibility soak to mark FE Phase 4 complete (6→7).
4. **Commit the working tree** — lock in the 4 shipped tracks before they drift.

---

*Snapshot generated 2026-06-18. Sources: `local-knowledge-workbench-roadmap.md`, `upgrade-plan-phase-ledger.md`, and the `zennotes-evolution/`, `zennotes-polish/`, `metadata-model/`, `unify-reader-editor/` master plans.*
