# Upgrade Plan — FE / BE / DB (synthesis of cgp_1 … cgp_7)

Date: 2026-05-19 (Asia/Manila)
Status: **Accepted / FE in progress.** Not an ADR. FE implementation status lives in `HANDOFF.md` and per-slice closeouts; BE and DB plans remain planning artifacts. The plans below quote primary source from the working tree and the cgp_1–7 discussion files; any contradiction with `docs/1-product/prd.md`, `docs/2-architecture/system-design.md`, or `.agent/rules/overall-architecture/RULE.md` is resolved in favor of those files until an ADR overturns them.

Status check 2026-12-23: the status line above is out of date. The BE foundation
(P0 and Phase 1) shipped 2026-06-19, FE is at 7 of 9 phases, and DB is at 2 of 4
with P3 and P4 gated on evidence. Current status is `ROADMAP.md` §3.1 and §3.2;
the plan files here remain the item definitions.

## Why this folder exists

The user asked for a detailed plan that combines every cgp_X.md note under `ai_docs/discussions/UPGRADE/` into three concrete plans separated by concern: **Frontend (FE)**, **Backend (BE)**, and **Database (DB)**. The cgp series spans seven critiques and proposals; this folder collapses them into one coherent direction, with explicit phasing, file-level seams, contracts, risks, and acceptance gates per area.

The plans are intentionally **menu-shaped, not roadmap-shaped**: every item is grounded in code that exists today, so each one can be picked up, deferred, or replaced individually without breaking the rest.

## Decisions taken from cgp_1 … cgp_7

These are the choices the synthesis commits to; the alternatives each cgp note discussed but the synthesis rejects are listed beside them.

| Decision | Source | Rejected alternatives |
|---|---|---|
| Keep **FastAPI** as the server authority (Python + Pydantic + SQLAlchemy-light usage). | cgp_1 §"What is good"; cgp_2 §"Mostly good"; cgp_6 §"Backend stack"; cgp_7 §"Resolving the user tensions". | Full-JS Node backend (cgp_3, cgp_4, cgp_5). |
| Adopt **TanStack Router + TanStack Query** inside the existing Vite app — **not** a framework pivot. | cgp_1 §"Final recommendation"; cgp_2 §"My final take"; cgp_6 §"Frontend stack"; cgp_7 §"Resolving the user tensions" point 2. | React Router Framework Mode, TanStack Start, Next.js, Astro, Remix as runtimes (rejected in cgp_4/5/6/7). |
| Treat AppShell decomposition + heavy-viewer code-splitting as a **prerequisite** before claiming any latency win from the router. | cgp_1 §"What is bad or risky"; cgp_2 §"Does it reduce latency?". | "Add router and call it faster" (explicitly disclaimed by cgp_1 and cgp_2). |
| Keep `AIChatProvider` reducer/SSE pattern for AI streaming; do **not** push token streams into TanStack Query. | cgp_1 §"AI chat latency"; cgp_2 §"AI chat streaming"; cgp_6 §"Frontend stack" caveat; cgp_7 §F-23. | "Use Query for everything." |
| **Local-first** baseline preserved per `docs/1-product/prd.md`. Postgres + pgvector is an **optional mode behind a `[postgres]` extra**, not the default. | cgp_7 §"Resolving the user tensions" point 3; §"What this is *not*". | The full hosted stack from cgp_6 as the default. |
| Search store: durable on-disk **SQLite FTS5 `MATCH` + `bm25()`** path first, then optional `sqlite-vec`, then optional Postgres+pgvector mirror behind a `SearchBackend` protocol. | cgp_7 §B-7, §B-9, §"Current vs Proposed". | "Skip Search-4 and go straight to Postgres" (explicitly forbidden as a "rewrite hiding inside an abstraction"). |
| Worker model: **ProcessPoolExecutor** (or a worker subprocess) for the local default; Celery+Redis only when optional-Postgres mode is engaged. | cgp_7 §A-5 correction, §"Current vs Proposed". | `BackgroundTasks` for heavy Docling/OCR (rejected — shares the uvicorn event loop). |
| **Extraction lane** unlocks coverage: Docling, RapidOCR, MarkItDown each behind a `uv` extra; sidecar cache keyed by `(source_path, mtime, size, parser_name, parser_version)`. | cgp_6 §"RAG pipeline"; cgp_7 §A. | "All-in-one parser." |
| **Citation contract** is the API floor: every answer/Studio artifact returns `(path, heading, line_start, line_end, page, snippet, engine, confidence)`. | cgp_6 §"RAG pipeline" §"Tables"; cgp_7 §B-6, §A-2, §"Open Questions" 5. | "Citations are optional" (rejected — "or it becomes a hallucination machine"). |
| ORM choice in optional Postgres mode: **SQLAlchemy 2 + Alembic**, not Drizzle. | cgp_6 §"Backend stack". | Drizzle (cgp_4, cgp_5) — that path assumed full-JS, which is rejected. |
| **Document versioning** is the durable correctness gate. Annotations/bookmarks anchor to `document_version_id`. Optimistic UI is unsafe without it. | cgp_1 §"Optimistic UI correctness"; cgp_2 §"Main risks"; cgp_5 §"Mutation safety"; cgp_6 §"Tables I would create"; cgp_7 §A-4. | Optimistic marks without version guard. |
| Measurement gates **before** any latency claim: cold-load JS bytes, route chunk sizes, TTI, time-to-first-document-content, time-to-first-compare. | cgp_1 §"What I would change before approving it"; cgp_2 §"Does it reduce latency?". | "Trust me, it's faster." |

