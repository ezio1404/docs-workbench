# Validation Pass — 2026-05-17

Four cluster reports that fact-check the two rating/roadmap docs against the
actual repo state.

## What's being validated

These two source docs (kept in their original location, `ai_docs/`):

- [`../2026-05-17-project-rating-and-suggested-topics.md`](../discussions/2026-05-17-project-rating-and-suggested-topics.md)
  — scored the project across 10 dimensions.
- [`../2026-05-17-path-to-4-and-5-per-dimension.md`](../discussions/2026-05-17-path-to-4-and-5-per-dimension.md)
  — concrete deliverables per dimension to reach 4 and 5.

## Validation files (in this folder)

| File | Cluster | Dimensions covered |
|---|---|---|
| [`2026-05-17-validation-frontend-ux.md`](./2026-05-17-validation-frontend-ux.md) | Frontend / UX | UX, Reader, Compare, web-side Implementation |
| [`2026-05-17-validation-backend-search-files.md`](./2026-05-17-validation-backend-search-files.md) | Backend / Search / Files | Search, File-type support, API-side Implementation |
| [`2026-05-17-validation-ai-ask.md`](./2026-05-17-validation-ai-ask.md) | AI / Ask | Ask / AI integration (backend + frontend) |
| [`2026-05-17-validation-perf-tests-docs.md`](./2026-05-17-validation-perf-tests-docs.md) | Perf / Tests / Docs | Performance, Test coverage, Documentation & process |

## Score deltas after validation

| Dimension | Original | Validated | Reason |
|---|---:|---:|---|
| UX | 4 / 5 | 4 / 5 | Holds. |
| Reader | 4 / 5 | 4 / 5 | Holds. |
| Compare | 3 / 5 | 3 / 5 | Holds; `CompareWorkspace.tsx` (622 lines) should join the decomposition list. |
| Search | 2.5 / 5 | **2 / 5** | Snippets/highlights already ship; actual gaps (no pagination, multi-token, phrase) larger than original doc. |
| Ask / AI | 3.5 / 5 | **3.3 / 5** | Sessions are JSON not Markdown; agents are subprocess-CLI not SDK-shaped; no cancel/retry; no token meter. |
| Performance | 4 / 5 | 4 / 5 | Holds; phase 1–9 numbers confirmed. |
| Implementation (web) | 3.5 / 5 | **3 / 5** | `AppShell.tsx` is 2,484 lines — missed by both source docs. |
| Implementation (API) | 3.5 / 5 | **3 / 5** | Concurrency, encoding, error-model gaps. |
| Docs & process | 4.5 / 5 | 4.5 / 5 | Holds; content gaps (LICENSE "TBD", manifests at 0.0.0) wider than admitted. |
| File-type support | 3 / 5 | 3 / 5 | Holds. |
| Tests | 2.5 / 5 | **2 / 5** | `tests/e2e/` and `.github/workflows/` **do not exist**; root tests are template stubs. |

**Overall: 3.7 / 5 → 3.4 / 5** after validation.

## Highest-impact corrections to the roadmap

1. **Add `AppShell.tsx` (2,484 lines) to §7 decomposition** — it is larger
   than every component the source doc named.
2. **Bootstrap `.github/workflows/` and `tests/e2e/`** — the path-to-4
   doc treats them as present. They are not.
3. **Reclassify "context-pack preview" and "search snippet highlights"**
   from Reach-4 to "already shipped." Replace with the real next steps
   (per-chip toggles + token meter for Ask; pagination + multi-token for
   Search).
4. **Sessions are JSON, not Markdown.** Update any doc that conflates
   sessions with the Markdown memory sidecar.
5. **Agent interface is subprocess-CLI based.** "Local-first Ollama" is
   straightforward via a new CLI shim; an "SDK-based two-pass ask" is a
   redesign, not a wire-up.

## Follow-up topics

The four cluster files together propose **45 concrete follow-up topic file
names** (4–15 per cluster), each grounded in a specific file / line
observation. Pull them out per-cluster as work begins.

## How to read this pack

- For a fast read: this README + the score-delta table is enough.
- To plan work in one dimension: open the cluster file that covers it
  and jump to the "Pressure-test of Reach 4 / Reach 5" + "Suggested
  follow-up topics" sections.
- To resolve a contradiction between a source doc and a validation:
  trust the validation — it cites specific file paths and line numbers.

## Provenance

- Generated 2026-05-17 (Asia/Manila).
- Method: four parallel general-purpose subagents, one per cluster,
  each reading the two source docs and the relevant repo evidence.
- Each cluster file ends with a "Net verdict on cluster scores"
  section that is the source of the score-delta table above.
