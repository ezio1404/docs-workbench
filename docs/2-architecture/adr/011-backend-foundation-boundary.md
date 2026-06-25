# ADR-011: Backend / DB Foundation Boundary

**Date:** 2026-06-19
**Status:** Accepted

---

## Context

The BE/DB upgrade work (`ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`)
is deliberately split into a **foundation track** and later **feature phases**.
P0.1 (API package manifest with optional-dependency extras) and P0.2 (durable
SQLite FTS5 Search-4 at `<vault>/.airead/index/search.sqlite3`, `MATCH` + `bm25()`,
incremental update) have shipped. DB Phase 2 added `version_token` to
read/annotation/bookmark responses with `409` on mismatch.

Before feature phases begin (extraction parsers, retrieval, Studio generators,
optional Postgres, worker tiers), the boundary between "always present" and
"optional, opt-in" needs to be written down once. Without it, each feature slice
is tempted to fold a server requirement (Postgres, Redis/Celery, a vector store)
into the default install, which breaks the local-first, single-user,
no-server-required invariant the product is built on.

ADR-004 already decided the **extraction-lane** specifics: parsers behind
`[docling]`/`[ocr]`/`[markitdown]` extras, process isolation via
`ProcessPoolExecutor`, and `engine`/`confidence` on citations. This ADR does not
restate those; it sets the **wider datastore-and-isolation boundary** that the
extraction lane is one instance of, and pins the two contracts (version token,
citation provenance) that must not be coupled to whether any parser is installed.

---

## Decision

The backend foundation has a fixed boundary between the default tier and
optional tiers:

1. **Local-first SQLite is the default and only required datastore.** The
   durable index lives at `<vault>/.airead/index/search.sqlite3`; all other
   durable state stays in `.airead/` sidecars. The app runs fully with nothing
   but the core install (FastAPI + uvicorn + pydantic + stdlib `sqlite3`). No
   database **server** is ever required to run Docs Workbench.

2. **Postgres + pgvector is an optional mirror, never a requirement.** It lives
   behind the `[postgres]` extra and is only considered after SQLite is
   demonstrably insufficient (DB Phase 3). When present it mirrors the SQLite
   read models; it does not become the source of truth and does not gate any
   default-tier behavior.

3. **Extraction parsers are optional extras** (per ADR-004). The default install
   stays small; a vault without the extras keeps working exactly as today with
   view-only formats excluded from search/extraction.

4. **Worker / process isolation is required before any heavy extraction runs.**
   Heavy, GIL-bound extraction never executes on the request path or in FastAPI
   `BackgroundTasks`/threads. The `ProcessPoolExecutor` tier (ADR-004) is the
   minimum isolation; a heavier worker tier (Celery/Redis, DB Phase 4) is itself
   an optional extra, not a default.

5. **The version-token and citation contracts are independent of parser
   rollout.** `version_token` (DB Phase 2) is derived from existing file
   metadata and ships on read/annotation/bookmark responses regardless of
   whether any extraction extra is installed. The citation `engine` /
   `confidence` shape (ADR-004) exists as a response contract even before
   parsers land — the markdown engine populates it today. Feature phases consume
   these contracts; they do not get to redefine them per parser.

---

## Reasons

- **Local-first is the product, not a deployment option.** Single local user, no
  cloud, no auth, no server — every layer above must preserve that. A mandatory
  Postgres/Redis would silently convert a desktop tool into an ops project.
- **The boundary has to exist before the features, or each feature erodes it.**
  Writing it down once gives every later phase a gate to check against instead of
  relitigating "can this be required?" per slice.
- **Contracts before implementations.** Pinning `version_token` and
  citation provenance as parser-independent contracts means FE Phase 7 and the
  retrieval lane can build against a stable shape while parsers are still
  deferred (they are, per ledger: "skip heavy deps").
- **Isolation is a correctness requirement, not a perf nicety.** GIL-bound work
  on the event loop stalls every concurrent request; making isolation a
  foundation rule prevents a later feature from "just calling Docling inline."

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Make Postgres the default datastore | Adds a mandatory server; breaks local-first single-user invariant; SQLite + FTS5 already covers the search workload |
| Mandatory Celery/Redis worker tier | Same — a broker server by default; `ProcessPoolExecutor` is sufficient isolation for the local single-user case |
| Default vector store for retrieval | Pulls heavy deps and/or a server into the default install before semantic retrieval is even a committed feature |
| Couple `version_token` / citation shape to each parser | Forces FE and retrieval to special-case per engine; blocks building those surfaces while parsers are deferred |
| Fold this boundary into ADR-004 | ADR-004 is scoped to the extraction lane; the datastore/isolation boundary is wider and outlives any single feature lane |
| No ADR, decide per slice | Each feature phase re-argues "can this be required?"; the local-first invariant erodes one convenient default at a time |

---

## Consequences

**Positive:**
- Every later feature phase (extraction, retrieval, Studio, Postgres mirror,
  worker tier) has a single boundary to check against; "is this allowed to be
  required?" has one written answer.
- FE Phase 7 and the retrieval lane can build against `version_token` and the
  citation contract while parsers stay deferred.
- The default install stays small and server-free; the local-first invariant is
  explicit rather than tribal knowledge.

**Negative / Trade-offs:**
- Optional tiers (Postgres mirror, worker tier) carry the cost of staying in sync
  with the SQLite source of truth rather than being the source of truth.
- Some features (large-corpus semantic retrieval) will hit SQLite limits and must
  justify crossing into the optional Postgres tier with evidence, not convenience.

**Risks:**
- Mirror drift: a future Postgres mirror that diverges from SQLite read models.
  Mitigated by keeping SQLite the source of truth and the mirror read-only.
- Boundary erosion under feature pressure: a slice wanting a "small" server
  dependency. Mitigated by this ADR being the explicit gate in each phase's
  acceptance.

---

## Related

- ADR-004 — Extraction Lane for View-Only Formats (parser extras, process
  isolation, citation `engine`/`confidence`). This ADR generalizes its boundary.
- `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md` — P0.3 is this ADR.
- `ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md`, `DB-PLAN.md` — broader roadmaps.
