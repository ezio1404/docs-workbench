# Product Requirements Document

**Project:** Docs Workbench  
**Author:** Project owner + local AI agents  
**Date:** 2026-05-16  
**Status:** Draft

## 1. Problem Statement

Local documentation work often spans Markdown notes, generated `ai_docs/`
folders, comparison drafts, exported artifacts, and sidecar AI memory. The
primary user needs a fast local reader that can reopen the same workspace,
inspect files, search across the vault, compare sibling versions, and hand off a
file to the host editor without turning the docs folder into a hosted app.

## 2. Goal

Docs Workbench should make the daily loop of scanning, reading, searching,
comparing, annotating, and asking about local docs feel resumable and direct.

## 3. Users

| User Type | Description | Pain Point |
|---|---|---|
| Primary | Solo developer/product owner working across local project docs and generated `ai_docs/` notes | Loses reading context, comparison state, and active files between sessions |
| Secondary | Local AI agent operator reviewing generated notes and implementation artifacts | Needs source-grounded context, reveal/editor handoff, and Markdown exports |

## 4. Requirements

### Must Have

- [x] Scan a selected project folder, docs folder, or `ai_docs/` folder.
- [x] Restore the last workspace, active page, open reader tabs, scroll
  position, compare selection, recent files, pinned docs, and selected AI
  session.
- [x] Read Markdown, Obsidian-style Markdown, text, and view-only PDF/DOCX/XLSX/CSV/HTML files.
- [x] Search loaded text-capable documents with ranked, highlighted snippets.
- [x] Compare same-named files across sibling folders.
- [x] Reveal files/folders and open supported documents in the host editor.
- [x] Keep Ask grounded to the active reader file or compare result through
  local CLI agents.
- [x] Persist annotations, bookmarks, `.airead` memory, and AI sessions as local
  sidecars.
- [x] Keep saved annotation/bookmark highlights visible across scrolling and
  file switches, while clearing unsaved temporary selection highlights when the
  user clicks away.
- [ ] Edit Markdown/text vault files in place in the unified document workspace
  (CodeMirror 6) with an Editor / Split / Preview toggle; office formats stay
  view-only. Supersedes the separate read-only-Reader split (ADR-010,
  superseding ADR-005).
- [ ] Multiple named UI themes (Family × Mode × Variant) — GitHub family
  (Light/Dark/Dark-Dimmed) plus the existing Warm (Light/Dark) — selectable in
  Settings and persisted per device (ADR-007).
- [ ] Syntax-highlighted code blocks in the Reader and the Editor, recoloured
  with the active theme (ADR-008).
- [ ] Read and display **all** document metadata — known and unknown keys — from
  frontmatter, sidecar `metadata.md`, and path conventions as one
  provenance-tagged property bag; reconcile the same tag across sources into a
  single namespace; never write metadata back into source files (ADR-009).

### Should Have

- [x] Command palette for common workspace actions.
- [x] Compare export to Markdown for review notes.
- [x] Opt-in refresh indicator for changed files.
- [ ] Browser smoke test covering scan, open, search, compare, and Ask surface
  availability.
- [ ] App decomposition that reduces `App.tsx` ownership of unrelated state.
- [ ] An "About this doc" properties panel (attributes) distinct from a
  "Connections / Related" panel (edges), with tags surfaced in both — as chips
  in About and as traversable "N other docs tagged #x" edges in Connections
  (ADR-009).
- [ ] Faceted filtering over any metadata key (generalizing tag/field-value
  browsing), and `metadata.md` folded into its folder-entity rather than listed
  as a separate readable document (ADR-009).

### Won't Have

- [ ] Hosted authentication or cloud sync.
- [ ] Direct provider API keys in the browser.
- ~~Editing source documents inside the app.~~ *(Retired by ADR-005, then unified by ADR-010; Markdown/text files are edited in place in the unified document workspace. Office formats remain view-only.)*
- [ ] Editing view-only formats (PDF/DOCX/XLSX/CSV/HTML) — these remain
  view-only permanently.
- ~~Search, compare, annotations, or AI context for view-only formats.~~ *(Retired by ADR-004; available behind `[docling]`, `[ocr]`, and `[markitdown]` optional extras.)*

## 5. Success Metrics

| Metric | Target |
|---|---|
| Resume daily workspace | Last vault and active context restore without manual reconfiguration |
| Search usefulness | Title and heading matches rank above body matches and open at the relevant location |
| Compare usefulness | Same-filename sibling compare is reachable from reader and exportable as Markdown |
| Local handoff | Reader/search/bookmark/compare file actions can reveal or open the source file |
| Runtime cost | File watching remains opt-in and does not poll large vaults unless enabled |

## 6. Risks & Assumptions

| Risk | Likelihood | Mitigation |
|---|---:|---|
| Large repositories make scans or polling slow | Medium | Ignore developer folders and keep refresh watching opt-in |
| Browser local storage is cleared | Medium | Keep source files and sidecars as the durable truth |
| Local editor/opener differs by OS | Medium | Use `DOCS_WORKBENCH_FILE_EDITOR`, then common local fallbacks |
| AI CLI availability varies | High | Show agent availability and keep non-AI reading/search/compare independent |

## 7. Open Questions

- [ ] Should command palette actions become URL-addressable workspace commands?
- [ ] Should compare Markdown export be persisted into `.airead/exports/` as well
  as downloaded?
- [ ] Should refresh detection graduate from polling to a backend watcher for
  small vaults?
- [ ] What is the minimum useful Playwright smoke path for local-only use?
