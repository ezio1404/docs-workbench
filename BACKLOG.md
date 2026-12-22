# Backlog

Use this file for prioritized product and technical work.

## Now

- [ ] Fill in `docs/1-product/prd.md`.
- [ ] Confirm acceptance criteria in `docs/1-product/acceptance-criteria.md`.
- [ ] Choose the initial stack and update `docs/2-architecture/system-design.md`.

## Next

- [ ] Replace template source examples with real application code.
- [ ] Add the first end-to-end smoke path.
- [ ] Wire deployment commands for the selected environment.

## Planned Track — ZenNotes-inspired evolution (2026-06-11)

Plan: `ai_docs/_ONGOING/zennotes-evolution/` (one file per phase).

- [x] Phase 0 — PRD flip (Markdown-only editing) + ADRs (CM6 editor workspace; Electron shell). Closed 2026-06-12; ADR-005/ADR-006 Accepted.
- [ ] Phase 1 — Reader borrowables: tags/backlinks UI, keyboard map + help sheet, reading typography.
- [ ] Phase 2 — `POST /api/files/write` + incremental FTS5/tags/links indexing.
- [ ] Phase 3 — Editor workspace (CodeMirror 6), separate from the read-only Reader.
- [ ] Phase 4 — ripgrep search mode + `dw` CLI.
- [ ] Phase 5 — Electron shell (Stage A dev shell, Stage B installers).

## Completed Track — Open metadata model (2026-06-14 → 2026-06-15, 6 / 6)

Plan: `ai_docs/_ONGOING/metadata-model/MASTER-PLAN.md`. ADR-009. One open,
provenance-tagged property bag + typed lenses; unknown keys are first-class;
the same tag reconciles across frontmatter/sidecar/path; Reader stays read-only.

- [x] Phase 0 — Product decision on paper (PRD + acceptance criteria + ADR-009). Ratified 2026-06-14.
- [x] Phase 1 — Layer 1: open `MetadataField` bag + provenance + type inference (API). Done 2026-06-14 — `metadata.py`, `ReadResult.metadata` + `GET /api/metadata`, 411 API tests green.
- [x] Phase 2 — Sources beyond frontmatter: sidecar `metadata.md` + path tokens, merged by key. Done 2026-06-14 — `_sidecar_frontmatter`/`_document_metadata_bag`, `build_path_metadata`, `tag_index` unions frontmatter+sidecar tags; 417 API tests green.
- [x] Phase 3 — Entity model: folder-entities + fold `metadata.md` out of the readable tree. Done 2026-06-14 — `is_metadata_doc` folds `metadata.md`/`kind: metadata` (override `fold: false`) out of scan tree + tag index + link graph; backlinks resolve to the folder-entity; `Vault.entity_metadata(folder)`; 422 API tests green.
- [x] Phase 4 — Layer 2: lens registry + "About this doc" panel. Done 2026-06-15 — `ReaderAboutPanel` renders the whole `ReadResult.metadata` bag via `lensFor` (title→header, tags/list→chips, date→formatted, url→link, else→generic-by-type) with a per-field `SourceBadge`; arbitrary keys always render; web `lint`/`smoke` green + in-browser verified.
- [x] Phase 5 — Tags-as-edges in "Connections / Related" + chip→edge link. Done 2026-06-15 — Connections panel adds a "Shared tags" section (`SharedTagConnection`/`useSharedTagConnections`, one `shared_tag` edge per tag, self excluded) alongside backlinks/outlinks; About-panel `tags` chips are buttons that open Connections and auto-expand the edge (`onSelectTag`→`selectTag`); web-only, no API change; web `lint`/`smoke` green + in-browser verified (screenshots in `apps/web/playwright/phase-5-tags-as-edges/`).
- [x] Phase 6 — Faceted filtering over any metadata key. Done 2026-06-15 — generalized `frontmatter_field_values` to the merged bag (any key, list-valued, with `sources`+`paths`, folds excluded) + new `facet_keys()`/`GET /api/facets`; web `FacetsView` adds a 4th "Facets" rail mode (key→value w/ `SourceBadge`→docs), new keys appear automatically; 426 API tests green, web `lint`/`smoke` green, in-browser verified (`/tmp/dw-meta-vault6`, all 3 sources; screenshots in `apps/web/playwright/phase-6-faceted-filtering/`); QA subagent PASS-WITH-NITS → fixed path double-count when a value reaches one doc from two sources. **Track complete — all 6 phases shipped.**

## Planned Track — ZenNotes visual parity (2026-06-13)

Plan: `ai_docs/_ONGOING/zennotes-polish/MASTER-PLAN.md` (one big plan, 1 topic =
1 phase; **0 / 8 complete**). Phase 0 blocks all coding.

- [ ] Phase 0 — Product decision on paper: ratify the 5 defaults with the owner, then PRD must-haves + acceptance criteria + 2 ADRs (theme architecture; highlight.js).
- [ ] Phase 1 — Large-resolution layout & reading-measure fix (independent of theming; ship first).
- [ ] Phase 2 — Theme token architecture (Family × Mode × Variant); GitHub family + keep Warm; migrate the `dark` boolean.
- [ ] Phase 3 — Code & diagram syntax highlighting (highlight.js in markdown-it + CM6; theme-matched Mermaid/Graphviz).
- [ ] Phase 4 — Settings → Appearance surface + header theme picker.
- [ ] Phase 5 — Reader chrome: breadcrumb + status-bar metrics.
- [ ] Phase 6 — Sidebar/tree density: count badges, sort modes, empty states.
- [ ] Phase 7 — Additional theme families (Nord, Catppuccin, Solarized, Tokyo Night, One, Gruvbox) — parked, needs Phase 2 + 3.

## Later

- [ ] Add release automation.
- [ ] Add observability dashboards.
- [ ] Add security scanning gates appropriate to the stack.
- [x] Closed 2026-11-09: handled in mydraw, not here (see `GOALS.md`).
  Excalidraw support (owner, 2026-10-19). Today the Board is tldraw 5.2.2
  and `.excalidraw` files are only listed as "view-only later" in
  `ai_docs/discussions/document-type-support/readonly-document-type-filter.md`.
  Options: (a) render `.excalidraw` files read-only in the reader; (b) Excalidraw
  as an alternative Board engine; (c) an Excalidraw MCP server for agent-drawn
  diagrams. Decide after the 2026-10-19 Board evaluation.
