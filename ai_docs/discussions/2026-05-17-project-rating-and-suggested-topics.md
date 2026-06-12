# docs-workbench — Project Rating, Strengths, Gaps, and Suggested Topics

Date: 2026-05-17 (Asia/Manila)
Author: Rating pass (Claude)
Status: Snapshot review — opinionated, repo-grounded

This file rates the project across UX, features, nice-to-haves, implementation,
and support, names what the product is *best for* today, then lists suggested
follow-up topics worth filing under `ai_docs/`.

Scores use a simple 1–5 scale:

- 1 = missing or broken
- 2 = thin, usable for the author only
- 3 = solid baseline, ships
- 4 = strong, differentiated
- 5 = best-in-class for the chosen scope

---

## TL;DR

docs-workbench is a **local-first, source-grounded reader** for project
folders that already contain Markdown, text, and common office exports. It is
NotebookLM-inspired, not a NotebookLM clone — its real edge is *reading your
own files where they live*, with bookmarks, annotations, compare, search,
ask, and AI memory all written back as sidecar Markdown under `.airead/`.

| Dimension | Score | One-line read |
|---|---:|---|
| UX (flow + chrome) | 4 / 5 | Tab model with shared subject + lineage breadcrumbs is the right shape |
| Reader feature depth | 4 / 5 | Strong for `.md` / `.txt`; view-only for office; image lightbox |
| Compare | 3 / 5 | Works (`/api/compare`, sibling + same-name); v2 pairing deferred |
| Search | 2.5 / 5 | Naive grep-style; FTS5 / hybrid semantic explicitly deferred |
| Ask / AI integration | 3.5 / 5 | Session + memory sidecars done; agents pluggable; UX still maturing |
| Performance (reader) | 4 / 5 | Phase 1–9 measurement-driven; cold p95 < 250 ms gate held |
| Implementation quality | 3.5 / 5 | Clean FastAPI; React side has a few oversized components |
| Documentation & guidance | 4.5 / 5 | `.agent/`, `ai_docs/`, ADR-style decisions, handoffs are exemplary |
| Support / supported types | 3 / 5 | Tier 1 (md/txt) excellent; Tier 2 (pdf/docx/xlsx/csv/html) view-only |
| Test coverage | 2.5 / 5 | API tests exist; e2e and security stubs only |

**Overall: 3.7 / 5.** A polished local reader with thoughtful flow design and
exceptional process docs, held back by deferred search/compare depth and a
few oversized React components.

---

## What this app *is best for*

Use it when:

1. You have a **local folder of Markdown and notes** (e.g. an `ai_docs/`
   directory, an Obsidian vault, a docs site source tree) and want a fast,
   keyboard-friendly reader for it.
2. You want **annotations + bookmarks + AI chat memory** stored as
   human-readable Markdown sidecars (`.airead/`) you can grep, diff, and
   commit alongside the source.
3. You want to **compare two related docs** (sibling, same name) without
   leaving the reader.
4. You want a **local AI assistant** that can ground answers in the files
   you actually have, with the prompt-pack visible and editable.
5. You want a **single tab strip** for Reader / Compare / Search / Ask with
   shared "current subject" — not a forest of editor tabs.

Do *not* reach for it when you need:

- Web-based collaboration, sharing, or multi-user editing.
- Heavy office-file *editing* (it is view-only for PDF/DOCX/XLSX).
- Source-code reading as the primary mode (code-view is deferred).
- Server-side semantic / vector search across very large vaults.
- Audio / video transcription, OCR, or PDF text-layer extraction (deferred).

---

## Rating — UX

**Score: 4 / 5**

What works:

- **Three-pane reader** (tree · doc · outline) matches user mental model.
- **Tab model retained** (Reader / Compare / Search / Ask) — explicit
  decision in `ai_docs/discussions/2026-05-16-ux-redesign-flow-and-tabs.md`, with flow
  added *on top* via a shared subject and lineage breadcrumb.
- **Selection actions**: `Search this`, `Ask about this`, `Compare ▾`,
  `Reveal` — handoffs preserve the subject across tabs.
- **First-run state** and **command palette** lower the cold-start cost.
- **Image lightbox** for screenshots and diagrams.
- **Performance-tuned reader**: phase 8/9 cut prefetch waste from 5–6× per
  opened doc to 0 on sequential reads, 1.24× on shuffled reads, keeping
  cold p95 under the 250 ms gate.

