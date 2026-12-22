# Docs Workbench Roadmap and Next Steps

Status: **current** (2026-10-22). Replaces the 2026-06-21 roadmap, archived at
[`ai_docs/____Tracking/2026-06-21-roadmap-snapshot.md`](ai_docs/____Tracking/2026-06-21-roadmap-snapshot.md).
It doesn't authorize work by itself: the owner picks an item, then it gets a plan.

Companions: [`GOALS.md`](GOALS.md) (goals and guard rails), [`NOW.md`](NOW.md) (current focus), [`NEXT.md`](NEXT.md) (feature
flow, accurate up to 2026-07-10), [`DECISIONS.md`](DECISIONS.md).

**How to read the tables:**

- **Age:** **Old** = planned before 2026-06-21 (the last roadmap). **New** =
  planned or started after it.
- **Status:** ✅ done · ◐ partly done · ⬜ not started · ⏸ gated or parked.
- **Verdict** (documents, §6): **Current** (status text is true) · **Done**
  (shipped, keep as history) · **Open** (still wanted) · **Overtaken** (a
  different solution shipped) · **Stale** (status text is wrong; fix or
  archive).

## 1. Where the project stands (measured)

| Measure | Value | Source |
|---|---|---|
| API tests | 513 passed, 0 skipped, 35 s | `uv run pytest -q` in `apps/api`, 2026-10-22 |
| Branch | `feat/zustand-unified-renderer` fast-forward merged into `main` 2026-10-31 (30 commits; `main` was `f73834f`, 2026-07-10) | `git log f73834f..main` |
| Tree-click → content, dev build | ~750 ms per switch | [switch-latency report](ai_docs/discussions/2026-10-17-product-test-latency-and-category-comparison.md) |
| Same, prod build | ~45 ms (ZenNotes ~15 ms) | same |
| Daily launchers | Still serve the **Vite dev** build (`docs-workbench-desktop`, `docs-workbench-run`) | launcher scripts |
| Board stress | 60 fps pan at 4k shapes | [Board Phase 2 closeout](ai_docs/closeouts/2026-10-20-board-phase-2-drawing-board-feel.md) |
| Extraction | PDFs and scans searchable from the extraction cache; citations carry page, engine, confidence | [A-1](ai_docs/closeouts/2026-07-05-a1-docling-pdf-retrieval.md), [A-2](ai_docs/closeouts/2026-07-05-a2-ocr-scanned-pdfs.md) |

## 2. Shipped since the last roadmap (2026-06-21)

