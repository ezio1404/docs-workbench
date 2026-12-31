# NEXT

The ordered queue: what to build next, and in what order. This file is the only
place the order is written.

| Question | File |
|---|---|
| Why, and which guard rails apply | [`GOALS.md`](GOALS.md) |
| Where every track stands, and what shipped | [`ROADMAP.md`](ROADMAP.md) |
| What to build next, in order | this file |
| What is in flight right now | [`NOW.md`](NOW.md) |

How it is kept true:

- This file does not authorize work. The owner picks an item, then it gets a plan
  under `ai_docs/_ONGOING/`.
- When work starts on an item, name it in `NOW.md`.
- When an item ships, strike it here and add a row to `ROADMAP.md` §2.
- Ordered by value per effort.

Last reviewed: 2026-12-23. The queue below was moved here unchanged from
`ROADMAP.md` §4 and §5 (written 2026-10-22, last touched 2026-12-22), except for
the measurement note under "Now". The previous `NEXT.md` (2026-06-28) is kept at
[`ai_docs/_ARCHIVE/living-state/NEXT-2026-06-28.md`](ai_docs/_ARCHIVE/living-state/NEXT-2026-06-28.md).

## Now

| # | Step | Why | Size |
|---|---|---|---|
| N1 | ~~Merge `feat/zustand-unified-renderer` into `main`~~ ✅ 2026-10-31; start Track B on a fresh branch | Two tracks shared one branch | S |
| N2 | ~~Fast path step 0: daily launchers load the built `dist/`~~ ✅ 2026-12-30: `./docs-workbench.sh lite` and the desktop launchers | ~750 → ~45 ms per switch, no product code | S |
| N3 | ~~Fast path steps 1 + 4: reading skips the editor; no body unmount on switch~~ ✅ 2026-12-24, see the [perf note](ai_docs/performance/2026-12-24-file-switch-fixes.md) | The rest of the "minimum fast reading bundle" | S–M |

N2's "~750 → ~45 ms" was measured in October on WSL2. On native Windows (2026-12-23, Editor mode, p50)
the dev build took 62 ms warm and 148 ms cold; prod took 24 ms warm and 89 ms cold. See the
[latency audit](ai_docs/performance/2026-12-23-windows-native-switch-latency-audit.md). Current Windows numbers:
[2026-12-30 note](ai_docs/performance/2026-12-30-windows-file-switch-after-merge.md).

## Next

| # | Step | Source | Size |
|---|---|---|---|
| X1 | Renderer B0 parity harness (vitest), then B1–B3 unified pipeline, KaTeX, Shiki | [zustand-unified-renderer](ai_docs/_ONGOING/zustand-unified-renderer/README.md) | L |
| X2 | `/indexing` extraction job dashboard over `GET /api/jobs/{id}/events` | FE-PLAN P7; unblocked by A-5 | M |
| X3 | Studio C-10 Briefing (first generator) | BE-PLAN Phase C; unblocked by citations | L |
| X4 | Visual evidence Phase 0–1 (API key, then regions + crops in BE) | [feasibility study](ai_docs/discussions/2026-10-18-visual-evidence-feasibility-study.md) §7 | M–L |
| X5 | Fast path steps 5–8 (keep-alive tabs, content store, batched sidecars, push watch) | `ROADMAP.md` §3.3 | M each |
| X6 | Board swap: tldraw → mydraw, once the gate passes. Templates, collaboration and Excalidraw are handled in mydraw | [GOALS.md](GOALS.md) | — |

## Later and gated

- B-7 embeddings / semantic search: needs the **D7** yes/no (local model only).
- A-3 MarkItDown: spike on real vault files first.
- FE Phase 8 optimistic UI: needs `document_version_id` on mutation payloads.
- DB Phase 3 (Postgres + pgvector) and Phase 4 (Celery + Redis): only with a measured SQLite bottleneck.
- MCP server (D13): not until a client exists; `/api/retrieve` is the contract.
- ZenNotes Stage B installers: parked.
- tldraw licence: the canvas is hidden on an https production origin without one. Decided 2026-11-09: mydraw replaces it before any distribution.

## Housekeeping (any time, small)

- Board notes from the Phase 4/5 closeouts: toolbar wraps at 1600 px; the Search/Compare/Ask arrival hand-offs may now be dead code; drag a Reader selection or Search result onto the canvas; Phase 1's IndexedDB crash journal was not built.
- Page-value deferrals: Notebook rename/delete UI (API exists) and notebook scope across reload; Compare per-pane bookmark list; Compare search-to-add (B) and open-tabs seed (D).
- Rerun `tools/runtime-metrics-cdp-measure.cjs` on the real vault before product-level perf claims (open since 2026-05-20).
- Real vault on `/mnt/c` is the largest backend lever (~15–50× per request); moving it to ext4 is an environment change.
- Refresh the documents still marked Stale in `ROADMAP.md` §6 (the living-state ones were archived 2026-12-23).

## Open owner decisions

| Decision | Blocks |
|---|---|
| D7: commit to a local embedding model? | B-7 semantic search and Ask recall |
| Default mode "Reading" instead of "Editor"? | Most of fast path step 1's gain |
| Push history on file switch (Back works)? | Fast path step 3 |
| ~~Excalidraw: read-only view, second Board engine, or MCP?~~ Decided 2026-11-09: handled in mydraw | — |
| ~~tldraw licence~~ Decided 2026-11-09: **replace tldraw with our own mydraw** (`test_projects/mydraw-board`, in development); BlockSuite is R&D there. Swap gate in [`GOALS.md`](GOALS.md) | Any distribution, until the swap |

## Explicitly not now

DB Phase 3/4, FE Phase 8, B-9 pgvector, MCP, Stage B installers. Each has a
named gate under "Later and gated"; none is unfinished work.

## Where each open item is defined

The queue names items by ID. Their definitions are not repeated here.

| IDs | Defined in |
|---|---|
| N2, N3, X5, fast path steps 0–10 | [2026-10-18 fast-path study](ai_docs/discussions/2026-10-18-routes-screens-and-read-fast-path.md) §4; status in `ROADMAP.md` §3.3 |
| X1 (renderer B0–B3) | [`zustand-unified-renderer/`](ai_docs/_ONGOING/zustand-unified-renderer/README.md) |
| X2, FE Phase 7, FE Phase 8 | [`FE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md) |
| X3 (Studio C-10…C-15), A-3, B-7, B-8, B-9, D-16…D-18 | [`BE-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md); status in `ROADMAP.md` §3.2 |
| X4 (visual evidence) | [feasibility study](ai_docs/discussions/2026-10-18-visual-evidence-feasibility-study.md) §7 |
| X6 (Board swap) | swap gate in [`GOALS.md`](GOALS.md) |
| DB Phase 3, DB Phase 4 | [`DB-PLAN.md`](ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md) |

The 2026-06-28 snapshot also holds a "you'll see / done when" line for each of
these items. D-16 and D-17 are further along than it says: `GET /api/annotations/by-tag`
and `POST /api/ai/memory/promote` exist in `apps/api/docs_workbench_api/main.py`;
`/by-source` does not.
