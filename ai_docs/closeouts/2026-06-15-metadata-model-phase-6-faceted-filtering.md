# Open Metadata Model — Phase 6: Faceted Filtering Over Any Key (closeout)

**Date:** 2026-06-15
**Track:** `_ONGOING/metadata-model/` (ADR-009) — **final phase; track complete 6 / 6**
**Type:** feature (API + web)

## What shipped

The payoff of the open metadata model: every metadata key in the merged
property bag is now a **facet** — filter/group-by any property with zero code
per key. New vault keys appear automatically.

### API
- `Vault.frontmatter_field_values(field)` rewritten from a scalar-frontmatter
  lookup (`frontmatter_scalar_field`) to a walk over `_document_metadata_bag`
  for every document: any key, list-valued (each list item is one value),
  aggregated with `paths` and a `sources` provenance set. Folded `metadata.md`
  docs are skipped — their keys still surface on the sibling docs that merge
  them as `sidecar` provenance.
- New `Vault.facet_keys()` → `{key: document_count}` over the same bag.
- Removed the now-orphaned module-level `frontmatter_scalar_field`.
- `models.py`: `FrontmatterValueCount` gained `sources` + `paths`; new
  `FacetKey` / `FacetListResult`.
- `main.py`: new `GET /api/facets`; the existing
  `GET /api/frontmatter/{field}/values` now returns provenance + paths.

### Web
- `features/connections/FacetsView.tsx` — three levels: key → value (with a
  `SourceBadge`) → the documents carrying that value. `SourceBadge` is now
  exported from `ReaderAboutPanel.tsx` and reused.
- `useVaultFacets` / `useFacetValues` hooks (`useConnectionsData.ts`);
  `getFacets` / `getFacetValues` + `FacetKey`/`FacetListResult`/`Frontmatter*`
  types (`lib/api.ts`); `connections.facets` / `facetValues` query keys.
- `AppShellSourceColumn.tsx` gains a 4th source-column mode, **Facets**
  (grid-cols-4, `SlidersHorizontal` icon). Tags and Facets share tree-gating
  via a new `isMetadataView` bool. `api-types.ts` regenerated.

## Verification

- API `pytest`: **426 passed** (was 422; +4 in `test_tags_and_health.py` —
  keys + doc counts, list-valued aggregation + provenance, sidecar provenance +
  fold exclusion, and two-source dedup).
- QA subagent: **PASS-WITH-NITS** — caught one edge-case bug: when the same
  key+value reached a single doc from both its own frontmatter and the folder
  `metadata.md` sidecar, the path was appended twice, inflating `count` and
  duplicating the Facets row. Fixed by aggregating `paths` into a set in
  `frontmatter_field_values` (pinned by
  `test_field_values_dedupes_same_value_from_two_sources`).
  `facet_keys`/`tag_index` were already set-based and unaffected.
- Web `lint` (line-check + `tsc --noEmit`) + `smoke` (`vite build`) green.
- In-browser (chrome-devtools, scratch vault `/tmp/dw-meta-vault6`: frontmatter
  `status`/`priority`, sidecar `metadata.md` `team`/`status`, dated folder
  `2026-06-15-launch/` for path `date`/`slug`): Facets listed all 5 keys with
  doc counts; `status` → `draft` (FRONTMATTER, 2) → `notes.md` + `spec.md`
  (across both folders) + `review` (SIDECAR, 1); clicking `spec.md` opened it;
  folded `metadata.md` excluded as its own doc. Screenshots in
  `apps/web/playwright/phase-6-faceted-filtering/`. Read-only invariant holds.

## Decisions / deviations

- **Faceting reads the bag as-is.** A comma-scalar `tags: a, b` is kept by
  Layer 1 as one text value, so it is *not* split into separate facet values —
  only true YAML lists are. Special-casing `tags` would violate "zero code per
  key"; the tag-specific splitter still powers the Tags rail. List-valued
  aggregation was verified with proper YAML-list fixtures.
- The values endpoint route (`/api/frontmatter/{field}/values`) was kept for
  back-compat; the new keys endpoint is `/api/facets`. Both read the merged bag.

## Track status

All 6 phases of the open metadata model are closed and verified. No follow-on
phase. Open performance lever (deferred since Phase 1): the bag is rebuilt
per-doc inside `facet_keys` / `frontmatter_field_values` (full-scan,
parse-cached); a scan-loop bag cache would help if faceting is read at scale.
