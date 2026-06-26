# What's Next — Feature Flow

**As of 2026-06-25.** The one-page flow of what's left to build, in order.
Full status lives in [`ROADMAP.md`](ROADMAP.md); this file is only the
"what do I implement next" view distilled from §3–§5 there.

> 5 product tracks shipped, BE/DB foundation done. Version-aware Compare (BE
> H-30) shipped 2026-06-26, FE "Compare versions" affordance wired 2026-06-26.
> The fork is **committed (infra-first) 2026-06-26**: BE Phase A's dep-light
> control plane (A-4 cache + A-5 jobs) landed; the heavy parsers (A-1 Docling,
> A-2 OCR) are the next step and the real dependency commitment.

---

## The flow

```mermaid
flowchart TD
    START([Pick next work]) --> FREE

    FREE["A. Close FE Phase 4 soak<br/>decision only, no code · FE 6→7"]:::done
    FREE --> COMPARE

    COMPARE["B1. Version-aware Compare<br/>BE H-30 · shipped 2026-06-26"]:::done
    COMPARE --> BOARD

    BOARD{"B2. Visual Source Board<br/>north-star P7 · independent"}:::gate
    BOARD -->|needs phase plan + tldraw/Excalidraw decision| BOARD_DO["tldraw canvas +<br/>Assistant Console"]:::ready
    BOARD_DO --> FORK

    FORK{{"C. THE FORK<br/>commit to extraction lane?"}}:::fork
    FORK -->|no / park| PARKED["Default forward work =<br/>polish + Compare only"]:::parked
    FORK -->|yes| A

    A["BE Phase A — Extraction lane<br/>Docling / OCR / MarkItDown · opt-in"]:::chain
    A --> B["BE Phase B — Retrieval lane<br/>POST /api/retrieve · grounded citations"]:::chain
    B --> C["BE Phase C — Studio generators<br/>briefing / FAQ / timeline"]:::chain
    C --> FE7["FE Phase 7 — full dashboards<br/>SSE job status · citations debug"]:::chain
    FE7 --> FE8["FE Phase 8 — Optimistic UI<br/>needs enforced version guards"]:::chain

    classDef done fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef gate fill:#fef9c3,stroke:#ca8a04,color:#713f12
    classDef ready fill:#e0f2fe,stroke:#0284c7,color:#0c4a6e
    classDef fork fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef chain fill:#f3e8ff,stroke:#9333ea,color:#581c87
    classDef parked fill:#f1f5f9,stroke:#94a3b8,color:#334155
```

---

## Order of operations

| # | Next feature | Gate before coding | Deps |
|--:|---|---|---|
| ~~1~~ | ~~**Close FE Phase 4 soak**~~ | ✅ done 2026-06-26 — soak closed, FE 6 → 7 | none |
| ~~2~~ | ~~**Version-aware Compare** (BE H-30)~~ | ✅ done 2026-06-26 — prefix+vN heuristic, opt-in via `.airead/config.yaml` (DECISIONS.md) | none heavy |
| 1 | **Decide the extraction fork** ↓ | This decision sets the whole next quarter | — |
| 2 | *(optional, parallel)* **Visual Source Board** | New phase plan + tldraw vs Excalidraw | none |

**If the fork is YES**, the chain unlocks in strict order:

```
BE Phase A (extraction)  ← the gate; everything below is blocked on it
   → BE Phase B (retrieval + citations)
   → BE Phase C (Studio generators)
   → FE Phase 7 (full SSE/citation dashboards)
   → FE Phase 8 (optimistic UI)
```

---

## Explicitly NOT next (evidence-gated)

- **DB Phase 3** (Postgres + pgvector) — only with a documented SQLite bottleneck.
- **DB Phase 4** (Celery + Redis) — only after Phase 3 exists.
- **BE G-28** — needs extraction (A-1).
- **ZenNotes Evolution Stage-B installers** — parked.

---

## Phase checklist

Tasks grounded in `_ONGOING/upgrade-plan/{BE,FE,DB}-PLAN.md` and
`_ONGOING/local-knowledge-workbench-roadmap.md`. `⛏` = gated/blocked, decide before coding.

### ☑ FE Phase 4 — close the soak *(done 2026-06-26, no code)*
- [x] Retired the router-compatibility soak; FE Phase 4 marked complete (FE 6 → 7 by count). `urlState.ts` stays load-bearing — see DECISIONS.md 2026-06-26.

### ☑ Version-Aware Compare — BE **H-30** / north-star P1 *(done 2026-06-26)*
- [x] Heuristic decided: **prefix + vN markers**, opt-in via `<vault>/.airead/config.yaml` (`versions.enabled`) — DECISIONS.md
- [x] `GET /api/documents/{id}/versions` — version discovery (off → doc is its own only version)
- [x] Compare API gains a `version_pair` mode; existing path-based Compare unchanged until selected
- [x] Tests: heuristic units + same-folder grouping + endpoint/compare routes (`test_versions.py`, 15 tests)
- [x] FE: "Compare versions" button on the Compare page (gated on the active doc, not folder selection, so flat dated-file vaults work). Calls `compareVersions` (`version_pair=true`); BE errors surface inline when versions are off / no siblings. Verified in-browser (`apps/web/playwright/h30-compare-versions.png`). Command-palette entry deferred — workspace-page nav from a route page is a known gap in the in-progress route migration.