| When | What shipped | Docs |
|---|---|---|
| 2026-06-25 | Shared agent guidance centralized in `.agents/` | `b900c04`, [CENTRALIZED-AGENT-SETUP.md](CENTRALIZED-AGENT-SETUP.md) |
| 2026-06-26 | FE Phase 4 router soak closed (FE 7/9) | DECISIONS.md 2026-06-26 |
| 2026-06-26 | Version-aware Compare: BE H-30 + FE "Compare versions" button | DECISIONS.md 2026-06-26 |
| 2026-06-26 | Extraction fork **committed**: A-4 cache + A-5 job control plane | `b357b09` |
| 2026-06-28 | `POST /api/retrieve` + locked Citation schema + Ask Sources panel (P-a) | [CITATION-SCHEMA-DECISION](CITATION-SCHEMA-DECISION-2026-06-28.md) |
| 2026-06-28 | Dev CORS accepts any localhost port | DECISIONS.md 2026-06-28 |
| 2026-06-30 | Grounded Ask ("Use as context"); Reader polish batch (P-b); Search preview pane (P-c); Compare file basket (P-d) | [GROUNDED-ASK-INTEGRATION](GROUNDED-ASK-INTEGRATION-2026-06-28.md), closeouts 2026-06-30 |
| 2026-07-01 | Compare **Desk**: annotatable panes + Notes drawer (P-e) | [closeout](ai_docs/closeouts/2026-07-01-fe-pe-compare-annotatable-panes.md) |
| 2026-07-02 | Notes as an Ask source (P-f); citation "Open in Reader" + heading scroll | closeouts 2026-07-02 |
| 2026-07-05 | A-1 Docling (PDF/DOCX/PPTX/…) and A-2 OCR (bundled rapidocr) into search/retrieve | closeouts 2026-07-05 |
| 2026-07-06 | Notebook spine (P-g); Board v1 on tldraw: `/board`, doc cards, save/load, Open in Reader | closeouts 2026-07-06 |
| 2026-07-10 | Board v1: Sources rail, Assistant Console, custom `docCard` shape; Reader scroll-jank fix; all of it merged to `main` | `f73834f`, [closeout](ai_docs/closeouts/2026-07-10-reader-scroll-jank-fix.md) |
| 2026-10-17/18 | Studies: switch latency vs ZenNotes, read-first fast path, visual-evidence feasibility | [§6](#6-old-and-stale-documents-triage) |
| 2026-10-19 | Zustand Track A: selection store, memoized source column / shell children, render scope, URL write-behind | closeouts 2026-10-19 |
| 2026-10-19 | Workspace switch keeps the old workspace while loading; scan errors as a focused dialog; outline no longer jumps | `139404e`, `c4d0a4a`, `a716b35` |
| 2026-10-20/21 | **Board v2 Phases 0–5**: autosave + SQLite history, tldraw 5.5.2 native UI, pages + vector PDF export, citation cards both ways with Reader/Search/Ask/Compare, Board as a workspace tab with tree drag-drop | [board-v2 plan](ai_docs/_ONGOING/board-v2/README.md), closeouts 2026-10-20/21 |

## 3. Every track, old and new

### 3.1 Product and engineering tracks

| Track | Plan | Age | Phases | Status |
|---|---|---|---|---|
| ZenNotes Evolution | [`zennotes-evolution/`](ai_docs/_ONGOING/zennotes-evolution/README.md) | Old | 6/6 | ✅ closed 2026-06-13. Stage B installers ⏸ parked |
| ZenNotes Polish | [`zennotes-polish/`](ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md) | Old | 8/8 | ✅ closed |
| Metadata Model | [`metadata-model/`](ai_docs/_ONGOING/metadata-model/MASTER-PLAN.md) | Old | 6/6 | ✅ closed 2026-06-15 |
| Unify Reader/Editor (ADR-010) | [`unify-reader-editor/`](ai_docs/_ONGOING/unify-reader-editor/README.md) | Old | 6/6 | ✅ closed 2026-06-15. Re-anchoring follow-ups open |
| Reader Perf | [`reader-perf/`](ai_docs/_ONGOING/reader-perf/README.md) | Old | Gate A | ✅ closed. October latency work continues it (below) |
| Upgrade Plan: FE | [`FE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md) | Old | 7/9 | ◐ P7 foundation slice only; P8 ⏸ |
| Upgrade Plan: BE foundation | [`BE-DB-FOUNDATION-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md) | Old | P0 + Phase 1 | ✅ 2026-06-19 |
| Upgrade Plan: BE lanes A–H | [`BE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md) | Old | — | ◐ see §3.2 |
| Upgrade Plan: DB | [`DB-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md) | Old | 2/4 | ◐ P3/P4 ⏸ evidence-gated |
| Page-value spine (P-a…P-g) | [`PAGE-VALUE-DISCUSSION`](PAGE-VALUE-DISCUSSION-2026-06-28.md), [`NEXT.md`](NEXT.md) | New | 7/7 | ✅ 2026-06-28 → 07-06 |
| Visual Source Board v1 | [`NEXT.md`](NEXT.md) § Visual Source Board | New | all rungs | ✅ 2026-07-10 |
| **Board v2** | [`board-v2/`](ai_docs/_ONGOING/board-v2/README.md) | New | 6/6 + Later | ✅ Phases 0–5 (2026-10-21). "Later" row ⬜ |
| **Zustand + unified renderer** | [`zustand-unified-renderer/`](ai_docs/_ONGOING/zustand-unified-renderer/README.md) | New | A: 5 · B: 5 | ◐ Track A done or parked; Track B (renderer) ⬜ |
| Read-first fast path | [routes + fast-path study](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md) | New | 11 steps | ◐ 3 done or partly done, see §3.3 |
| Visual evidence for Ask | [feasibility study](ai_docs/discussions/2026-10-18-visual-evidence-feasibility-study.md) | New | 5 phases | ⬜ feasible; Phase 0 needs an API key |

### 3.2 North star and the BE chain

North star: [`local-knowledge-workbench-roadmap.md`](ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md)
(Old, direction only). Each phase is realized by a track above.

| # | North-star phase | Realized by | Status |
|---|---|---|---|
| 0 | Roadmap hygiene | this file | ✅ |
| 1 | Version-aware compare | BE H-30 + FE button | ✅ 2026-06-26 |
| 2 | Editor + preview | Unify Reader/Editor | ✅ (editing default-on, ADR-010) |
| 3 | Extraction lane | BE Phase A | ✅ A-1, A-2, A-4, A-5. A-3 MarkItDown ⬜ optional |
| 4 | Citation-first retrieval | BE Phase B | ◐ B-6 ✅ (markdown, notes, PDFs, scans). B-7 embeddings ⏸ (D7), B-8 shared scope model ⬜, B-9 pgvector ⏸ |
| 5 | FE operational routes | FE Phase 7 | ◐ `/indexing` + `/documents/$id` foundation. **Job dashboard is unblocked** (A-5 exists) but ⬜ |
| 6 | Grounded Ask + Studio | BE Phase C | ◐ grounded Ask ✅. Studio generators C-10…C-15 ⬜, **unblocked** (citations exist) |
| 7 | Visual source board | Board v1 + v2 | ✅ 2026-07-10 / 2026-10-21 |
| 8 | Hardening and scale | DB P3/P4, E2E | ⏸ evidence-gated |

BE Phase D (annotation / memory): ◐. `GET /api/annotations/by-tag` (D-16) and
`POST /api/ai/memory/promote` (D-17) exist in `main.py`; `NEXT.md` still lists
them as not started. `/by-source` and D-18 entity index ⬜.

### 3.3 Read-first fast path, step by step

From the [2026-10-18 study](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md) §4.

| # | Step | Status |
|---|---|---|
| 0 | Daily launchers use the prod build | ⬜ launchers still run Vite dev |
| 1 | Reading doesn't build the editor (lazy `EditorPane`) | ⬜ |
| 2 | O(1) selection (store) | ✅ Track A1 |
| 3 | URL mirrors state | ◐ write-behind (A4). Push-on-switch for Back is an owner decision |
| 4 | No unmount while switching | ⬜ `ReaderSwitchPendingSurface` still swaps the body |
| 5 | Keep-alive tabs (`<Activity>`) | ⬜ (Board uses CSS hiding: `<Activity>` disposes tldraw) |
| 6 | Client content store + `POST /api/files/batch` | ⬜ |
| 7 | Sidecars after paint, one `doc-meta` call | ⬜ |
| 8 | Push file watching (`watchfiles` + SSE) | ⬜ |
| 9 | Screens inside the shell | ◐ Board done (Phase 5); Indexing not |
| 10 | Perf guard (`perf:switch` budget) | ◐ stress tools exist under `tools/`; no budget gate |

## 4. Next steps

Ordered by value per effort.

### Now

| # | Step | Why | Size |
|---|---|---|---|
| N1 | ~~Merge `feat/zustand-unified-renderer` into `main`~~ ✅ 2026-10-31; start Track B on a fresh branch | Two tracks shared one branch | S |
| N2 | Fast path step 0: daily launchers load the built `dist/` | ~750 → ~45 ms per switch, no product code | S |
| N3 | Fast path steps 1 + 4: reading skips the editor; no body unmount on switch | The rest of the "minimum fast reading bundle"; no new endpoint | S–M |

### Next

| # | Step | Source | Size |
|---|---|---|---|
| X1 | Renderer B0 parity harness (vitest), then B1–B3 unified pipeline, KaTeX, Shiki | [zustand-unified-renderer](ai_docs/_ONGOING/zustand-unified-renderer/README.md) | L |
| X2 | `/indexing` extraction job dashboard over `GET /api/jobs/{id}/events` | FE-PLAN P7; unblocked by A-5 | M |
| X3 | Studio C-10 Briefing (first generator) | BE-PLAN Phase C; unblocked by citations | L |
| X4 | Visual evidence Phase 0–1 (API key, then regions + crops in BE) | [feasibility study](ai_docs/discussions/2026-10-18-visual-evidence-feasibility-study.md) §7 | M–L |
| X5 | Fast path steps 5–8 (keep-alive tabs, content store, batched sidecars, push watch) | §3.3 | M each |
| X6 | Board swap: tldraw → mydraw, once the gate passes. Templates, collaboration and Excalidraw are handled in mydraw | [GOALS.md](GOALS.md) | — |

### Later and gated

- B-7 embeddings / semantic search: needs the **D7** yes/no (local model only).
- A-3 MarkItDown: spike on real vault files first.
- FE Phase 8 optimistic UI: needs `document_version_id` on mutation payloads.
- DB Phase 3 (Postgres + pgvector) and Phase 4 (Celery + Redis): only with a measured SQLite bottleneck.
- MCP server (D13): not until a client exists; `/api/retrieve` is the contract.
- ZenNotes Stage B installers: parked.
- tldraw licence: the canvas is hidden on an https production origin without one. Decided 2026-11-09: mydraw replaces it before any distribution.

### Housekeeping (any time, small)

- Board notes from the Phase 4/5 closeouts: toolbar wraps at 1600 px; the Search/Compare/Ask arrival hand-offs may now be dead code; drag a Reader selection or Search result onto the canvas; Phase 1's IndexedDB crash journal was not built.
- Page-value deferrals: Notebook rename/delete UI (API exists) and notebook scope across reload; Compare per-pane bookmark list; Compare search-to-add (B) and open-tabs seed (D).
- Rerun `tools/runtime-metrics-cdp-measure.cjs` on the real vault before product-level perf claims (TODO.md, open since 2026-05-20).
- Real vault on `/mnt/c` is the largest backend lever (~15–50× per request); moving it to ext4 is an environment change.
- Refresh or archive the Stale documents in §6.

### Open owner decisions

| Decision | Blocks |
|---|---|
| D7: commit to a local embedding model? | B-7 semantic search and Ask recall |
| Default mode "Reading" instead of "Editor"? | Most of fast path step 1's gain |
| Push history on file switch (Back works)? | Fast path step 3 |
| ~~Excalidraw: read-only view, second Board engine, or MCP?~~ Decided 2026-11-09: handled in mydraw | — |
| ~~tldraw licence~~ Decided 2026-11-09: **replace tldraw with our own mydraw** (`test_projects/mydraw-board`, in development); BlockSuite is R&D there. Swap gate in [`GOALS.md`](GOALS.md) | Any distribution, until the swap |

## 5. Explicitly not now

DB Phase 3/4, FE Phase 8, B-9 pgvector, MCP, Stage B installers. Each has a
named gate in §4; none is unfinished work.

## 6. Old and stale documents: triage

| Document | Age | What it says | What is true | Verdict |
|---|---|---|---|---|
| `ROADMAP.md` (2026-06-21) | Old | Extraction fork undecided; Board not started | Fork committed and shipped; Board v1 + v2 shipped | Stale → updated (this file); archived |
| [`NEXT.md`](NEXT.md) (2026-06-28, rows to 07-10) | New | Feature flow; Phase D unchecked; job dashboard "needs A-5" | Accurate to 07-10; D-16/D-17 partly built; A-5 shipped; no October work | Stale (partly current) |
| [`NOW.md`](NOW.md) | Old + New | Header: fast reading next (2026-12-22) | Header true; body is May–June history | Current (header) |
| [`BACKLOG.md`](BACKLOG.md) | Old | Template "Now" items; ZenNotes Evolution 1–5 and Polish 0/8 unchecked | All shipped in June; template items obsolete | Stale. Excalidraw item closed 2026-11-09 |
| [`TODO.md`](TODO.md) | Old | "Start BE/DB foundation", "Start ZenNotes polish" unchecked until 2026-12-22 | Both done (2026-06-19, 2026-06-14); ticked 2026-12-22 | Current. Real-vault rerun **Open** |
| [`docs/1-product/roadmap.md`](docs/1-product/roadmap.md) | Old | Template milestones; ZenNotes tracks unchecked, Polish 0/8 | All shipped | Stale |
| [`docs/context/current.md`](docs/context/current.md) (2026-06-25) | Old | Session handoff | Four months behind | Stale |
| `ai_docs/____Tracking/2026-06-18-roadmap-status-snapshot.md` | Old | Status snapshot | Superseded on 2026-06-21 | Overtaken |
| `ai_docs/____Tracking/upgrade-plan-phase-ledger.md` (2026-06-19) | Old | BE/DB foundation complete | True; no Phase A/B/D progress recorded | Stale |
| `ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md` (2026-06-12) | Old | 9 phases, "Roadmap" | Phases 1, 2, 3, 7 shipped; 4, 5, 6 partly | Stale status; direction still valid |
| `ai_docs/_ONGOING/upgrade-plan/README.md` (2026-06-12) | Old | "FE in progress; BE/DB are planning artifacts" | BE foundation and Phase A shipped | Stale |
| `upgrade-plan/{FE,BE,DB}-PLAN.md` | Old | Item definitions (A-3, B-7…, C, D, P7, P8, DB P3/P4) | Still the definitions; no inline status | Open (reference) |
| `upgrade-plan/BE-DB-FOUNDATION-PLAN.md` | Old | Foundation plan | Complete 2026-06-19 | Done |
| `upgrade-plan/HANDOFF*.md`, `AUDIT-2026-05-20-*`, `PHASE-6-STATUS-*` | Old | Session handoffs (May) | History | Done |
| `zennotes-evolution/`, `zennotes-polish/`, `unify-reader-editor/` | Old | Closed | Closed | Done |
| `metadata-model/MASTER-PLAN.md` | Old | Status line: "Phase 5 done" | Phase 6 done 2026-06-15 | Stale status line |
| `reader-perf/` | Old | Gate A: fetch-bound; Electron in-process read is the only lever left | October study found the dev build and re-renders dominate the felt cost | Done; partly overtaken |
| `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` | Old | Dimension roadmap (Search, Test, Docs lanes) | Search-1…3, Quality-1…4, Docs-1 done; Test-1, Test-5, Docs-2 not re-checked since 2026-05-18 | Stale: re-check before use |
| `PAGE-VALUE-DISCUSSION-2026-06-28.md` | New | P-a…P-g | All shipped | Done |
| `CITATION-SCHEMA-DECISION-*`, `COMPARE-*-DECISION/SPIKE-*`, `GROUNDED-ASK-INTEGRATION-*` (repo root) | New | Decisions and spikes | Implemented | Done; could move under `ai_docs/` |
| `ai_docs/_ONGOING/board-v2/README.md` | New | Phases 0–5 done; "Later" next | True | Current |
| `ai_docs/_ONGOING/zustand-unified-renderer/README.md` | New | Track A done; Track B planned | True | Current |
| `discussions/2026-10-17-product-test-latency-…` | New | 8 recommendations | Step 2 (store) done; the rest open | Open |
| `discussions/2026-10-18-routes-screens-and-read-fast-path.md` | New | 11-step fast path | See §3.3 | Open (partly done) |
| `discussions/2026-10-18-visual-evidence-feasibility-study.md` | New | 5-phase plan | Not started | Open (X4) |
| `discussions/2026-10-20-board-evaluation.md` | New | Autosave, then Board inside AppShell | Both shipped in Board v2 | Done |

## Appendix: where the detail lives

- Closeouts: `ai_docs/closeouts/` (dated; the October ones are listed in §2)
- Decisions: [`DECISIONS.md`](DECISIONS.md); ADRs in `docs/2-architecture/adr/` (latest ADR-011)
- Board: [`ai_docs/_ONGOING/board-v2/README.md`](ai_docs/_ONGOING/board-v2/README.md)
- Latency: [`2026-10-17` report](ai_docs/discussions/2026-10-17-product-test-latency-and-category-comparison.md), [`2026-10-18` fast path](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md)
- BE/FE/DB item definitions: `ai_docs/_ONGOING/upgrade-plan/`