Gaps:

- No dedicated **Settings tab / gear icon** yet (proposed, not built).
- No **Workspace tab** for cross-document synthesis (proposed, not built).
- Compare counterpart modes (5 modes, N-way, saved sets) are still in the
  proposal stage.
- Lineage breadcrumb covers Reader→Compare/Search/Ask, but not yet the full
  cross-tab graph.

---

## Rating — Features

**Score: 4 / 5**

Built:

- `POST /api/scan` + `GET /api/tree` — folder ingest with `ai_docs`
  preference and vault fingerprinting.
- `GET /api/read` — Markdown + Obsidian-style parsing, headings,
  frontmatter, plus a `text` parser.
- `GET /api/assets`, `GET /api/files`, `POST /api/files/open` — asset
  serving and OS-level open.
- `POST /api/folders/pick`, `POST /api/folders/open` — system folder
  picker integration.
- **Annotations** (`/api/annotations` CRUD) and **bookmarks**
  (`/api/bookmarks` CRUD) persisted as sidecars.
- **Compare** (`GET /api/compare`) with sibling / same-name heuristics.
- **Search** (`GET /api/search`) — text match across the vault.
- **AI subsystem**: agents (`GET /api/ai/agents`), prompt pack
  (`POST /api/ai/pack`), sessions (`/api/ai/sessions` CRUD), memory
  (`/api/ai/memory` GET/POST), run + streaming
  (`POST /api/ai/run`, `POST /api/ai/run/stream`).
- **View-only readers** for `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`,
  `.htm` (sandboxed, browser-side preview).
- **URL state sync** so reader / compare / search / ask can be deep-linked.
- **Vault tokenization** via `vault_tokens.py` to keep API paths opaque.

Notable absences:

- `/api/read-bundle` — deliberately *not* shipped (phase 8/9 showed it
  was not the bottleneck).
- FTS5 / sqlite-vec semantic search.
- Compare v2 (5 counterpart modes, N-way).
- `.mdx`, code-view mode, OCR / Docling extraction.

---

## Rating — Nice-to-haves already in the repo

**Score: 4 / 5**

- **Sidecar memory under `.airead/`** (`DECISIONS.md` 2026-05-13) keeps the
  reader tree clean and the AI memory human-readable.
- **Path registry** (`path_registry.py`) — recent vaults persist across
  sessions.
- **Vault fingerprint** so the frontend can re-validate scans cheaply.
- **Selection-driven AI context tray** with removable file chips,
  current section, memory state, session selector.
- **Reader resource cache provider** with measured hit / waste counters
  and prefetch-reason attribution (phase 9 work).
- **Multi-agent guidance**: `.agent/` shared, with `.claude/`,
  `.codex/`, `.cursor/`, `.gemini/` linked views.
- **Justfile** with `setup / lint / unit / integration / e2e / security /
  smoke` targets and graceful degradation when a stack is missing.
- **CHANGELOG / DECISIONS / BACKLOG / NOW / TODO** convention — living
  state is split into the right buckets.

---

## Rating — Implementation

**Score: 3.5 / 5**

Strengths:

- **FastAPI app is clean and small**: `main.py` is ~700 lines but mostly
  thin route handlers delegating to focused modules
  (`vault.py`, `annotations.py`, `bookmarks.py`, `ai_*.py`,
  `file_parsers/*.py`).
- **Pydantic models centralized** in `models.py` (~400 lines).
- **Parser registry** under `file_parsers/` separates text-capable
  formats from view-only formats — clear extension point for `.mdx`,
  OCR'd PDFs, etc.
- **Provider stack on the web side** is well ordered:
  `Theme → CommandPalette → Vault → Workspace → Reader → Compare →
  Search → ReaderResourceCache → Marks → AppShell` (App.tsx:18-41).
- **URL state** factored into `lib/urlState.ts` and `features/url-state/`.

Weaknesses:

- **Component bloat**: `ReaderWorkspace.tsx` is **1,766 lines**,
  `ViewOnlyReaders.tsx` is **855 lines**, `ReaderResourceCacheProvider.tsx`
  is **901 lines**, `AIChatProvider.tsx` is **773 lines**. These violate
  the project's own rule (`RULES.md`: "Limit page lines for readability",
  "Create components, practice higher order components"). `TODO.md` lists
  this as the active FE task.
