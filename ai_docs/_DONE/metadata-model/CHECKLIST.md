# Open Metadata Model — Master Checklist

Source of truth for execution status. Derived from `MASTER-PLAN.md` (the design
source of truth) and ADR-009; if a phase doc and this checklist disagree, fix
the drift before working.

**Closeout rule (do this every time a phase completes):**

1. Tick every item for the phase here, including its **Closeout** box.
2. Append a dated entry to `CLOSEOUT-HANDOFF.md` (what shipped, files, verification).
3. Bump the `x / 6` tracker in `MASTER-PLAN.md` and tick that phase's boxes.
4. Update the row in `_ARCHIVE/tracking/implementation-ledger.md` and `BACKLOG.md`.
5. For a substantial phase, also drop a standalone note in `ai_docs/closeouts/`
   (per the `ai-documentation-policy` skill) and link it from the handoff.

A phase is **not done** until its Closeout box is ticked. Verification gates
(API `pytest`, web `lint` + `smoke`, in-browser where UI changes) must be green
**before** the closeout.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done. Keep per-item notes
inline (dates, commit refs).
IMPORTANT: IF ALL IS COMPLETED, inform.

---

## Phase 0 — Product decision on paper (S, blocks all)

Ratified 2026-06-14.

- [x] PRD (`docs/1-product/prd.md`): Must-Have — read/display all metadata as one provenance-tagged bag, no write-back — 2026-06-14
- [x] PRD: Should-Haves — About vs Connections panels; faceting; `metadata.md` fold — 2026-06-14
- [x] Acceptance criteria: "Feature Criteria — Open Metadata Model (ADR-009)" — 2026-06-14
- [x] ADR-009 "Open, Provenance-Tagged Metadata Model with Typed Lenses" — Proposed 2026-06-14
- [x] Owner ratified the Phase 0 defaults — 2026-06-14 (both endpoint forms; fold on either signal with override; conservative inference; YAML with regex fast-path)
- [x] Registered in `_ARCHIVE/tracking/implementation-ledger.md` + `BACKLOG.md` track — 2026-06-14
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-14

## Phase 1 — Layer 1: open property bag (API) (M, depends on 0)

Closed 2026-06-14; see `CLOSEOUT-HANDOFF.md`.

- [x] `MetadataField {key, values, type, source, raw}` + `MetadataResult` in `models.py`; `ReadResult.metadata` added — 2026-06-14
- [x] New `metadata.py`: `build_frontmatter_metadata` generalizing `frontmatter_scalars` (scalars **and** lists → `MetadataField`, `source="frontmatter"`) — 2026-06-14
- [x] Conservative type inference (`infer_scalar_type`/`infer_string_type`): list/date/url/number/bool/text by value shape; always keeps `raw` — 2026-06-14
- [x] Layer-1 YAML parse (`yaml.safe_load`) + nested-key flatten (`author.name`); regex fallback when frontmatter is invalid YAML; `pyyaml>=5.4` in `pyproject.toml` — 2026-06-14
- [x] Bag exposed on `ReadResult.metadata` **and** `GET /api/metadata` (`Vault.document_metadata`); `api-types.ts` regenerated — 2026-06-14
- [x] Verify: `tests/test_metadata.py` (11) — unknown keys preserved, types inferred, `raw` round-trips, order, nested flatten, malformed-YAML fallback, endpoint + `ReadResult`; **411 API tests green**; web `lint` + `smoke` green — 2026-06-14
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-14

## Phase 2 — Sources beyond frontmatter (M, depends on 1)

Closed 2026-06-14; see `CLOSEOUT-HANDOFF.md`.

Merge sidecar `metadata.md` + path tokens into one key space. **This is the
phase that reconciles the snapshot "different tags".**

- [x] Read a sibling `metadata.md` into `MetadataField`s with `source="sidecar"` — `vault.py` `_sidecar_frontmatter`/`_document_metadata_bag` — 2026-06-14
- [x] Derive path-encoded fields (date prefix, slug) with `source="path"` — `metadata.py` `build_path_metadata` (stem then folder name) — 2026-06-14
- [x] Merge by normalized key so the same tag from all sources shares one namespace, each occurrence keeping its `source` — bag concatenates frontmatter+sidecar+path, each field keeps `source` — 2026-06-14
- [x] `tag_index` reads from the merged bag, not just the `tags:` key — two-pass union of frontmatter tags + folder sidecar tags — 2026-06-14
- [x] Verify: `pytest` — a tag in frontmatter + a tag in `metadata.md` resolve to one tag reporting both sources; **417 API tests green** (6 new); web `lint` + `smoke` green — 2026-06-14
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-14

## Phase 3 — Entity model (M, depends on 2)

Closed 2026-06-14; see `CLOSEOUT-HANDOFF.md`.

The folder is the node; `metadata.md` is a facet, not a peer doc.

