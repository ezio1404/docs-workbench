# AI Docs Implementation Ledger

Last updated: 2026-05-17

This ledger tracks what happened to plans and change notes in `ai_docs/`.
Historical documents stay intact. This file is the status layer that answers:
"was this applied, still pending, parked, or replaced?"

## Status Vocabulary

| Status | Meaning |
|---|---|
| Proposed | A document exists, but the direction is still discussion. |
| Accepted | Direction is useful and actionable, but implementation has not started as a tracked workstream. |
| In Progress | Implementation has started and should be updated after each material step. |
| Applied | Implemented and has repo evidence or documented verification. |
| Partial | Some parts were applied; remaining scope is listed in the row. |
| Parked | Valid idea, intentionally paused until a stronger trigger exists. |
| Rejected | Decided not to do. Keep the reason visible. |
| Superseded | Replaced by a newer plan or source of truth. |

## Update Rules

- Add a row when a new `ai_docs` plan, strategy, review, or implementation note is created.
- Move a row to `Applied` only when the implemented files or verification are named.
- Use `Partial` instead of `Applied` when the doc contains future scope that is still not done.
- Use `Parked` when the idea remains valid but is not current work.
- Use `Superseded` when a newer doc becomes the source of truth.
- Keep `BACKLOG.md`, `TODO.md`, `NOW.md`, and `DECISIONS.md` for active project state; keep this file for `ai_docs` plan traceability.

## Current Snapshot

