---
doc: local-rag-docling-rapidocr-strategy.md
doc_sha: "e56f290617a4c5d462ecde2920a452b4c89a6c8cf5c45c3289ea73c49c9275dd"
created: 2026-05-13T17:50:04Z
memory_schema: airead.v1
---

## 2026-05-13 17:50 - cc - current-section: Local RAG, Docling, RapidOCR, LightRAG, And RAG-Anything Strategy

**User:** What can you say this document?

**Claude Code:** # Document Overview

This is a **strategy/decision document** for `docs-workbench` (a local documentation reader app) covering how to add NotebookLM-style RAG capabilities. It captures a CPO→CTO decision following the repo's `cpo-cto` rule pattern.

## Core Decision

Build a **small custom local RAG layer first**, then treat LightRAG, RAG-Anything, Docling, and RapidOCR as **optional adapters** layered on top — not as the baseline.

## Structure

The doc is organized in two halves:

- **CPO view** — user, problem, value, success criteria, non-goals. Anchors the work to local-first control, transparent citations, and the existing Reader/Compare workflows.
- **CTO view** — a layered architecture (parser/OCR → sidecar artifacts → retrieval → answer), an options table comparing the five candidate technologies, and a **6-phase rollout**.

## The Phased Plan

1. **Custom local RAG foundation** — SQLite FTS, source-set selection, citation objects, `.airead/cache/` sidecars.
2. **Docling** — structured PDF/DOCX/table extraction.
3. **RapidOCR** — fallback for images, screenshots, scanned PDFs (labeled as OCR-derived).
4. **Embeddings** — only if FTS proves insufficient.
5. **LightRAG** — optional, for graph/entity retrieval.
6. **RAG-Anything** — optional lab/experiment mode for multimodal.

## Key Contracts Defined

- **Citation object schema** (path, renderer, heading, line range, page, snippet) — every answer must point back to local evidence.
- **Sidecar storage layout** under `.airead/` with `memory/`, `cache/`, and `index/` subtrees. Original files remain the durable source; cache is derived.
- **Product shape**: `Sources | Reader | Compare | Chat | Studio | Notes` — explicitly NotebookLM-inspired.

## What's Notable

- **Strong "why not" sections** for LightRAG and RAG-Anything. The argument is consistent: those frameworks bring indexing/LLM/embedding/storage decisions *before* the app has a stable source-set and citation contract, which would obscure the product's most important behavior — showing exactly what was retrieved and why.
- **Filesystem-as-source-of-truth** is treated as non-negotiable; the doc explicitly rejects making a hidden vector DB the canonical store.
- **Repo evidence section** grounds the strategy in current files (`system-design.md`, `headless-ai-cli-memory-plan.md`, `ai_context.py`, `pyproject.toml`) — consistent with the project's `docs-grounded-markdown` discipline.

## Assessment

The doc is internally coherent and matches the repo's CPO-first, stack-neutral, evidence-grounded conventions. The sequencing is conservative in a defensible way: own the citation contract before adopting frameworks that would hide it. The main thing it does *not* specify is concrete acceptance criteria or sizing for Phase 1 (what counts as "FTS quality is not enough" to trigger Phase 4, for example) — that gap would normally live in `docs/1-product/acceptance-criteria.md`.

## 2026-05-13 17:52 - gemini - current-section: Local RAG, Docling, RapidOCR, LightRAG, And RAG-Anything Strategy

**User:** What are we talking earlier?

**Gemini:** Earlier, we were discussing the **Local RAG, Docling, RapidOCR, LightRAG, and RAG-Anything Strategy** document for the `docs-workbench` project.

The conversation focused on the **CPO→CTO decision** to build a custom local RAG foundation first, rather than immediately adopting heavy external frameworks. Key points from that discussion included:

*   **The Core Strategy:** Prioritizing a small, custom local retrieval layer (using SQLite FTS) to maintain local control and ensure transparent citations before layering on optional adapters like Docling or LightRAG.
*   **A 6-Phase Rollout:** Starting with the RAG foundation, followed by structured extraction (Docling), OCR fallback (RapidOCR), embeddings (if needed), and eventually exploring Graph RAG or multimodal experiments.
*   **Key Contracts:** Defining the schema for **citation objects** (ensuring every AI answer points back to specific local files/lines) and the **sidecar storage layout** within the `.airead/` directory.
*   **Product Evolution:** Moving toward a NotebookLM-inspired interface featuring Sources, Reader, Compare, Chat, Studio, and Notes.

We also touched on the "Why Not" logic for LightRAG and RAG-Anything, noting that those frameworks might obscure the app's primary value: showing exactly what source was used and why an answer is grounded in your local files.