- **`useEffect` reliance** is called out in `TODO.md` as needing refactor
  to providers / state management.
- **Search is naive**: `/api/search` is a substring match, not indexed.
  Vaults beyond a few hundred files will degrade.
- **No request-level rate limiting / backpressure** on the AI stream
  endpoint (acceptable for local-only).
- **Vault path traversal**: guarded by `vault.py` (771 lines — the
  largest API module), but a focused security-test pass would be cheap
  insurance.

---

## Rating — Support (file types, platforms, agents)

**Score: 3 / 5**

File-type support, per `ai_docs/discussions/supported-file-types-strategy.md`:

| Tier | Formats | Status |
|---|---|---|
| 1: First-class | `.md`, Obsidian `.md`, `.txt` | Shipped |
| 2: View-only | `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm` | Shipped (metadata + sandboxed preview) |
| 3: Assets | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`, `.css` | Shipped |
| Deferred | `.mdx`, `.doc`, `.xls`, `.ppt`/`.pptx`, source code, audio/video | Not shipped |

Platform support:

- **Linux / WSL**: primary target, confirmed (`README.md`, dev environment).
- **Windows**: path normalization mentioned in `README.md` (`C:/...` and
  `file:///C:/...` forms accepted).
- **macOS**: not explicitly tested — folder-picker and OS-open are the
  likely friction points (`folder_picker.py`, `folder_opener.py`).

Agent support:

- `.agent/` shared with `.claude/`, `.codex/`, `.cursor/`, `.gemini/`
  linked. AGENTS.md, CLAUDE.md, CODEX.md, GEMINI.md all point back to
  `.agent/`. Strong.

Test support:

- `tests/unit`, `tests/integration`, `tests/e2e`, `tests/security`
  directories exist; coverage is light. `TODO.md` does not call this
  out yet, but it should.

---

## Rating — Documentation & process

**Score: 4.5 / 5**

This is the project's standout dimension.

- `ai_docs/` is treated as a real artifact: case studies, refactors,
  handoffs, performance phases (1 through 9 + closeout), strategies for
  RAG, supported file types, workspace tabs, NotebookLM positioning.
- `.agent/rules/{overall-architecture,cpo-cto,repo-hygiene}/RULE.md`
  encode the CPO-first / CTO-second discipline directly.
- Living state split across `NOW.md`, `BACKLOG.md`, `TODO.md`,
  `DECISIONS.md`, `docs/context/current.md` — each file knows its job.
- `CHANGELOG.md` follows Keep-a-Changelog; ADR folder reserved for
  long-lived decisions.
- Performance work is *measurement-driven*: phase 7 numbers triggered
  phase 8/9 cuts, with the bundle endpoint explicitly *not built*
  because the data did not support it. That is rare discipline.

Minor gaps:

- `CHANGELOG.md` "Unreleased" section is empty despite phases 1–9
  shipping — worth backfilling.
- `NOW.md` still reads like the template ("Fill in `prd.md`") even
  though the product has clearly progressed past that.

---

## Suggested follow-up topics for `ai_docs/`

Listed in the order I would write them. Each is sized to a single
session and grounded in something already in the repo.

### Near-term (this sprint)

1. **`2026-05-17-component-decomposition-plan-reader-workspace.md`** —
   Break `ReaderWorkspace.tsx` (1,766 lines) into reader chrome, document
   surface, outline, and selection-action subcomponents. Same for
   `ViewOnlyReaders.tsx` (855), `ReaderResourceCacheProvider.tsx` (901),
   and `AIChatProvider.tsx` (773). Closes the open FE bullet in `TODO.md`.
2. **`2026-05-17-now-md-reset-post-phase-9.md`** — Replace template
   placeholders in `NOW.md` with the real current focus (reader perf
   closeout done; component split next).
3. **`2026-05-17-changelog-backfill-phases-1-9.md`** — Backfill
   `CHANGELOG.md` "Unreleased" with the prefetch tuning, lineage
   notices, context bar, ask context tray, and view-only readers.
4. **`2026-05-17-useeffect-audit-and-provider-migration.md`** — Inventory
   every `useEffect` in `apps/web/src/components/`, classify by
   (event → state) vs (state → event) vs (sync), and propose provider
   patterns. Same bullet in `TODO.md`.