| Status | Area | Plan / Doc | Current State | Evidence | Next Action |
|---|---|---|---|---|---|
| Partial | Flow / tabs | [`2026-05-16-ux-redesign-flow-and-tabs.md`](../2026-05-16-ux-redesign-flow-and-tabs.md) | Flow MVP is implemented, but Workspace tab, Settings page, FTS5, Compare v2, semantic compare, and expanded filetype extraction remain deferred. | `apps/web/src/components/SubjectContextBar.tsx`, `apps/web/src/components/LineageNotice.tsx`, `apps/web/src/features/workspace/WorkspaceProvider.tsx` | Decide the next Flow slice before coding. |
| Applied | Compare dropdown UX | [`case-studies/2026-05-17-compare-dropdown-rerender-highlight-case-study.md`](../case-studies/2026-05-17-compare-dropdown-rerender-highlight-case-study.md) | Constant compare dropdown changes were documented as a rerender/state-churn bug that caused active or hovered highlighting to disappear. | `apps/web/src/app/AppShell.tsx`, `apps/web/src/components/CompareWorkspace.tsx`, `pnpm --dir apps/web test`, `pnpm --dir apps/web build` | Keep manual file dropdown changes source-local; keep same-filename alignment explicit or inferred only after selected docs already agree. |
| Applied | Daily workspace | [`case-studies/2026-05-16-daily-use-workspace-completion-case-study.md`](../case-studies/2026-05-16-daily-use-workspace-completion-case-study.md) | Daily-use checklist is documented as complete: restore state, Search tab, Ask tab, command palette, reveal/open, compare export, refresh indicator, first-run polish. | Case-study checklist plus current `SearchWorkspace.tsx`, `AskWorkspace.tsx`, `CommandPalette.tsx`, `file_opener.py`, `useWorkspacePersistence.ts` | Treat future daily-use issues as new rows, not edits to this completion record. |
| Applied | Search / Ask workspace | [`case-studies/2026-05-15-workspace-qol-search-ask-case-study.md`](../case-studies/2026-05-15-workspace-qol-search-ask-case-study.md) | Search and Ask moved from secondary surfaces into full workspace pages. | `apps/web/src/lib/workbench.ts` defines `WorkspacePage = "reader" | "compare" | "search" | "ask"` | Superseded in detail by the daily-use completion case study, but still useful as implementation background. |
| Partial | Workspace tabs | [`workspace-tabs-strategy.md`](../workspace-tabs-strategy.md) | Search and Ask were applied. Assets, Links, Overview, and Tables/Data remain unimplemented or intentionally deferred. The "current repo state" section is stale because it predates Search/Ask pages. | `apps/web/src/lib/workbench.ts`; no `Assets` workspace page exists. | If this topic resumes, write a narrower tab-next-slice plan instead of implementing the old whole list. |
| Applied | Left sidebar labels | [`case-studies/2026-05-15-left-panel-readable-file-labels-case-study.md`](../case-studies/2026-05-15-left-panel-readable-file-labels-case-study.md) | Readable labels are applied while raw paths remain identity. | `apps/api/docs_workbench_api/models.py`, `apps/api/docs_workbench_api/vault.py`, `apps/api/tests/test_vault.py`, `apps/web/src/components/DocumentTree.tsx` | Monitor duplicate-title readability; no active work. |
| Applied | Highlights / annotations | [`case-studies/2026-05-15-reader-highlight-readability-case-study.md`](../case-studies/2026-05-15-reader-highlight-readability-case-study.md), [`case-studies/2026-05-16-reader-highlight-selection-activation-case-study.md`](../case-studies/2026-05-16-reader-highlight-selection-activation-case-study.md) | Inline mark rendering, trimmed ranges, readable active state, scroll-safe repaint, temporary-selection clearing, and one-click right-panel activation are applied. | `apps/web/src/components/ReaderWorkspace.tsx`, `apps/web/src/app/AppShell.tsx`, `apps/web/src/index.css`, `apps/web/src/features/marks/MarksProvider.tsx` | Treat PDF/view-only annotation work and overlapping-mark grouping as separate future plans. |
| Applied | App refactor | [`refactors/2026-05-16-app-tsx-provider-refactor.md`](../refactors/2026-05-16-app-tsx-provider-refactor.md) | Steps 1-10 are applied. `App.tsx` is a small provider root and state domains live under feature providers. | `apps/web/src/App.tsx` is 52 lines; feature providers exist under `apps/web/src/features/`. | Keep TanStack Query deferred unless server-cache maintenance becomes a real issue. |
| Partial | App refactor handoff | [`handoffs/2026-05-16-app-tsx-refactor-handoff.md`](../handoffs/2026-05-16-app-tsx-refactor-handoff.md) | Provider split is done, but full persistence, marks mutation, compare, search handoff, Ask context, watch refresh, and AppShell split validation remain. | `apps/web/src/app/AppShell.tsx` is still the large orchestration shell. | Run the handoff validation checklist before further AppShell splitting. |
| Applied | Reader performance baseline | [`performance/2026-05-16-reader-tab-switch-cache-latest-wins.md`](../performance/2026-05-16-reader-tab-switch-cache-latest-wins.md) | Cache-first warm tab switching, latest-wins cancellation, stable overlay, parallel first open, and lazy AI memory are implemented. | `readDocumentCacheRef` in `AppShell.tsx`, `marksCacheRef` in `MarksProvider.tsx`, `memoryCacheRef` in `AIChatProvider.tsx` | Use this as the shipped baseline. Do not reopen it unless behavior regresses. |
| Accepted | Reader performance next plan | [`performance/2026-05-16-reader-performance-integrated-strategy.md`](../performance/2026-05-16-reader-performance-integrated-strategy.md) | This is the current performance source of truth. It integrates shipped cache work, follow-up gaps, and prefetch planning. | Current code has cache-first reads, stable layout, marks cache, lazy memory, and abort signals; optional hydration and bounded prefetch are not complete. | Start with Phase 1: document first paint must not be blocked by annotation/bookmark sidecar failures. |
| Superseded | Reader performance backlog | [`performance/2026-05-16-reader-tab-switch-followups.md`](../performance/2026-05-16-reader-tab-switch-followups.md) | Follow-up concerns remain useful, but the integrated strategy now owns the sequence and wording. | Integrated strategy references this as the gap backlog. | Update the integrated strategy row, not this older doc, when work lands. |
| Partial | Reader prefetch / stable layout | [`performance/reader-prefetch-cache-stable-layout.md`](../performance/reader-prefetch-cache-stable-layout.md) | Cache-first switching and stable layout are applied. Visible-row, hover/focus, adjacent-tab, and previous/next prefetch are not implemented as a complete system. | `.reader-content-stability`, `readDocumentCacheRef`; no centralized prefetch queue found. | Fold prefetch work into the integrated performance plan. |
| Applied | Supported file types | [`supported-file-types-strategy.md`](../supported-file-types-strategy.md) | Core policy is applied for `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`, image assets, and CSS preview assets. Deferred formats remain parked. | `apps/api/docs_workbench_api/file_parsers/__init__.py`, `apps/api/docs_workbench_api/vault.py`, `apps/web/src/components/ViewOnlyReaders.tsx` | Add new formats only through a new row with explicit support tier and non-goals. |
| Applied | Read-only document support | [`document-type-support/readonly-document-type-filter.md`](../document-type-support/readonly-document-type-filter.md) | The text-capable versus view-only policy is applied to current supported formats. | `TEXT_DOC_EXTENSIONS`, `VIEW_ONLY_DOC_EXTENSIONS`, `TEXT_RENDERERS`, `VIEW_ONLY_RENDERERS`; view-only files are excluded from AI/search/compare paths. | Keep this as the support policy unless HTML/CSS or extraction changes the boundary. |
| Applied | Obsidian / Docusaurus format policy | [`document-type-support/obsidian-vs-docusaurus-format.md`](../document-type-support/obsidian-vs-docusaurus-format.md) | Obsidian-style Markdown remains first-class, Docusaurus-like layout and metadata are used, and MDX remains deferred. | Markdown parser detects Obsidian syntax; display-title precedence uses Docusaurus-style frontmatter fields. | Do not add MDX until safe rendering and JSX execution policy are decided. |
| Applied | HTML / CSS rendering | [`html-css-rendering/html-css-rendering-support-strategy.md`](../html-css-rendering/html-css-rendering-support-strategy.md) | First slice is implemented: `.html` and `.htm` are view-only documents, CSS is a vault-local preview asset, and HTML stays excluded from search, compare, annotations, bookmarks, and AI context. | `apps/api/docs_workbench_api/file_parsers/__init__.py`, `apps/api/docs_workbench_api/main.py`, `apps/web/src/components/ViewOnlyReaders.tsx` | Keep future JavaScript, remote assets, standalone CSS reader mode, and extracted-text support as separate decisions. |
| Partial | Markdown tables / image lightbox | [`markdown-components-table-image-lightbox-strategy.md`](../markdown-components-table-image-lightbox-strategy.md) | Baseline table wrapping/rendering and image lightbox exist. Advanced table copy/fullscreen controls and richer lightbox navigation remain open. | `apps/web/src/lib/markdown/index.ts`, `apps/web/src/components/ImageLightbox.tsx` | Split table actions and lightbox controls into separate implementation rows before coding. |
| Parked | Local RAG / extraction | [`local-rag-docling-rapidocr-strategy.md`](../local-rag-docling-rapidocr-strategy.md) | Strategic direction only. Custom RAG, Docling extraction lane, RapidOCR fallback, LightRAG, and RAG-Anything are not current implementation work. | Current app has search, bounded AI context, `.airead` memory, and sessions, but no extraction cache or retrieval index layer. | Reopen after source-set UX and citation object shape are defined. |
| Partial | NotebookLM-inspired path | [`notebooklm-inspired-product-path.md`](../notebooklm-inspired-product-path.md) | Reader, Compare, Search, Ask, sessions, and memory map to the direction. Sources, Studio, Notes, citation workflow, and generated study artifacts are not implemented. | Current workspaces: Reader, Compare, Search, Ask. No Studio or Notes workspace exists. | Treat as product north star, not a direct build checklist. |
| Parked | Session summary / recall | [`session-summary-recall-retrieval-strategy.md`](../session-summary-recall-retrieval-strategy.md) | Raw sessions and per-file memory exist. Rolling summaries, recall search, pinned facts, and located recall prompt packing are not implemented. | `.airead/sessions/**`, `.airead/memory/**`, `apps/api/docs_workbench_api/ai_sessions.py`, `ai_memory.py` | Revisit when long-session prompt size becomes a real problem. |
| Partial | Project review findings | [`reviews/2026-05-14-codex-cto-cpo-cfo-review.md`](../reviews/2026-05-14-codex-cto-cpo-cfo-review.md) | Several review gaps were addressed by daily workspace completion and App.tsx refactor. Canonical product docs remain draft/template-like. | `docs/1-product/prd.md` is still marked draft; daily-use and refactor docs show completed follow-up work. | Fill the canonical PRD when product source-of-truth cleanup becomes the priority. |