### ☐ Visual Source Board — north-star P7 *(independent, new surface)*
- [ ] ⛏ Decide canvas SDK (tldraw preferred for custom cards vs Excalidraw for sketch MVP)
- [ ] New standalone board route/workspace (left sources · center canvas · right inspector · bottom Assistant Console)
- [ ] Board objects: docs, images, search results, citations, annotations, notes
- [ ] Connectors / groups / highlights / layout regions
- [ ] Assistant Console returns structured board *operations* (not JS); preview before apply; record in board history
- [ ] Persist boards as `.airead/boards/<board>.json` sidecars
- [ ] Exit: place + connect cards, save/load sidecar, AI ops previewed, no real shell/file mutation

---

## ⛏ The fork — extraction → retrieval → citations *(commit or keep parked)*

### ◐ BE Phase A — Extraction lane *(fork committed 2026-06-26, infra-first; heavy parsers still deferred)*
Infra-first slice landed: dep-light plumbing proven end-to-end with a passthrough
parser so Docling/OCR drop into the same seams without touching it. New module
`apps/api/docs_workbench_api/extraction/` (`parsers`, `cache`, `jobs`, `router`);
`test_extraction.py` (6 tests); 482 API tests green.
- [~] **A-1** Docling parser (PDF/DOCX/PPTX/HTML/XLSX) behind `[docling]` — **code landed, 2GB install deferred**. `extraction/docling_parser.py`: heavy import lazy (deferred to first `extract()` in the A-5 worker), `version` pinned to the installed docling dist so an upgrade busts the A-4 cache key. Conditionally registered in the `_REGISTRY` seam via `find_spec` (no PyTorch at startup when absent); `importorskip` test exercises the real path + A-4 cache the moment docling lands. **To finish:** `pip install -e 'apps/api[docling]'`, drop a real PDF at `apps/api/tests/fixtures/sample.pdf`, run `test_docling_pdf_blocks_carry_pages` for the page-number exit criterion.
- [ ] **A-2** RapidOCR fallback for images/scanned PDFs (`[ocr]`); citations carry `engine` + `confidence`
- [ ] **A-3** Optional MarkItDown wrapper (`[markitdown]`) — only after a spike on real vault files
- [x] **A-4** Sidecar cache contract keyed by `(path, mtime, size, parser_name, parser_version)`; `GET /api/cache?path=` (`extraction/cache.py`)
- [x] **A-5** Extraction job control plane — `ProcessPoolExecutor` (forkserver, not threads/BackgroundTasks), `POST /api/extract`, `GET /api/jobs/{id}` + `/events` (SSE `{type,payload,ts}`) + `/cancel`, durable `.airead/jobs/jobs.sqlite3` ledger (`extraction/jobs.py`, `extraction/router.py`)

### ☐ BE Phase B — Retrieval lane *(builds on A; useful even without an LLM)*
- [ ] **B-6** `POST /api/retrieve` → `Citation[]` (path/heading/line/page/snippet/engine/confidence/rank)
- [ ] **B-7** Hybrid search: MATCH first (done), optional `sqlite-vec` + embeddings lane, score-fused merge
- [ ] **B-8** Scope filters — shared `SourceSet` model used by both `/api/search` and `/api/retrieve`
- [ ] **B-9** ⛏ Optional `PgVectorBackend` behind the `SearchBackend` protocol (gated on B-7 landing + DB Phase 3)

### ☐ BE Phase C — Studio generators *(each requires `citations: Citation[]`; ~2 weeks each)*
- [ ] **C-10** Briefing · **C-11** FAQ · **C-12** Timeline
- [ ] **C-13** Glossary · **C-14** Study guide / flashcards · **C-15** Compare-diff narrative
- [ ] `StudioCitationResolver` binds free-text markers → `Citation` rows; fail closed after N retries

### ☐ BE Phase D — Annotation / memory *(also behind A)*
- [ ] **D-16** Cross-document annotation graph (`/api/annotations/by-tag`, `/by-source`)
- [ ] **D-17** Memory promotion → `.airead/memory/<path>.chat.md`, re-indexed by Search-4
- [ ] **D-18** Entity index (optional, later) — `.airead/index/entities.sqlite3`

### ☐ FE Phase 7 — full dashboards *(foundation slice shipped; these are the gated rest)*
- [ ] `/indexing` extraction job dashboard — SSE `GET /api/jobs/{id}/events` (needs BE A-5), reuse `AIChatProvider` envelope
- [ ] `/documents/$id` metadata + versions + chunks debug (needs BE B + DB chunk tables)
- [ ] `/ask` becomes the Studio entry surface (one button per BE Phase C generator)

### ☐ FE Phase 8 — Optimistic UI *(do not enable earlier)*
- [ ] ⛏ Wait for BE `document_version_id` on mutation payloads (BE B + DB Phase 2)
- [ ] Enable per-surface behind a flag: annotations · bookmarks · memory promotions · rename/move
- [ ] Each mutation sends cached `document_version_id`; on conflict roll back + toast

### ☐ DB Phase 3 — Postgres + pgvector *(only with a proven SQLite bottleneck)*
- [ ] `db/` dir (SQLAlchemy 2 models + Alembic), install `pg_trgm`/`pgvector` on connect
- [ ] `PgVectorBackend(SearchBackend)`; `POST /api/admin/migrate-to-postgres` round-trip; CI matrix slot
- [ ] Exit: top-K overlap > 0.8 vs SQLite; migration loses no data; degrades gracefully without `[postgres]`

### ☐ DB Phase 4 — Celery + Redis *(only when Phase 3 lands)*
- [ ] `workers/` Celery app; move A-5 handlers to Celery tasks under `[celery]`
- [ ] `BackgroundTaskBackend` protocol so `ProcessPoolExecutor` and Celery share an interface + the same state machine
