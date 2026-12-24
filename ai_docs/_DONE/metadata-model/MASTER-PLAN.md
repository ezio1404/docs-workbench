# Open Metadata Model — Provenance-Tagged Property Bag with Typed Lenses

Date: 2026-06-15
Status check 2026-12-23: the track is closed. Phase 6 (faceted filtering) landed
2026-06-15; see `ai_docs/closeouts/2026-06-15-metadata-model-phase-6-faceted-filtering.md`.
The status paragraph below stops at Phase 5.

Status: **Phase 5 done — tags are edges: Connections panel shows `shared_tag` edges and About-panel tag chips link to their edge expansion (web).**
Phase 0 paper ratified 2026-06-14 (owner green-lit the recommended defaults: both
endpoint forms, conservative inference, YAML with regex fast-path). Phase 1
landed + verified 2026-06-14: `MetadataField` bag on `ReadResult` + new
`GET /api/metadata`. Phase 2 landed + verified 2026-06-14: sibling `metadata.md`
(`source="sidecar"`) + path-encoded date/slug (`source="path"`) merge into one
key namespace; `tag_index` unions frontmatter + folder-sidecar tags. Phase 3
landed + verified 2026-06-14: `is_metadata_doc` folds `metadata.md`/`kind: metadata`
docs (override `fold: false`) out of the scan tree, tag index, and link graph;
backlinks resolve to the folder-entity; `Vault.entity_metadata(folder)` exposes
the folder-owned bag (not yet wired to UI); 422 API tests green (5 new). Phase 4
landed + verified 2026-06-15: `ReaderAboutPanel` renders the whole
`ReadResult.metadata` bag via a `lensFor` registry (title→header, tags/list→chips,
date→formatted, url→link, else→generic-by-type) with a per-field `SourceBadge`;
arbitrary keys always render; web `lint`/`smoke` green + in-browser verified.
Phase 5 landed + verified 2026-06-15: Connections panel adds `shared_tag` edges
("N other docs tagged #x") via `useSharedTagConnections`/`SharedTagConnection`
alongside backlinks/outlinks, and About-panel `tags` chips are buttons that open
Connections + auto-expand the edge (`onSelectTag`→`selectTag`); web-only, no API
change; in-browser verified.
Next: none — **all 6 phases complete (2026-06-15).** Track closed.
Shape: One master plan. **1 topic = 1 feature = 1 phase.** This file is the
design source of truth — when a phase closes, tick its boxes and bump the
**x / 6** tracker. Execution status + the closeout discipline live in
`CHECKLIST.md`; completed-phase write-ups accumulate in `CLOSEOUT-HANDOFF.md`.
**Every completed phase must do a closeout** (the rule is at the top of
`CHECKLIST.md`). Mirrors the `zennotes-evolution/` discipline.

## Context

Metadata reaches the app in three uncoordinated forms and is flattened into
hardcoded, single-purpose paths (full background in **ADR-009**):

- **Inline frontmatter** — `frontmatter_scalars` (`vault.py:305`) already grabs
  every top-level scalar dynamically, but every caller re-narrows to a fixed key
  (`"tags"` in `tag_index`/`vault.py:895`; one named scalar in
  `frontmatter_field_values`/`vault.py:902`). The open parse is thrown away.
- **Sidecar metadata docs** — e.g.
  `_sources/snapshots/2026-06-08-pg-cron-postgresql-job-scheduler/metadata.md`
  describes a *sibling* captured artifact; its tags belong to the **folder**,
  not the `metadata.md` file, yet the app lists `metadata.md` as a peer doc.
- **Path-encoded** — date prefix + slug in the folder name.

Consequence: frontmatter tags and sidecar tags live in **separate tag spaces**
(`TagListResult` only sees `tags:`), and any unknown key is invisible. Only the
title tracks provenance today (`display_title`/`title_source`).

**Intended outcome:** one open, provenance-tagged property bag (Layer 1) +
a small typed-lens registry (Layer 2); unknown keys render and filter by
inferred type; the same tag reconciles across sources; metadata can attach to a
**folder-entity**; faceted filtering over any key comes nearly for free. The
Reader stays read-only — metadata is read, never written back.

## Phase 0 defaults — proposed, awaiting owner ratification

- **Two-layer model:** open `MetadataField` bag (Layer 1) + lens registry
  (Layer 2). UI renders by **inferred type, not key name**.
- **Provenance:** every field carries `source ∈ {frontmatter, sidecar, path}`,
  matching `title_source`.
- **Entity model:** metadata attaches to a file **or** a folder; a
  `metadata.md` / `kind: metadata` doc folds into its folder-entity.
- **Tags are dual:** chips in "About this doc" **and** edges in "Connections".
- **Layer-1 parse:** real YAML (`yaml.safe_load`) with nested keys flattened
  (`author.name`); regex helpers kept as the hot-loop fast path.