## Parking Lot

These are valid ideas that should not be started without a fresh trigger:

| Area | Parked Work | Trigger To Reopen |
|---|---|---|
| File types | HTML/CSS view-only support, MDX, ODT/ODS/RTF/PPTX | User needs to inspect those files in a real vault. |
| AI / retrieval | Custom local RAG, Docling extraction, RapidOCR, LightRAG, RAG-Anything | Source-set UX, citations, or view-only extraction becomes the active priority. |
| Reader performance | ETags/SWR, `/api/read-bundle`, AI memory precompute | Metrics show cold-open or freshness problems after current cache lifecycle work. |
| Product expansion | Studio, Notes, Assets, Links, Overview, Tables/Data workspaces | Current Reader/Compare/Search/Ask flow is stable and the next workflow is chosen. |
| Server cache library | TanStack Query or SWR migration | Hand-rolled cache/retry/invalidation becomes a maintenance problem. |

## Applied Records

These docs are treated as completed implementation records, not active plans:

- [`case-studies/2026-05-15-left-panel-readable-file-labels-case-study.md`](../case-studies/2026-05-15-left-panel-readable-file-labels-case-study.md)
- [`case-studies/2026-05-15-reader-highlight-readability-case-study.md`](../case-studies/2026-05-15-reader-highlight-readability-case-study.md)
- [`case-studies/2026-05-15-workspace-qol-search-ask-case-study.md`](../case-studies/2026-05-15-workspace-qol-search-ask-case-study.md)
- [`case-studies/2026-05-16-daily-use-workspace-completion-case-study.md`](../case-studies/2026-05-16-daily-use-workspace-completion-case-study.md)
- [`case-studies/2026-05-16-reader-highlight-selection-activation-case-study.md`](../case-studies/2026-05-16-reader-highlight-selection-activation-case-study.md)
- [`case-studies/2026-05-17-compare-dropdown-rerender-highlight-case-study.md`](../case-studies/2026-05-17-compare-dropdown-rerender-highlight-case-study.md)
- [`performance/2026-05-16-reader-tab-switch-cache-latest-wins.md`](../performance/2026-05-16-reader-tab-switch-cache-latest-wins.md)
- [`refactors/2026-05-16-app-tsx-provider-refactor.md`](../refactors/2026-05-16-app-tsx-provider-refactor.md)

## Notes

- `.airead/**` files are runtime sidecars and are not tracked as plan documents here.
- This first ledger pass is grounded in current docs and targeted source inspection; it is not a full app regression test.
- This workspace currently does not behave like a valid git checkout, so `git status --short` cannot be used as evidence until git metadata is restored.