- [x] An entity is a file **or** a folder; folder-entity owns merged metadata — `Vault.entity_metadata(folder)` returns the folder's `metadata.md` bag + path date/slug — 2026-06-14
- [x] Detect metadata docs (`metadata.md` / `kind: metadata`), fold into the folder-entity; omit from the readable tree (explicit, overridable rule) — `is_metadata_doc` (name or `kind`, override `fold: false`); `scan_cached` skips folded docs — 2026-06-14
- [x] Tree/scan reflect the fold; backlinks/connections resolve to the entity — `tag_index` no longer rows the folded doc (tags union to siblings); `backlink_index` drops folded sources + remaps link targets to the parent folder — 2026-06-14
- [x] Verify: `pytest` + in-browser — snapshot folder shows merged metadata; `metadata.md` not listed as its own doc — **422 API tests green** (5 new); scan-omits-`metadata.md` asserted at the API (the tree is built from `scan.documents`); browser About-panel deferred to Phase 4 — 2026-06-14
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-14

## Phase 4 — Layer 2: lens registry + "About this doc" (M, depends on 1)

Closed 2026-06-15; see `CLOSEOUT-HANDOFF.md`.

Typed projection; unknown keys still render by type.

- [x] Lens registry (`lensFor` in `ReaderAboutPanel.tsx`): title→header, tags→`#`chips, list→chips, date→formatted, url→link, else→generic-by-`type` (tags-as-edges deferred to Phase 5) — 2026-06-15
- [x] "About this doc" panel renders the whole bag: claimed lenses styled, the rest a generic `<dl>` key/value rendered by inferred `type`; arbitrary keys always render — 2026-06-15
- [x] Each field badges its `source` (FRONTMATTER/SIDECAR/PATH `SourceBadge`, slate fallback) — 2026-06-15
- [x] Verify: in-browser (chrome-devtools, scratch vault with all 6 types + 3 sources + nested + arbitrary key) — all 15 fields render typed with correct source badges; web `lint` + `smoke` green; screenshots in `playwright/phase-4-metadata-about-panel/` — 2026-06-15
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-15

## Phase 5 — Tags as edges in "Connections / Related" (M, depends on 4)

Closed 2026-06-15; see `CLOSEOUT-HANDOFF.md`.

The tag's dual nature — attribute and hyperedge.

- [x] "Connections / Related" adds `shared_tag` edges ("N other docs tagged #x") alongside backlinks/outlinks — `SharedTagsSection` in `ConnectionsPanel.tsx` + typed `SharedTagConnection` (`useSharedTagConnections`, `useQueries` fan-out, self-path filtered, 0-other tags dropped) — 2026-06-15
- [x] About-panel tag chip links to its edge expansion in Connections — `tags`-lens chips are buttons → `onSelectTag` → controller `selectTag` switches the rail to Connections + auto-expands/scrolls the edge (nonce re-fires on repeat clicks) — 2026-06-15
- [x] Verify: in-browser (chrome-devtools, scratch vault `/tmp/dw-meta-vault5`: alpha[postgres,cron] / beta[postgres,scheduling] / gamma[cron]) — clicking #postgres opened Connections + expanded "postgres · 1 other" → beta.md; #cron expanded → gamma.md; counts = tag-index count − self; web `lint` + `smoke` green; source files unchanged (read-only); screenshots in `playwright/phase-5-tags-as-edges/` — 2026-06-15
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-15

## Phase 6 — Faceted filtering over any key (M, depends on 1)

Closed 2026-06-15; see `CLOSEOUT-HANDOFF.md`.

The payoff — filter/group-by any property, zero code per key.

- [x] Generalize `frontmatter_field_values` to any key over the merged bag — list-valued (each item one value) with `sources` provenance + `paths`; folds excluded; obsolete `frontmatter_scalar_field` removed; `facet_keys()` lists every key with doc counts — 2026-06-15
- [x] UI exposes any key as a facet/filter; new vault keys appear automatically — `FacetsView` (4th source-column mode "Facets"), `/api/facets` + generalized values endpoint, `useVaultFacets`/`useFacetValues`; key → value (with `SourceBadge`) → documents — 2026-06-15
- [x] Verify: `pytest` (4 new in `test_tags_and_health.py`: keys+counts, list-valued+provenance, sidecar provenance + fold exclusion, two-source dedup) — **426 API tests green**; web `lint` + `smoke` green; in-browser (chrome-devtools, `/tmp/dw-meta-vault6`: frontmatter status/priority + sidecar team/status + path date/slug) — Facets listed all 5 keys; `status`→`draft`(FRONTMATTER, 2)→notes.md+spec.md, `review`(SIDECAR, 1); clicking spec.md opened it; screenshots in `playwright/phase-6-faceted-filtering/`. QA subagent PASS-WITH-NITS → fixed path double-count when a value reaches one doc from two sources — 2026-06-15
- [x] **Closeout:** entry appended to `CLOSEOUT-HANDOFF.md` — 2026-06-15

---

## ✅ All phases complete — 2026-06-15 00:46 PST

Phases 0–6 all closed and verified. The open metadata model (ADR-009) is fully
shipped: open provenance-tagged property bag, sources beyond frontmatter merged
by key, folder-entities, typed lenses + "About this doc", tags-as-edges, and
faceted filtering over any key. Track closed in `MASTER-PLAN.md`, `BACKLOG.md`,
and `_ARCHIVE/tracking/implementation-ledger.md`.