- **Read-only invariant:** no write-back into source files, ever.

## Phase tracker — **6 / 6 complete**

- [x] **Phase 0** — Product decision on paper (CPO + ADR-009) · S · blocks all — **ratified 2026-06-14**
- [x] **Phase 1** — Layer 1: open property bag + provenance + type inference (API) · M · needs 0 — **done; verified 2026-06-14**
- [x] **Phase 2** — Sources beyond frontmatter: sidecar `metadata.md` + path tokens, merged by key · M · needs 1 — **done; verified 2026-06-14**
- [x] **Phase 3** — Entity model: folder-entities + fold `metadata.md` out of the readable tree · M · needs 2 — **done; verified 2026-06-14**
- [x] **Phase 4** — Layer 2: lens registry + "About this doc" panel (attributes) · M · needs 1 — **done; verified 2026-06-15**
- [x] **Phase 5** — Tags-as-edges in "Connections / Related" + chip→edge link · M · needs 4 — **done; verified 2026-06-15**
- [x] **Phase 6** — Faceted filtering over any key (generalize `frontmatter_field_values`) · M · needs 1 — **done; verified 2026-06-15**

---

## Phase 0 — Product decision on paper (CPO + ADR-009)

**Goal:** ratify the model before code, per `.agent/rules/cpo-cto/RULE.md`.

- [x] PRD (`docs/1-product/prd.md`): Must-Have (read/display all metadata, one
      provenance-tagged bag, no write-back) + Should-Haves (About vs Connections
      panels, faceting, folder-fold) — 2026-06-14
- [x] Acceptance criteria (`docs/1-product/acceptance-criteria.md`): "Feature
      Criteria — Open Metadata Model (ADR-009)" — 2026-06-14
- [x] ADR-009 "Open, Provenance-Tagged Metadata Model with Typed Lenses" —
      Proposed 2026-06-14
- [x] Owner ratified the Phase 0 defaults — 2026-06-14 (recommended set: both
      endpoint forms; fold on either signal with override; conservative
      inference; YAML with regex fast-path)
- [x] This doc registered in `_ARCHIVE/tracking/implementation-ledger.md` + a BACKLOG
      entry — 2026-06-14
- [ ] Living state updated after ratification (`NOW.md`, `DECISIONS.md`) — defer
      until more phases land

## Phase 1 — Layer 1: open property bag (API)

**Goal:** stop discarding the open parse; emit every key with provenance + type.

- [x] `MetadataField { key, values, type, source, raw }` in `models.py`
- [x] A `build_frontmatter_metadata(frontmatter)` builder (new `metadata.py`)
      generalizing `frontmatter_scalars` to capture scalars **and** list fields
      as `MetadataField`s (`source="frontmatter"`); `Vault.document_metadata`
      exposes it
- [x] Conservative type inference (`infer_scalar_type`/`infer_string_type`):
      list/`[...]`/block-seq→list; ISO date→date; `http(s)`→url; bool; number;
      else text. Always keeps `raw`
- [x] Layer-1 YAML parse (`yaml.safe_load`) with nested-key flatten
      (`author.name`); regex fallback (`frontmatter_scalars`) when frontmatter is
      not valid YAML. `pyyaml>=5.4` added to `apps/api/pyproject.toml`
- [x] API exposes the bag on `ReadResult.metadata` **and** a new
      `GET /api/metadata` (`MetadataResult`); `api-types.ts` regenerated
- [x] `pytest` (`tests/test_metadata.py`, 11 tests): unknown keys preserved;
      every type inferred; `raw` round-trips; order preserved; nested flatten;
      malformed-YAML fallback; endpoint + `ReadResult` integration. **411 API
      tests green**; web `lint` + `smoke` green
- Deferred: scan-loop hot-path caching of the bag is not needed yet — the bag is
  built only on `read`/`/api/metadata`, not in the scan/index loop (Phase 2/6
  revisit if faceting reads it per-doc at scale)

## Phase 2 — Sources beyond frontmatter

**Goal:** sidecar `metadata.md` + path tokens merged into the same key space.

- [x] Read a sibling `metadata.md` into `MetadataField`s with `source="sidecar"`
      (`Vault._sidecar_frontmatter`; a `metadata.md` is never its own sidecar)
- [x] Derive path-encoded fields (date prefix, slug) with `source="path"`
      (`build_path_metadata`: filename stem first, then parent folder name)
- [x] Merge by normalized key so `tags` from all sources share one namespace,
      each occurrence keeping its `source` (`Vault._document_metadata_bag`
      concatenates frontmatter + sidecar + path)
