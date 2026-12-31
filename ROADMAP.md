# Docs Workbench Roadmap and Next Steps

Status: **current** (2026-10-22). Replaces the 2026-06-21 roadmap, archived at
[`ai_docs/_ARCHIVE/tracking/2026-06-21-roadmap-snapshot.md`](ai_docs/_ARCHIVE/tracking/2026-06-21-roadmap-snapshot.md).
It doesn't authorize work by itself: the owner picks an item, then it gets a plan.

Companions: [`GOALS.md`](GOALS.md) (goals and guard rails), [`NOW.md`](NOW.md) (current focus), [`NEXT.md`](NEXT.md) (the ordered
queue of what to build next), [`DECISIONS.md`](DECISIONS.md).

2026-12-23: §4 and §5 moved to `NEXT.md`; the stale living-state files in §6 were archived under
[`ai_docs/_ARCHIVE/`](ai_docs/_ARCHIVE/README.md).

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
| Daily launchers | Built page: `./docs-workbench.sh lite` and `docs-workbench-desktop`. `docs-workbench-run` is the development setup (Vite) | launcher scripts |
| Board stress | 60 fps pan at 4k shapes | [Board Phase 2 closeout](ai_docs/closeouts/2026-10-20-board-phase-2-drawing-board-feel.md) |
| Extraction | PDFs and scans searchable from the extraction cache; citations carry page, engine, confidence | [A-1](ai_docs/closeouts/2026-07-05-a1-docling-pdf-retrieval.md), [A-2](ai_docs/closeouts/2026-07-05-a2-ocr-scanned-pdfs.md) |

## 2. Shipped since the last roadmap (2026-06-21)

