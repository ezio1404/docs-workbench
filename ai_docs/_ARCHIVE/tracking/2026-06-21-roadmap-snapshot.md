# Docs Workbench — Consolidated Roadmap

> **Archived 2026-10-22.** Frozen copy of `ROADMAP.md` as of 2026-06-21. The live roadmap is [`ROADMAP.md`](../../../ROADMAP.md).

**As of 2026-06-21.** This is the **single source of truth** for "where are we and
what's left." It supersedes the scattered per-track snapshots (including
`ai_docs/_ARCHIVE/tracking/2026-06-18-roadmap-status-snapshot.md`). Detailed
per-phase plans still live under `ai_docs/_ONGOING/` — this file is the index
over all of them.

> **If you're lost, read §1 → §2 → §3.** That's the whole picture. Everything
> below §3 is supporting detail.

---

## 1. One-glance status

```
NORTH STAR ──────────────────────────────────────────────────────────────
  Local Knowledge Workbench  (9 phases, direction-only — phases get realized
  "local-first NotebookLM for docs"  by the execution tracks below, not on their own)

ENGINEERING FOUNDATION (the only thing still moving) ─────────────────────
  FE   ███████████████████░░░  7/9   (P0-6 done · P7 foundation shipped · P8 blocked)
  BE   foundation DONE ✓ · feature lanes mostly deferred by choice
  DB   ███████████░░░░░░░░░░░  2/4   (FTS5 + versioning done · PG/Redis gated)

PRODUCT TRACKS (all shipped & browser-verified) ─────────────────────────
  ZenNotes Evolution   ██████████  6/6  closed
  ZenNotes Polish      ██████████  8/8  closed
  Metadata Model       ██████████  6/6  closed
  Unify Reader/Editor  ██████████  6/6  closed
  Reader Perf          ██████████  done (Gate A: fetch-bound, not render-bound)
```

**Bottom line:** 5 tracks are fully shipped. The BE/DB foundation is done enough
that FE operational routes are unblocked and partly shipped. **What actually
remains is one big product fork (open the extraction → retrieval → citations
arc, or not) plus one cheap independent move (Visual Source Board); version-aware
Compare shipped 2026-06-26.** See §3.

---

## 2. Master status table

| Track | Role | Phases | Done | Open | Status |
|---|---|---:|---:|---|---|
| **Local Knowledge Workbench** | North-star direction | 9 | — | — | Direction only; realized via the tracks below |
| **Upgrade Plan — FE** | Frontend foundation | 9 | 7 (+P7 slice) | P7 dashboards, P8 | In flight |
| **Upgrade Plan — BE** | Backend foundation | — | Foundation ✓ | Feature lanes deferred | Foundation complete |
| **Upgrade Plan — DB** | Data layer | 4 | 2 | P3/P4 gated | In flight |
| **ZenNotes Evolution** | Editor / CLI / Electron | 6 | 6 | Stage-B installers parked | Closed |
| **ZenNotes Polish** | Visual parity / theming | 8 | 8 | — | Closed |
| **Metadata Model** | Provenance metadata | 6 | 6 | — | Closed |
| **Unify Reader/Editor** | ADR-010 in-place editor | 6 | 6 | re-anchoring follow-ups | Closed |
| **Reader Perf** | Cold-read latency | — | done | Electron in-proc read = only ceiling-lift left | Closed |

---

## 3. What's actually left (the de-creeped view)

Everything still open collapses to **two independent things plus one fork.**

### A. Cheap bookkeeping
- ~~**Close FE Phase 4 soak.**~~ ✅ **Done 2026-06-26** — router compatibility held;
  soak retired, FE Phase 4 complete (FE 6 → 7 by count). `urlState.ts` stays
  load-bearing. See DECISIONS.md 2026-06-26.

### B. Independent product moves — no heavy dependencies
- ~~**Version-aware Compare**~~ (north-star Phase 1 = BE **H-30**). ✅ **Done
  2026-06-26** — dated/`vN` siblings in one folder read as one doc's history,
  opt-in via `<vault>/.airead/config.yaml`. `GET /api/documents/{id}/versions`
  + `/api/compare?version_pair`. BE only; an FE "Versions" affordance is the
  remaining slice. See DECISIONS.md 2026-06-26.
- **Visual Source Board** (north-star Phase 7). A tldraw canvas + Assistant
  Console for arranging sources/notes/citations. Big new surface, fully
  independent. Needs its own phase plan + an SDK decision (tldraw vs Excalidraw)
  before any package is added.