## How the three plans split

The three plans are siblings: each one is shippable on its own behind feature flags and `uv` extras, and each one has an internal phase ladder. Cross-plan dependencies are called out explicitly inside each file.

```text
upgrade-plan/
├── README.md           # this file
├── FE-PLAN.md          # Vite + React + TanStack Router/Query, AppShell split, viewer
│                       # lazy-loading, prefetch policy, AI streaming preserved, URL parity
├── BE-PLAN.md          # FastAPI feature pack: extraction lane, citation API, Studio
│                       # generators, file I/O, SSE envelope, observability, security,
│                       # ProcessPool worker, uv extras package
└── DB-PLAN.md          # SQLite FTS5 MATCH durable index, sqlite-vec lane, optional
                        # Postgres+pgvector mirror behind SearchBackend protocol, schema
                        # model, document versioning, job ledger
```

## Cross-plan ordering

1. **DB Phase 1** (durable SQLite FTS5 `MATCH` + bm25 ranking, `.airead/index/search.sqlite3`) is the precondition for the rest of BE Phase B (Retrieval) and for any FE prefetch claim about search latency. This corresponds to **Search-4** in `NOW.md`.
2. **BE Phase A** (extraction lane: Docling/RapidOCR/MarkItDown behind extras) is the precondition for BE Phase B-6 (citation-first retrieval), BE Phase C (Studio generators), and FE viewer/reader prefetch over view-only formats.
3. **FE Phase 1 + Phase 3** (heavy-viewer code-splitting + AppShell decomposition) are independent and can land in parallel with DB Phase 1 / BE Phase A. The bundle-audit step from FE Phase 0 should run before any router work begins.
4. **FE Phase 2 + Phase 4** land in order: TanStack Query first, then TanStack Router after the bundle audit, AppShell decomposition, and runtime gate.
5. **DB Phase 3** (optional Postgres + pgvector mirror) is only meaningful after DB Phase 1 ships and the SQLite path is demonstrably the bottleneck.
6. **BE Phase E/F/G/H** (file I/O, streaming, security, workbench-native) each land behind their own ADR or DECISIONS entry per `.agent/rules/overall-architecture/RULE.md` and the warning in cgp_7 §"Recommended next step".

## Open questions (carry over from cgp_7 §"Open Questions")

The plans below assume tentative answers; an ADR is required to freeze them.

1. Docling Python dep weight (~2 GB PyTorch transitive): acceptable as an optional extra, or run Docling Serve as a separate container even for the local default?
2. Extracted artifact location: `.airead/cache/` (per existing strategy) or new `.airead/extract/` namespace?
3. Should extracted Markdown be visible to the user as a reader toggle, or remain backend-only?
4. Studio generator model provider: local (Ollama, llama.cpp) vs the existing `ai_agents.py` CLI adapter?
5. Citation schema's stable field set across PDFs, OCR, and Markdown?
6. Cache-key tiebreaker for `mtime`-equal files (WSL2/SMB 1-second granularity, `git checkout` resets mtime): content hash vs accept the bug?
7. `pyproject.toml` location for API: new `apps/api/pyproject.toml` or extend root with `[project.optional-dependencies]`?

## Non-goals (carry over from cgp_7 §"What this is *not*")

- Not becoming Docusaurus or a static publisher.
- Not adopting the full hosted stack (Postgres+pgvector+Celery+Redis) as the default.
- Not turning the workbench into a generic chat app.
- Not enabling LLM-assisted OCR or image-captioning by default.
- Not adopting LightRAG / RAG-Anything as the baseline retrieval.

## Source files synthesized

- `ai_docs/discussions/UPGRADE/cgp_1.md` — TanStack Router/Query inside Vite + FastAPI; 8/10 arch fit, measurement gates required.
- `ai_docs/discussions/UPGRADE/cgp_2.md` — same direction, reorders to lazy-viewers first, then Query, then Router.
- `ai_docs/discussions/UPGRADE/cgp_3.md` — full-JS + Postgres pivot (React Router FW Mode or TanStack Start). Rejected by cgp_7 in favor of keeping FastAPI.
- `ai_docs/discussions/UPGRADE/cgp_4.md` — robust full-JS stack (RR FW Mode + Drizzle + pg-boss). Rejected, same reason.
- `ai_docs/discussions/UPGRADE/cgp_5.md` — "robust but not stupid" full-JS shape; the data-model and correctness rules carry forward even though the stack is dropped.
- `ai_docs/discussions/UPGRADE/cgp_6.md` — FastAPI + Docling + Postgres+pgvector + Celery. The full hosted stack; treated as the optional Postgres mode below.
- `ai_docs/discussions/UPGRADE/cgp_7.md` — the synthesis: hybrid local-first, FastAPI feature pack, ProcessPool worker, optional Postgres behind `SearchBackend`. Governs all three plans below.
- `ai_docs/discussions/UPGRADE/composing-astro-remix-into-tanstack.md` — original architecture note proposing TanStack Router/Query inside Vite; the FE plan inherits its route map and key-factory shape.
- `ai_docs/discussions/UPGRADE/react-framework-pivot-hydration-rendering.md` — earlier framework-pivot deferral; rationale carried forward.
