---
doc: UPGRADE/cgp_7.md
doc_sha: "c790f495c5a4303868b2893483209556817d65b4f7e509305d3a53f8bd207612"
created: 2026-05-18T15:36:09Z
memory_schema: airead.v1
---

## 2026-05-18 15:36 - cc - current-section: Whole file

**User:** What can you say on this plan?

**Claude Code:** # Reading of `cgp_7.md`

This is a strong discussion note — better than most "feature menu" docs because it refuses to pretend it's a roadmap. Below is what I think is working, what's brittle, and where I'd push back before it becomes ADR fodder.

## What's working

- **It synthesizes instead of re-deriving.** The "What Is Already Decided" table is the right move when five companion files already exist. It prevents the note from accidentally reopening settled debates.
- **Tension resolution up front.** The three reinterpretations of your prompt ("full JS/TS" → TS frontend + Python backend, etc.) are how you keep a wide-scope discussion from sliding into contradiction. Worth copying as a pattern for future synthesis notes.
- **Value / seam / risk per feature.** This is a quietly excellent format. Each line forces the author to name *where in the existing code* the feature attaches — which is what stops a menu from becoming a greenfield wish list.
- **Local-first invariant is preserved as a hard line.** Postgres, embeddings, OCR all sit behind `uv` extras. The default install stays small. That's the right shape for the PRD you've already committed to.
- **Honest "What This Costs You" section.** Optional dependencies *are still tested code* — most plan docs skip that. Cache invalidation gets named explicitly with the fix (parser version in the key), which is rarer than it should be.
- **The "Not" section is doing real work.** "Not becoming Docusaurus" and "Not the hosted stack from cgp_6" tell the reader exactly which adjacent attractors the author considered and rejected.

## Where it's brittle

1. **28 features framed as "a menu" is still 28 features.** The note disclaims this, but a future reader will skim and treat it as a backlog. Section A (extraction) genuinely compounds — every other section depends on it. Sections C and E are independently useful but don't compound with each other. I'd consider an explicit "compounding vs additive" tag per feature so the menu can't be misread as ranked priority.

2. **Open Question #5 is a blocker, not an open question.** "What is the citation schema's stable field set?" gates Section B, all of Section C, and arguably the Docling parser output too. If the schema isn't frozen, Studio briefings cite one shape and Compare-narrative cites another and the frontend can't render either uniformly. I'd promote that bullet to a prerequisite for the Section A ADR, not a parallel question.

3. **The `SearchBackend` protocol seam (B-9) has a real cost the note understates.** The note says "treat Postgres as untested until CI exists" — fair — but an abstraction with one production implementation is a leaky abstraction by default. The protocol will be shaped by SQLite's quirks and will need rework when Postgres lands. I'd defer even *defining* the protocol until you have a concrete second backend to design against. The pattern here is: *don't extract an interface from a single implementation.*

4. **"Search-4 at least planned" is too soft.** Section A produces sidecar text that lands in FTS5; Search-4 changes how sidecar coverage works. If those two land out of order you get either an unused extraction lane or a coverage gate without text to gate. I'd state the ordering as a hard constraint.

5. **Studio (Section C) lists six generators.** Each is "cheap to add" individually but each adds UI surface, export paths, and citation-rendering edge cases. The note's own advice — "don't bundle these into one mega-PR" — applies to scoping too. I'd recommend one (Briefing) as the reference shape, then decide the others *after* the citation schema and the briefing UX land.

## The pattern worth taking away

The note is doing something specific that's worth naming: **it grounds every proposed feature against a file that already exists in the repo.** Every seam line points at a real module. That's why the "additive, not greenfield" claim is credible — it's verifiable. Future feature-menu notes in `ai_docs/UPGRADE/` should keep that constraint.

## One concrete next step I'd suggest

Before the ADR in "Recommended Next Step #1", do the citation-schema freeze as a 1–2 page sub-note. It's the smallest artifact that unblocks the most downstream features, and it forces Docling + RapidOCR + Markdown + (eventual) MarkItDown to agree on `(path, heading, line_start, line_end, page, snippet, engine, confidence)` *before* anyone writes a parser. The current ordering (ADR first, schema unresolved) risks ratifying a parser direction whose output shape isn't decided yet.

## 2026-05-18 15:57 - codex - current-section: Whole file

**User:** quick summary of this file

**Codex:** ## Quick Summary

`UPGRADE/cgp_7.md` is a discussion note for expanding Docs Workbench into a more capable local-first docs application without changing its core identity.

The central idea: keep the app as a local filesystem workbench, but add optional backend capabilities through FastAPI, especially for extraction, search, citations, and Studio-style generated artifacts.

## Main Proposal

The file proposes a feature pack built around these tracks:

- **Extraction lane:** add Docling, RapidOCR, and optionally MarkItDown so PDFs, Office files, images, and scanned docs become searchable and usable in Ask/Compare.
- **Retrieval lane:** upgrade search from in-memory `LIKE` queries to durable FTS5 `MATCH`, then later support embeddings or optional Postgres/pgvector.
- **Studio lane:** add NotebookLM-style outputs like briefings, FAQs, timelines, glossaries, study guides, and compare narratives.
- **Memory and annotations:** promote useful Ask answers into durable `.airead` memory and improve cross-document annotation views.
- **File/workbench features:** version-aware compare, backlinks, git history, tags/frontmatter indexing, share bundles, recents, and pins.
- **Safety and operations:** better SSE consistency, logs, health endpoints, vault tokens, sanitization, and path traversal tests.

## Important Constraints

The note is careful about what must not change:

- No hosted/cloud-first pivot.
- No auth system by default.
- No Docusaurus/static-publisher rewrite.
- No full Postgres/Celery/Redis stack as the baseline.
- No heavy dependencies in the default install.

The pattern is: **optional power features behind extras, local-first default stays small.**

## Biggest Dependencies

The file says several things must happen before the bigger plan can start:

1. Add an API-level `pyproject.toml` so optional extras like `[docling]`, `[ocr]`, `[embeddings]`, and `[postgres]` are real.
2. Ship **Search-4**: durable FTS5 index, real `MATCH`, `bm25()`, and sidecar-aware coverage.
3. Write an ADR for the extraction lane before adding Docling/RapidOCR.
4. Freeze the citation schema before Studio or retrieval features depend on it.
5. Spike Docling on real local files before committing to it.

## Main Risk

The biggest risk is scope creep. The file lists 34 features, but its own guidance says this must be treated as a **menu**, not a roadmap. The practical path is to land the foundations first: packaging, Search-4, citation schema, extraction ADR, then one parser lane.

## Pattern To Learn

This is a good architecture-planning note because each feature is tied back to an existing backend module or product constraint. That keeps it from becoming a wishlist. The useful pattern is:

> define the value, name the existing code seam, then state the risk before deciding to build.

## 2026-05-18 16:00 - gemini - current-section: cgp_7 — FastAPI Feature Pack, Docling/RapidOCR Lane, And Hybrid Local-First Path

**User:** quick summary of this

**Gemini:** This file, `UPGRADE/cgp_7.md`, is a strategic "feature menu" for evolving the **Docs Workbench** from a markdown reader into a powerful, AI-augmented documentation laboratory—all while staying strictly local-first.

### The Big Idea: The "Hybrid" Path
The core philosophy is to keep the application lightweight by default but allow "power features" (like PDF extraction or vector search) to be plugged in as optional extras. This prevents "dependency bloat" for users who just want a fast markdown viewer.

### Key Pillars of the Plan
The proposal organizes 34 features into logical "lanes":

*   **Extraction Lane (The Unlock):** Using tools like **Docling** and **RapidOCR** to turn PDFs, Word docs, and images into markdown. This is the biggest "unlock" because it makes non-text files searchable and "askable" by the AI.
*   **Retrieval Lane (The Brain):** Moving from simple text matching to professional-grade search (SQLite FTS5 `MATCH`) and optional semantic search (embeddings).
*   **Studio Lane (The Workbench):** Adding "NotebookLM-style" features. Instead of just chatting with a doc, the AI helps you build briefings, FAQs, timelines, and glossaries.
*   **File/Workbench QoL:** Adding "pro" features like backlink graphs, git history integration, and document version comparison.

### Critical Constraints
The plan refuses to compromise on three things:
1.  **Local-First:** No mandatory cloud, no mandatory Postgres, no mandatory account.
2.  **Seams over Greenfield:** Every new feature is mapped to a specific, existing module in the Python backend.
3.  **Search-4 First:** It identifies that the search infrastructure (Search-4) must be upgraded *before* the rest of the plan can work.

### Learning the Pattern: The "Feature Menu"
One of the most valuable things to learn from this file is the **Value/Seam/Risk** pattern used to describe features. 

Instead of just saying "we should add OCR," the author defines:
*   **Value:** What does the user actually get?
*   **Seam:** Where exactly in the *existing* code does this hook in?
*   **Risk:** What could break (e.g., "Docling is a 2GB dependency")?

Grounding your plans in the **current state of the code** (the "seams") prevents a roadmap from becoming a "wishlist" that is impossible to build.

### Suggested Next Step
If you are following this roadmap, the most logical next move is to **freeze the citation schema**. Before the AI starts "extracting" text from PDFs, you need a rock-solid definition of what a "citation" looks like (page number, line number, confidence score) so the frontend knows how to render it consistently across all file types.
