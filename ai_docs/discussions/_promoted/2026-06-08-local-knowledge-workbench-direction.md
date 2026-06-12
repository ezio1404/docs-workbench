# Local Knowledge Workbench Direction Discussion

Date: 2026-06-08 (Asia/Manila)
Status: Promoted
Promoted target: `ai_docs/_ONGOING/local-knowledge-workbench-roadmap.md`

## Discussion Summary

The next phases are related to a new product direction, but they are not a
total pivot. The existing product remains a fast local docs reader. The promoted
direction is to grow it into a local-first knowledge workbench for project docs:

- read local docs,
- search across them,
- compare versions,
- extract text from view-only formats,
- cite source material cleanly,
- use Ask / AI against grounded local context,
- preserve annotations, memory, bundles, history, and sidecars.

The working description is:

> Local-first NotebookLM-style workbench for project docs, with stronger source
> control, sidecars, citations, and developer workflow integration.

## Why This Was Promoted

The direction connects several already-accepted or in-flight tracks:

- FE upgrade work has already created the route, Query, cache, and preload
  foundation.
- DB Search-4 and document versioning are already complete in the upgrade
  ledger.
- ADR-004 accepts the extraction lane for view-only formats behind optional
  extras.
- The BE handoff identifies version-aware Compare, extraction, and citation
  retrieval as the meaningful blockers before FE operational routes.

This is durable enough to promote from discussion into a roadmap artifact.

## Boundaries

- This is not a cloud or hosted-product pivot.
- This does not make Postgres, pgvector, Celery, Redis, Docling, OCR, or
  MarkItDown mandatory by default.
- This is roadmap guidance, not a code-start signal.
- Delivery work begins only when a specific roadmap phase is selected.