### C. The one real fork — the extraction → retrieval → citations arc
This is the chain that's been **deliberately deferred** ("skip heavy deps,"
owner 2026-05-22) and is *why so much downstream work is "blocked":*

```
BE Phase A  Extraction lane (Docling/OCR/MarkItDown, opt-in extras)   ← the gate
   ↓
BE Phase B  Retrieval lane (POST /api/retrieve, grounded citations)
   ↓
BE Phase C  Studio generators (briefing/FAQ/timeline/…)
   ↓
FE Phase 7  full dashboards (SSE job status, citations/chunks debug)
FE Phase 8  Optimistic UI (needs enforced version guards)
North-star  Phases 3 (extraction) · 4 (citation retrieval) · 6 (grounded Ask/Studio)
```

**Decision needed:** commit to the extraction lane (heavy, opt-in by design) or
keep it parked. Until then, ~half the north star stays correctly frozen — this
is intentional deferral, not unfinished work.

### D. Explicitly NOT now (evidence-gated)
- **DB Phase 3** (Postgres + pgvector) — only with a documented SQLite bottleneck.
- **DB Phase 4** (Celery + Redis) — only after Phase 3 exists.
- **BE G-28** — needs extraction (A-1). **ZenNotes Evolution Stage-B installers** — parked.

---

## 4. Recommended next moves

1. ~~Close FE Phase 4 soak~~ — ✅ done 2026-06-26 (§3A).
2. ~~Make the version-aware-Compare config decision~~ — ✅ done 2026-06-26;
   BE H-30 shipped (§3B). Remaining slice is the FE "Versions" affordance.
3. **Decide the extraction fork** (§3C). This is the single decision that
   determines whether the next quarter is "polish + compare" or "RAG/citations."
   Everything labelled *blocked* hangs off it.
4. Optionally scope **Visual Source Board** as a fresh phase plan if a new
   surface is wanted in parallel. — §3B

Until #3 is decided, default forward work = continued polish + the H-30 FE slice.

---

## 5. North star — Local Knowledge Workbench (direction)

9 sequenced phases (`ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md`).
**No phase is "active" as its own plan** — each gets realized by an execution
track. Mapping to reality:

| # | Phase | Realized by | State |
|---|---|---|---|
| 0 | Roadmap hygiene | this file + the ledger | ✅ ongoing |
| 1 | **Version-aware compare** | BE H-30 | ✅ shipped 2026-06-26 (BE; FE "Versions" affordance pending) — §3B |
| 2 | Read-only editor + preview page | **Unify Reader/Editor** (Editor/Split/Preview) | ✅ shipped — note: Unify made editing *default-on*, reversing the roadmap's read-only framing (ADR-010) |
| 3 | Extraction lane | BE Phase A | ⏸ deferred (§3C) |
| 4 | Citation-first retrieval | BE Phase B | ⏸ blocked on Phase 3 |
| 5 | FE operational routes | **FE Phase 7** | ◐ foundation slice shipped (`/indexing`, `/documents/$id`) |
| 6 | Grounded Ask + Studio | BE Phase C | ⏸ blocked on citations |
| 7 | Visual source board | (new) | ⬜ not started (§3B) |
| 8 | Hardening & scale | DB P3/P4 + E2E | ⏸ evidence-gated |

---

## 6. Engineering foundation — detail

### FE — Upgrade Plan (9 phases, P0–P8)
| Phase | Status |
|---|---|
| 0 Measurement / bundle audit | ✅ |
| 1 Lazy-load heavy viewers | ✅ |
| 2 TanStack Query | ✅ |
| 3 AppShell decomposition | ✅ (`AppShell.tsx` → 29 lines) |
| 4 TanStack Router | ✅ 4.1+4.2 landed; **soak closed 2026-06-26** — router compat held (§3A) |
| 5 Reader cache Query wrap | ✅ |
| 6 Prefetch / deferred data | ✅ (+ loader & sidecar-consumer migrations) |
| 7 Operational routes | ◐ **foundation slice shipped 2026-06-19** — `/indexing` + `/documents/$id` standalone, code-split, browser-verified. Full SSE/citation dashboards gated on BE A-5/B. |
| 8 Optimistic UI | ⏸ blocked on enforced version guards |

### BE — Upgrade Plan (foundation track is what mattered)
Two BE documents exist and **this caused much of the confusion** (see §8):
- `BE-DB-FOUNDATION-PLAN.md` — the **narrow, active** plan. **Complete:**
  - **P0** preconditions — P0.1 API manifest, P0.2 durable FTS5, **P0.3 ADR-011** (Accepted 2026-06-19).
  - **Phase 1 operational read models** (2026-06-19) — 1.1 document identity (`GET /api/documents`, `/api/documents/{id}`), 1.2 indexing status (`GET /api/indexing`), 1.3 health/readiness + preview `/api` routing. **461 API tests green.** This unblocked FE Phase 7.