### Mid-term (next 2–3 sessions)

5. **`2026-05-XX-search-fts5-design.md`** — Concrete schema, indexing
   trigger, fingerprint invalidation, and migration path from the
   current grep-style `/api/search`. Builds on
   `local-rag-docling-rapidocr-strategy.md`.
6. **`2026-05-XX-compare-v2-counterpart-modes.md`** — Specify the 5
   counterpart modes named in the UX redesign (sibling, same-name,
   versioned, cross-folder, manual pin), plus N-way and saved sets.
7. **`2026-05-XX-workspace-tab-mvp.md`** — Turn
   `workspace-tabs-strategy.md` into an implementation plan grounded in
   `features/workspace/WorkspaceProvider.tsx`.
8. **`2026-05-XX-settings-tab-gear-icon.md`** — Pull scattered settings
   from the top bar into a Settings tab; specify which settings move and
   which stay near the subject.

### Later

9. **`2026-05-XX-mdx-safe-rendering-design.md`** — Render `.mdx` as
   Markdown-like without executing JSX. Builds on the parser registry.
10. **`2026-05-XX-pdf-docx-text-extraction-sidecar.md`** — Sidecar
    extraction (`.airead/cache/.../*.extracted.md`) for view-only files,
    so search and ask can index PDF/DOCX content without changing the
    view-only behavior.
11. **`2026-05-XX-vault-security-test-pass.md`** — Targeted tests
    against `vault.py` path-traversal guards, symlink handling, vault
    fingerprint integrity, and `vault_tokens.py` opacity.
12. **`2026-05-XX-macos-support-handoff.md`** — Verify
    `folder_picker.py` / `folder_opener.py` on macOS; document any
    diff from the Linux/WSL path.
13. **`2026-05-XX-test-coverage-baseline.md`** — Inventory current
    `tests/{unit,integration,e2e,security}` coverage, set a baseline
    target per module, wire `just test` into CI.
14. **`2026-05-XX-observability-local-metrics.md`** — Take the perf
    counters already in `readerPerfCollector.ts` and surface them in a
    developer panel (or `.airead/metrics/`).
15. **`2026-05-XX-code-view-mode-design.md`** — Behind-a-toggle code
    reading without polluting the docs tree. Deferred in
    `supported-file-types-strategy.md`.

---

## What I would *not* prioritize

- A second AI provider abstraction layer — `ai_agents.py` is already
  pluggable; do not over-design until a second concrete agent forces it.
- `/api/read-bundle` — phase 8/9 already proved it is not the
  bottleneck. Honor that decision.
- Audio / video / OCR — out of scope per the supported-types strategy
  and the user's primary workflow.
- Multi-user / sharing features — explicit non-goal of a local-first
  reader.

---

## Sources

- `README.md`, `AGENTS.md`, `RULES.md`, `NOW.md`, `BACKLOG.md`,
  `TODO.md`, `DECISIONS.md`, `CHANGELOG.md`, `justfile`.
- `.agent/rules/{overall-architecture,cpo-cto,repo-hygiene}/RULE.md`.
- `apps/api/docs_workbench_api/main.py` (route inventory).
- `apps/api/docs_workbench_api/{vault,annotations,bookmarks,
  ai_context,ai_memory,ai_sessions,ai_agents,path_registry,
  folder_picker,folder_opener,file_opener,vault_tokens,models}.py`.
- `apps/api/docs_workbench_api/file_parsers/{markdown,text,view_only,base}.py`.
- `apps/web/src/App.tsx`, `apps/web/src/app/AppShell.tsx`,
  `apps/web/src/components/*.tsx`, `apps/web/src/features/**`.
- `ai_docs/discussions/2026-05-16-ux-redesign-flow-and-tabs.md`,
  `ai_docs/discussions/supported-file-types-strategy.md`,
  `ai_docs/discussions/workspace-tabs-strategy.md`,
  `ai_docs/discussions/notebooklm-inspired-product-path.md`,
  `ai_docs/discussions/local-rag-docling-rapidocr-strategy.md`,
  `ai_docs/discussions/session-summary-recall-retrieval-strategy.md`.
- `ai_docs/performance/2026-05-17-reader-performance-phase-8-prefetch-tuning.md`,
  `ai_docs/performance/2026-05-17-reader-performance-track-closeout.md`.