| When | What shipped | Docs |
|---|---|---|
| 2026-06-25 | Shared agent guidance centralized in `.agents/` | `b900c04`, [docs/3-dev/centralized-agent-setup.md](docs/3-dev/centralized-agent-setup.md) |
| 2026-06-26 | FE Phase 4 router soak closed (FE 7/9) | DECISIONS.md 2026-06-26 |
| 2026-06-26 | Version-aware Compare: BE H-30 + FE "Compare versions" button | DECISIONS.md 2026-06-26 |
| 2026-06-26 | Extraction fork **committed**: A-4 cache + A-5 job control plane | `b357b09` |
| 2026-06-28 | `POST /api/retrieve` + locked Citation schema + Ask Sources panel (P-a) | [CITATION-SCHEMA-DECISION](ai_docs/discussions/2026-06-28-citation-schema-decision.md) |
| 2026-06-28 | Dev CORS accepts any localhost port | DECISIONS.md 2026-06-28 |
| 2026-06-30 | Grounded Ask ("Use as context"); Reader polish batch (P-b); Search preview pane (P-c); Compare file basket (P-d) | [GROUNDED-ASK-INTEGRATION](ai_docs/discussions/2026-06-28-grounded-ask-integration-decision.md), closeouts 2026-06-30 |
| 2026-07-01 | Compare **Desk**: annotatable panes + Notes drawer (P-e) | [closeout](ai_docs/closeouts/2026-07-01-fe-pe-compare-annotatable-panes.md) |
| 2026-07-02 | Notes as an Ask source (P-f); citation "Open in Reader" + heading scroll | closeouts 2026-07-02 |
| 2026-07-05 | A-1 Docling (PDF/DOCX/PPTX/…) and A-2 OCR (bundled rapidocr) into search/retrieve | closeouts 2026-07-05 |
| 2026-07-06 | Notebook spine (P-g); Board v1 on tldraw: `/board`, doc cards, save/load, Open in Reader | closeouts 2026-07-06 |
| 2026-07-10 | Board v1: Sources rail, Assistant Console, custom `docCard` shape; Reader scroll-jank fix; all of it merged to `main` | `f73834f`, [closeout](ai_docs/closeouts/2026-07-10-reader-scroll-jank-fix.md) |
| 2026-10-17/18 | Studies: switch latency vs ZenNotes, read-first fast path, visual-evidence feasibility | [§6](#6-old-and-stale-documents-triage) |
| 2026-10-19 | Zustand Track A: selection store, memoized source column / shell children, render scope, URL write-behind | closeouts 2026-10-19 |
| 2026-10-19 | Workspace switch keeps the old workspace while loading; scan errors as a focused dialog; outline no longer jumps | `139404e`, `c4d0a4a`, `a716b35` |
| 2026-12-24 | Fast path steps 1 and 4 (NEXT N3): reading builds no editor, one CodeMirror view per pane, the previous document stays up while the next loads, neighbours preloaded with their editor text; Recents records opens only (`POST /api/recents`) | [perf note](ai_docs/performance/2026-12-24-file-switch-fixes.md) |
| 2026-10-20/21 | **Board v2 Phases 0–5**: autosave + SQLite history, tldraw 5.5.2 native UI, pages + vector PDF export, citation cards both ways with Reader/Search/Ask/Compare, Board as a workspace tab with tree drag-drop | [board-v2 plan](ai_docs/_ONGOING/board-v2/README.md), closeouts 2026-10-20/21 |

## 3. Every track, old and new

### 3.1 Product and engineering tracks

| Track | Plan | Age | Phases | Status |
|---|---|---|---|---|
| ZenNotes Evolution | [`zennotes-evolution/`](ai_docs/_DONE/zennotes-evolution/README.md) | Old | 6/6 | ✅ closed 2026-06-13. Stage B installers ⏸ parked |
| ZenNotes Polish | [`zennotes-polish/`](ai_docs/_DONE/zennotes-polish/MASTER-PLAN.md) | Old | 8/8 | ✅ closed |
| Metadata Model | [`metadata-model/`](ai_docs/_DONE/metadata-model/MASTER-PLAN.md) | Old | 6/6 | ✅ closed 2026-06-15 |
| Unify Reader/Editor (ADR-010) | [`unify-reader-editor/`](ai_docs/_DONE/unify-reader-editor/README.md) | Old | 6/6 | ✅ closed 2026-06-15. Re-anchoring follow-ups open |
| Reader Perf | [`reader-perf/`](ai_docs/_DONE/reader-perf/README.md) | Old | Gate A | ✅ closed. October latency work continues it (below) |
| Upgrade Plan: FE | [`FE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md) | Old | 7/9 | ◐ P7 foundation slice only; P8 ⏸ |
| Upgrade Plan: BE foundation | [`BE-DB-FOUNDATION-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md) | Old | P0 + Phase 1 | ✅ 2026-06-19 |
| Upgrade Plan: BE lanes A–H | [`BE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md) | Old | — | ◐ see §3.2 |
| Upgrade Plan: DB | [`DB-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md) | Old | 2/4 | ◐ P3/P4 ⏸ evidence-gated |
| Page-value spine (P-a…P-g) | [`PAGE-VALUE-DISCUSSION`](ai_docs/discussions/2026-06-28-page-value-discussion.md), [2026-06-28 `NEXT.md`](ai_docs/_ARCHIVE/living-state/NEXT-2026-06-28.md) | New | 7/7 | ✅ 2026-06-28 → 07-06 |
| Visual Source Board v1 | [2026-06-28 `NEXT.md`](ai_docs/_ARCHIVE/living-state/NEXT-2026-06-28.md) § Visual Source Board | New | all rungs | ✅ 2026-07-10 |
| **Board v2** | [`board-v2/`](ai_docs/_ONGOING/board-v2/README.md) | New | 6/6 + Later | ✅ Phases 0–5 (2026-10-21). "Later" row ⬜ |
| **Zustand + unified renderer** | [`zustand-unified-renderer/`](ai_docs/_ONGOING/zustand-unified-renderer/README.md) | New | A: 5 · B: 5 | ◐ Track A done or parked; Track B (renderer) ⬜ |
| Read-first fast path | [routes + fast-path study](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md) | New | 11 steps | ◐ 6 done or partly done, see §3.3 |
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
`POST /api/ai/memory/promote` (D-17) exist in `main.py`; the 2026-06-28 `NEXT.md` listed
them as not started. `/by-source` and D-18 entity index ⬜.

### 3.3 Read-first fast path, step by step

From the [2026-10-18 study](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md) §4.

| # | Step | Status |
|---|---|---|
| 0 | Daily launchers use the prod build | ✅ 2026-12-30: `./docs-workbench.sh lite` and the desktop launchers |
| 1 | Reading doesn't build the editor (lazy `EditorPane`) | ✅ 2026-12-24. The "Reading" default mode is still an owner decision |
| 2 | O(1) selection (store) | ✅ Track A1 |
| 3 | URL mirrors state | ◐ write-behind (A4). Push-on-switch for Back is an owner decision |
| 4 | No unmount while switching | ✅ 2026-12-24. The loading surface takes over only after 180 ms, or when nothing is open |
| 5 | Keep-alive tabs (`<Activity>`) | ⬜ (Board uses CSS hiding: `<Activity>` disposes tldraw) |
| 6 | Client content store + `POST /api/files/batch` | ⬜ |
| 7 | Sidecars after paint, one `doc-meta` call | ⬜ |
| 8 | Push file watching (`watchfiles` + SSE) | ⬜ |
| 9 | Screens inside the shell | ◐ Board done (Phase 5); Indexing not |
| 10 | Perf guard (`perf:switch` budget) | ◐ stress tools exist under `tools/`; no budget gate |

## 4. Next steps

Moved to [`NEXT.md`](NEXT.md) on 2026-12-23. `NEXT.md` is the one ordered queue (Now, Next, Later and gated,
Housekeeping, Open owner decisions). The item numbers (N1–N3, X1–X6) are unchanged.

## 5. Explicitly not now

Moved to [`NEXT.md`](NEXT.md#explicitly-not-now) on 2026-12-23.

## 6. Old and stale documents: triage

| Document | Age | What it says | What is true | Verdict |
|---|---|---|---|---|
| `ROADMAP.md` (2026-06-21) | Old | Extraction fork undecided; Board not started | Fork committed and shipped; Board v1 + v2 shipped | Stale → updated (this file); archived |
| [`NEXT.md`](ai_docs/_ARCHIVE/living-state/NEXT-2026-06-28.md) (2026-06-28, rows to 07-10) | New | Feature flow; Phase D unchecked; job dashboard "needs A-5" | Accurate to 07-10; D-16/D-17 partly built; A-5 shipped; no October work | Archived 2026-12-23. The root `NEXT.md` is now the queue from §4 |
| [`NOW.md`](NOW.md) | Old + New | Header: fast reading next (2026-12-22) | Body was May–June history | Current. History moved to `ai_docs/_ARCHIVE/living-state/` 2026-12-23 |
| [`BACKLOG.md`](ai_docs/_ARCHIVE/living-state/BACKLOG.md) | Old | Template "Now" items; ZenNotes Evolution 1–5 and Polish 0/8 unchecked | All shipped in June; template items obsolete | Archived 2026-12-23. No open item was lost |
| [`TODO.md`](ai_docs/_ARCHIVE/living-state/TODO.md) | Old | "Start BE/DB foundation", "Start ZenNotes polish" unchecked until 2026-12-22 | Both done (2026-06-19, 2026-06-14); ticked 2026-12-22 | Archived 2026-12-23. Real-vault rerun **Open**, now in `NEXT.md` Housekeeping |
| [`ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md`](ai_docs/_ARCHIVE/scaffold/docs/1-product/roadmap.md) | Old | Template milestones; ZenNotes tracks unchecked, Polish 0/8 | All shipped | Archived 2026-12-23 |
| [`docs/context/current.md`](ai_docs/_ARCHIVE/living-state/docs-context-current.md) (2026-06-25) | Old | Session handoff | Four months behind | Archived 2026-12-23. `NOW.md` is the handoff |
| `ai_docs/_ARCHIVE/tracking/2026-06-18-roadmap-status-snapshot.md` | Old | Status snapshot | Superseded on 2026-06-21 | Overtaken; archived 2026-12-23 |
| `ai_docs/_ARCHIVE/tracking/upgrade-plan-phase-ledger.md` (2026-06-19) | Old | BE/DB foundation complete | True; no Phase A/B/D progress recorded | Archived 2026-12-23. Status is §3 of this file |
| `ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md` (2026-06-12) | Old | 9 phases, "Roadmap" | Phases 1, 2, 3, 7 shipped; 4, 5, 6 partly | Direction still valid. Status note added 2026-12-23 |
| `ai_docs/_ONGOING/upgrade-plan/README.md` (2026-06-12) | Old | "FE in progress; BE/DB are planning artifacts" | BE foundation and Phase A shipped | Status note added 2026-12-23 |
| `upgrade-plan/{FE,BE,DB}-PLAN.md` | Old | Item definitions (A-3, B-7…, C, D, P7, P8, DB P3/P4) | Still the definitions; no inline status | Open (reference) |
| `upgrade-plan/BE-DB-FOUNDATION-PLAN.md` | Old | Foundation plan | Complete 2026-06-19 | Done |
| `upgrade-plan/HANDOFF*.md`, `AUDIT-2026-05-20-*`, `PHASE-6-STATUS-*` | Old | Session handoffs (May) | History | Done |
| `ai_docs/_DONE/`: `zennotes-evolution/`, `zennotes-polish/`, `unify-reader-editor/` | Old | Closed | Closed | Done (moved from `_ONGOING/` 2026-12-23) |
| `metadata-model/MASTER-PLAN.md` | Old | Status line: "Phase 5 done" | Phase 6 done 2026-06-15 | Status note added 2026-12-23 |
| `reader-perf/` | Old | Gate A: fetch-bound; Electron in-process read is the only lever left | October study found the dev build and re-renders dominate the felt cost | Done; partly overtaken |
| `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` | Old | Dimension roadmap (Search, Test, Docs lanes) | Search-1…3, Quality-1…4, Docs-1 done; Test-1, Test-5, Docs-2 not re-checked since 2026-05-18 | Stale: re-check before use |
| `ai_docs/discussions/2026-06-28-page-value-discussion.md` | New | P-a…P-g | All shipped | Done |
| `ai_docs/discussions/2026-06-28-citation-schema-decision.md`, `2026-06-30-compare-*`, `2026-07-01-compare-*`, `2026-06-28-grounded-ask-integration-decision.md` | New | Decisions and spikes | Implemented | Done (moved out of the repo root 2026-12-23) |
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