- `BE-PLAN.md` — the **broad** lane roadmap (Phase 0 + lanes A–H):
  - ✅ Shipped slices: G-27, G-29 (security), H-31…H-35 (backlinks, git history, recents/pins, tags/health), F-24, F-25.
  - ✅ H-30 (version-aware compare) shipped 2026-06-26. ⏸ Deferred: **A** (extraction parsers — heavy deps), G-28.
  - ⏸ Blocked behind A: **B** retrieval, **C** studio, **D** annotation/memory, **E** file I/O, **F** streaming.

### DB — Upgrade Plan (4 phases)
| Phase | Status |
|---|---|
| 1 Search-4 durable SQLite FTS5 | ✅ `MATCH` + `bm25()`, incremental, 108 tests |
| 2 Document versioning everywhere | ✅ `version_token` + 409-on-mismatch, 122 tests |
| 3 Optional Postgres + pgvector | ⏸ gated on a documented SQLite bottleneck |
| 4 Optional Celery + Redis | ⏸ gated on Phase 3 |

---

## 7. Shipped product tracks (all closed & browser-verified)

| Track | Phases | What landed |
|---|---|---|
| **ZenNotes Evolution** | 0–5 (6/6) | Reader borrowables; write path (`POST /api/files/write` + incremental index); CM6 editor; ripgrep search + `dw` CLI; Electron dev shell. *Stage-B installers parked.* |
| **ZenNotes Polish** | 0–7 (8/8) | Family×Mode×Variant theme system (GitHub + Warm + 6 more families); highlight.js syntax; Settings → Appearance; large-res scaling fix; reader chrome (breadcrumb + status bar); tree density badges + sort. |
| **Metadata Model** | 0–5 (6/6) | Provenance-tagged property bag + typed lenses; frontmatter/sidecar/path merge; folder-entities; tags-as-edges; faceted filtering. 426 API tests. |
| **Unify Reader/Editor** | A–F (6/6) | ADR-010: Reader + standalone Editor merged into one in-place workspace (Editor / Split / Preview). Office formats stay view-only. |
| **Reader Perf** | Gate A | Cold read is **fetch-bound, not render-bound**; cold `/api/read` stat count cut 9 → 3. Render phases 2–3 dropped as near-free; only Electron in-process read remains as a ceiling-lift. |

---

## 8. Why this felt like scope creep (and the de-dup)

You weren't imagining it. The sprawl came from **structure, not unfinished work:**

1. **Ten overlapping phase numberings.** "Phase 1" means a different thing in the
   north star, FE, BE, DB, zennotes-evolution, zennotes-polish, metadata, unify,
   and reader-perf. §2 collapses them into one table.
2. **Two competing BE plans** (`BE-PLAN.md` lanes A–H vs the narrower
   `BE-DB-FOUNDATION-PLAN.md` P0/Phase-1). They count the same work differently —
   which is why one place says "BE 1/9" while the foundation is actually done.
   §6 treats the foundation plan as authoritative.
3. **North-star phases shipped under other names.** Phase 2 (read-only editor)
   shipped as *Unify Reader/Editor* — with reversed semantics. Phase 5 (FE
   operational routes) shipped as *FE Phase 7*. §5 maps every north-star phase to
   what actually realized it.
4. **80+ closeouts / 30+ discussions** under `ai_docs/`. Those are history, not
   open scope — none of them represent work you still owe.

**The de-duplicated truth:** 5 tracks done, foundation done, and exactly one open
fork (§3C) plus two cheap moves (§3A/B). That's the entire live roadmap.

---

## Appendix — where the detail lives

- North star: `ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md`
- FE/BE/DB phase counts: `ai_docs/_ARCHIVE/tracking/upgrade-plan-phase-ledger.md`
- BE/DB foundation (active): `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`
- Broad BE/DB roadmaps: `ai_docs/_ONGOING/upgrade-plan/{BE,DB,FE}-PLAN.md`
- Closed product tracks: `ai_docs/_ONGOING/{zennotes-evolution,zennotes-polish,metadata-model,unify-reader-editor}/`
- Reader perf: `ai_docs/_DONE/reader-perf/`
- ADRs: `docs/2-architecture/adr/` (latest: ADR-010 unify, ADR-011 foundation boundary)
- Living focus: `NOW.md`, `docs/context/current.md`