- [x] `tag_index` reads from the merged bag, not just the `tags:` key (two-pass:
      collect each folder's sidecar tags, then union per doc)
- [x] `pytest`: a tag in frontmatter + a tag in `metadata.md` resolve to one tag
      with both sources reported — **417 API tests green** (6 new); web
      `lint` + `smoke` green

## Phase 3 — Entity model

**Goal:** the folder is the node; `metadata.md` is a facet, not a peer doc.

- [x] An entity is a file **or** a folder; folder-entity owns merged metadata —
      `Vault.entity_metadata(folder)` returns its `metadata.md` bag + path date/slug
- [x] Detect metadata docs (`metadata.md` / `kind: metadata`) and fold them into
      the folder-entity; omit from the readable tree (explicit, overridable rule) —
      `is_metadata_doc` (name or `kind`, override `fold: false`); `scan_cached` skips them
- [x] Tree/scan reflect the fold; backlinks/connections resolve to the entity —
      `tag_index` unions folded tags to siblings (no own row); `backlink_index`
      drops folded sources + remaps link targets to the parent folder
- [x] `pytest` + in-browser: snapshot folder shows merged metadata, `metadata.md`
      not listed as its own doc — **422 API tests green** (5 new); scan-omits-`metadata.md`
      asserted at the API; browser About-panel deferred to Phase 4

## Phase 4 — Layer 2: lens registry + "About this doc"

**Goal:** typed projection; unknown keys still render by type.

- [x] Lens registry (`lensFor`): title→header, tags/list→chips, date→formatted,
      url→link, else→generic-by-type (tags-as-edges deferred to Phase 5) — 2026-06-15
- [x] "About this doc" panel renders the whole bag: claimed lenses styled, the
      rest a generic `<dl>` rendered by inferred `type`; arbitrary keys render — 2026-06-15
- [x] Each field badges its `source` (`SourceBadge`, provenance honesty) — 2026-06-15
- [x] In-browser: a doc with arbitrary keys shows them all, typed correctly — 2026-06-15

## Phase 5 — Tags as edges in "Connections / Related"

**Goal:** the tag's dual nature — attribute and hyperedge.

- [x] "Connections / Related" panel adds `shared_tag` edges ("N other docs
      tagged #x") alongside backlinks/outlinks (typed `SharedTagConnection`,
      `useSharedTagConnections`) — 2026-06-15
- [x] About-panel tag chip links to its edge expansion in Connections
      (`tags`-lens chips → `onSelectTag` → `selectTag` opens + auto-expands) — 2026-06-15
- [x] In-browser: chip→edge navigation works; counts match the tag index
      (scratch vault; #postgres→beta, #cron→gamma; web lint/smoke green) — 2026-06-15

## Phase 6 — Faceted filtering over any key

**Goal:** the payoff — filter/group-by any property, zero code per key.

- [x] Generalize `frontmatter_field_values` to any key over the merged bag,
      including list-valued (each item one value), with `sources` provenance +
      `paths`; folded docs excluded; `facet_keys()` lists every key — 2026-06-15
- [x] UI exposes any key as a facet/filter; new vault keys appear automatically
      — `FacetsView` (4th "Facets" rail mode), `/api/facets` — 2026-06-15
- [x] `pytest` (426 green) + in-browser (`/tmp/dw-meta-vault6`, all 3 sources):
      filtering by an arbitrary key returns the correct docs — 2026-06-15

---

## Critical files

- `apps/api/docs_workbench_api/vault.py` — `frontmatter_scalars` (`:305`),
  `frontmatter_list_field` (`:318`), `tag_index` (`:895`),
  `frontmatter_field_values` (`:902`)
- `apps/api/docs_workbench_api/file_parsers/markdown.py` — `split_frontmatter`
  (`:26`), parse path
- `apps/api/docs_workbench_api/models.py` — `MetadataField` (new),
  `DocumentSummary`/`ReadResult`, `TagListResult`, `FrontmatterFieldValuesResult`
- `apps/api/docs_workbench_api/main.py` — `/api/tags` (`:286`), metadata endpoint
- `apps/web` — "About this doc" panel, `ConnectionsPanel`, faceted filter UI

## Verification (overall)

- Per phase: API `pytest` green; web `lint` + `smoke` green when the UI changes.
- In-browser via `local-browser-verification`: arbitrary-key rendering, tag
  reconciliation across sources, `metadata.md` fold, chip→edge navigation,
  faceted filtering. Source files unchanged after viewing (read-only invariant).
- Each closed phase: tick boxes here, bump the **x / 6** tracker, add an
  implementation-ledger row, append a closeout — same discipline as
  `zennotes-polish` / `zennotes-evolution`.

## Open questions for Phase 0

- Endpoint shape: extend `ReadResult` with the bag, add `/api/metadata`, or both?
- Folder-entity detection rule: name-only (`metadata.md`) vs `kind: metadata`
  key vs both; how to override a false fold.
- How aggressive is type inference for dates vs ambiguous strings?
- Keep regex parsing as a fast path, or fully switch Layer 1 to YAML?
