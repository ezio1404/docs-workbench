# Open Metadata Model — Closeouts & Handoffs (single file)

One entry per **completed** phase. This is a single accumulating file — newest
entry at the top, below the template.

When a phase completes (see the closeout rule in `CHECKLIST.md`):

1. Copy the template, fill it in, insert it above older entries.
2. Check the phase's **Closeout** box in `CHECKLIST.md` and tick `MASTER-PLAN.md`.
3. Update the row in `_ARCHIVE/tracking/implementation-ledger.md` and `BACKLOG.md`.
4. For a substantial phase, add a standalone `ai_docs/closeouts/` note and link it.

---

## Entry template

```markdown
## Phase N — <name> · CLOSED <YYYY-MM-DD>

**Summary:** 2–4 sentences: what shipped, in one breath.

**Delivered**
- Key artifacts (files/endpoints) with paths and commit/PR refs.

**Verification**
- What was run (pytest, lint, smoke, browser) and the result. Anything skipped, and why.

**Deviations from plan**
- Where reality diverged from MASTER-PLAN/ADR-009, and why. "None" is fine.

**Handoff — for whoever picks up the next phase**
- State the next phase can rely on (endpoints, invariants now true).
- Known gaps / deferred items, each with where it's tracked.
- Watch-outs discovered during this phase.
```

---

## Phase 6 — Faceted filtering over any key · CLOSED 2026-06-15

**Summary:** The payoff phase — any metadata key is now a facet with zero
per-key code. Generalized `frontmatter_field_values` from a scalar-frontmatter
lookup to the merged property bag (any key, list-valued, with provenance) and
added `facet_keys()`; the web Reader gained a "Facets" source-column mode that
lists every vault key → its values (with source badges) → the documents
carrying each value. New vault keys appear automatically. This closes the
metadata-model track (6 / 6). Standalone note:
`ai_docs/closeouts/2026-06-15-metadata-model-phase-6-faceted-filtering.md`.

**Delivered**
- API — `apps/api/docs_workbench_api/vault.py`: `frontmatter_field_values(field)`
  rewritten to walk `_document_metadata_bag` over every doc (skips folded
  metadata docs; each list item is one value; aggregates `paths` + `sources`);
  new `facet_keys()` → `{key: doc_count}`; obsolete `frontmatter_scalar_field`
  removed (its only caller was the old method).
- API — `models.py`: `FrontmatterValueCount` gained `sources` + `paths`; new
  `FacetKey` / `FacetListResult`. `main.py`: new `GET /api/facets`; the existing
  `GET /api/frontmatter/{field}/values` now returns provenance + paths.
- Web — new `apps/web/src/features/connections/FacetsView.tsx` (key → value →
  docs, reusing `SourceBadge`, now exported from `ReaderAboutPanel.tsx`);
  `useVaultFacets`/`useFacetValues` hooks; `getFacets`/`getFacetValues` +
  `FacetKey`/`FacetListResult`/`Frontmatter*` types in `lib/api.ts`; query keys
  `connections.facets`/`facetValues`; `AppShellSourceColumn.tsx` gains a 4th
  "Facets" rail mode (grid-cols-4, `SlidersHorizontal`, shared tree-gating via
  `isMetadataView`). `api-types.ts` regenerated.
- Tests — 3 new in `apps/api/tests/test_tags_and_health.py`.

**Verification**
- API `pytest`: **426 passed** (was 422; +4). Web `lint` (line-check +
  `tsc --noEmit`) + `smoke` (`vite build`) green. `api-types.ts` regenerated.
- QA subagent: **PASS-WITH-NITS** — caught one edge-case bug (same key+value
  reaching one doc from both its frontmatter and the folder sidecar
  double-counted the path / inflated `count`). Fixed by aggregating `paths`
  into a set in `frontmatter_field_values`; pinned by
  `test_field_values_dedupes_same_value_from_two_sources` (the +1 over the
  original 3 new tests). `facet_keys`/`tag_index` were already set-based.
- In-browser (chrome-devtools, scratch vault `/tmp/dw-meta-vault6`: frontmatter
  `status`/`priority`, sidecar `metadata.md` `team`/`status`, dated folder
  `2026-06-15-launch/` for path `date`/`slug`) — Facets listed all 5 keys with
  doc counts (priority 2, status 2, date 1, slug 1, team 1); `status` expanded
  to `draft` (FRONTMATTER, 2) + `review` (SIDECAR, 1); `draft` listed
  `notes.md` + `spec.md` (both folders); clicking `spec.md` opened it; the
  folded `metadata.md` is excluded as its own doc. Screenshots in
  `apps/web/playwright/phase-6-faceted-filtering/`. Read-only invariant holds.

**Deviations from plan**
- Faceting reads the bag as-is, so a comma-scalar `tags: a, b` (which Layer 1
  conservatively keeps as one text value) is **not** split into separate facet
  values — only true YAML lists are. This is intentional: special-casing tags
  would violate "zero code per key"; the tag-specific splitter still powers the
  Tags rail. Verified list-valued aggregation with proper YAML-list fixtures.
- The values endpoint route name (`/api/frontmatter/{field}/values`) was kept
  for back-compat (existing tests) even though the new keys endpoint is
  `/api/facets`; both are powered by the merged bag.

**Handoff — track complete**
- All 6 phases closed. No follow-on phase. If facet performance matters at
  scale, the bag is rebuilt per-doc inside `facet_keys`/`frontmatter_field_values`
  (full-scan, parse-cached) — a scan-loop cache was deferred since Phase 1.

---

## Phase 5 — Tags as edges in "Connections / Related" · CLOSED 2026-06-15

**Summary:** A tag is now both an attribute and a hyperedge. The Reader's
Connections panel gained a "Shared tags" section: for each tag the active doc
carries, a `shared_tag` edge — "N other docs tagged #x", expandable to those
docs — sits alongside Backlinks and Outgoing links. Each tag chip in "About this
doc" is now a button; clicking it opens the Connections panel and auto-expands +
scrolls to that tag's edge. Web-only — the data was already available
(`/api/tags/{tag}/documents` + the doc's `ReadResult.metadata` bag); no API
change.

**Delivered**
- `apps/web/src/features/connections/useConnectionsData.ts`: new
  `SharedTagConnection` type + `useSharedTagConnections(vaultId, path, tags)` —
  a `useQueries` fan-out over the doc's tags, filtering the self path so each
  edge counts "N *other* docs" and dropping tags that reach no other doc.
- `apps/web/src/features/connections/ConnectionsPanel.tsx`: `SharedTagsSection`
  (expandable per-tag rows reusing `DocumentLinkButton`/`SectionHeading`/
  `compactCount`); new props `documentTags` + `focusTag`. A focus effect (keyed
  on `connections` + `focusTag`, nonce-guarded) expands and scrolls the focused
  edge, re-attempting once a cold-cache query resolves.
- `apps/web/src/components/reader/ReaderAboutPanel.tsx`: `tags`-lens chips render
  as buttons calling `onSelectTag(value)`; `list`-lens chips stay static
  (attributes, not edges).
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx` +
  `ReaderPage.tsx`: thread the optional `onSelectTag` down to `AboutPanel`.
- `apps/web/src/features/workspace/useAppShellController.ts`: `documentTags`
  memo (dedups the `tags` fields of `activeDocument.metadata` across sources,
  case-insensitively, reading `values` then `raw`); `tagFocus` state + a
  `selectTag` handler that bumps a nonce, switches the rail tab to
  `connections`, and opens/persists the rail; wires `documentTags` / `focusTag`
  into `connectionsPanelProps` and `onSelectTag` into the reader props.

**Verification**
- Web `lint` (line-check + `tsc --noEmit`) and `smoke` (`vite build`) — green.
- In-browser (chrome-devtools, scratch vault `/tmp/dw-meta-vault5`:
  `alpha`[postgres,cron] / `beta`[postgres,scheduling] / `gamma`[cron]). Opening
  `alpha`, clicking the **#postgres** chip switched the rail to Connections and
  auto-expanded "postgres · 1 other" → `beta.md`; clicking **#cron** expanded
  "cron · 1 other" → `gamma.md`. Counts match the tag index (postgres=2,
  cron=2 → "1 other" each, self excluded). Backlinks/Outgoing unaffected.
  Screenshots in `apps/web/playwright/phase-5-tags-as-edges/`.
- Source vault files unchanged after viewing (md5 stable) — read-only invariant
  holds.
- QA subagent pass: **APPROVE-WITH-NITS**, both gates green. Nit #1 (scroll
  no-ops if a chip is clicked on a cold cache before the row exists) — **fixed**
  here (focus effect now re-runs on `connections` and scrolls once the row
  resolves, nonce-guarded). Nit #2 (mixed-case duplicate tags produce distinct
  cache keys for the same API result — harmless) — left as-is.

**Deviations from plan**
- "One typed `Connection` shape" is realized as a new `SharedTagConnection`
  type for the new edges; Backlinks and Outgoing links keep their existing
  shapes (refactoring all three into one union was out of scope and would not
  have been surgical). The new edge is cleanly typed end-to-end.
- No API change: the doc's reconciled tags come from the already-loaded
  `ReadResult.metadata` bag (no extra `/api/metadata` fetch), and edge membership
  reuses `GET /api/tags/{tag}/documents` (which already lowercases the tag and,
  since Phase 3, excludes folded `metadata.md` rows).

**Handoff — for Phase 6 (faceted filtering over any key)**
- Rely on: `useSharedTagConnections` (web) and the `documentTags` derivation in
  the controller as the pattern for reading list-valued bag fields with
  case-insensitive dedup — Phase 6's facet UI can mirror it for arbitrary keys.
- Known gap (still open from Phase 3, now Phase 6's): `frontmatter_field_values`
  (`vault.py`) does **not** exclude folded `metadata.md` docs; apply the fold
  when Phase 6 generalizes it to any key.
- Watch-out: `getTagDocuments` lowercases tags server-side but the web query key
  uses the original-case tag string — fine for counts, but if Phase 6 keys facet
  state on tag value, normalize to lowercase to avoid split buckets.

## Phase 4 — Layer 2: lens registry + "About this doc" · CLOSED 2026-06-15

**Summary:** The provenance-tagged bag is now visible in the Reader. A new "About
this doc" panel renders the whole `ReadResult.metadata` bag through a small lens
registry — `title`→header, `tags`→`#`chips, `list`→chips, `date`→formatted
("June 8, 2026"), `url`→link, everything else→generic key/value rendered by its
inferred `type`. Every field badges its `source` (FRONTMATTER / SIDECAR / PATH),
so a key that arrives from frontmatter and from a sidecar `metadata.md` shows
both occurrences honestly. Unknown/arbitrary keys always render — the panel is
schema-free, driven by the bag, not by a key allow-list.

**Delivered**
- `apps/web/src/components/reader/ReaderAboutPanel.tsx` (new): `AboutPanel`,
  `lensFor` (key→`title`/`tags`, then `type`→`date`/`url`/`list`, else
  `generic`), `LensValue`, and `SourceBadge` (sky/violet/amber per source +
  slate fallback for any unexpected source). Title field is promoted to a header;
  the rest render in a semantic `<dl>/<dt>/<dd>`; the raw-frontmatter `<details>`
  is preserved. `<section aria-label="About this doc">`.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx`: renders
  `<AboutPanel fields={document.metadata} frontmatter={document.frontmatter} />`
  in place of the old `<MetadataPanel>`.
- `apps/web/src/lib/api.ts`: `export type MetadataField` (was unexported).
- Deleted `apps/web/src/components/reader/ReaderMetadataPanel.tsx` — the old
  frontmatter-string panel, superseded and no longer referenced anywhere.

**Verification**
- Web `lint` (line-check + `tsc --noEmit`) and `smoke` (`vite build`) — green.
- In-browser (chrome-devtools on a scratch vault `/tmp/dw-meta-vault` with a
  snapshot folder: a doc carrying `title`, `tags`, `status`, `priority` (number),
  `reviewed` (bool), `published` (date), `homepage` (url), `author.name` (nested),
  `weird_custom_key` (arbitrary) + a sibling `metadata.md` (`kind`, `tags`,
  `source_url`, `captured`)). The a11y snapshot confirmed all 15 bag fields
  render with the right lens and the right source badge: title as header, both
  the frontmatter tag-chips (#postgres/#cron/#scheduling) and the sidecar
  tag-chips (#snapshot/#database), date formatted, urls as links, number/bool/
  arbitrary keys as generic rows, and `date`/`slug` carrying the PATH badge.
  Screenshots under `playwright/phase-4-metadata-about-panel/`.
- API-only `pytest` not re-run — no API change in this phase (the bag and
  `/api/metadata` shipped in Phases 1–3; this phase consumes them unchanged).
- QA subagent pass: **APPROVE** (PASS on all four required behaviors, build
  green). One low-severity finding — empty `url`/`date` values rendered an empty
  `<a href="">`/blank span — **fixed**: `LensValue` now guards on a trimmed value
  and falls back to the generic "(empty)" render.
- Source files unchanged after viewing — read-only invariant holds.

**Deviations from plan**
- The panel consumes `document.metadata` (the per-document merged bag already on
  `ReadResult`), not `Vault.entity_metadata(folder)`. For a folder's readable
  docs the merged bag already includes the folder's sidecar + path fields (Phase
  2/3), so the folder-entity's own metadata is present without a separate fetch.
  A dedicated folder-entity view (consuming `entity_metadata` directly) is still
  unbuilt and belongs with folder navigation (Phase 5+).

**Handoff — for Phase 5 / Phase 6**
- Rely on: `AboutPanel` renders the bag and `lensFor` already routes `tags` to a
  chip lens — Phase 5 ("tags as edges") should make each tag chip a link into the
  Connections panel's `shared_tag` edge expansion. The chip element is in
  `LensValue`'s `tags`/`list` branch; give the `tags` lens an `onSelectTag`-style
  hook rather than forking a new component.
- `MetadataField` is now exported from `@/lib/api` for any new consumer.
- Known gap (unchanged from Phase 3): no folder-entity navigation UI yet;
  `entity_metadata` remains wired to tests only.
- Watch-out: the generic lens joins multi-value non-list fields with ", "; if
  Phase 6 faceting needs per-value rendering for arbitrary keys, extend
  `LensValue` rather than pre-joining.

## Phase 3 — Entity model · CLOSED 2026-06-14

**Summary:** The folder is now the entity; `metadata.md` is a facet of it, not a
peer doc. A document is "folded" when it is named `metadata.md` or declares
`kind: metadata` (overridable with `fold: false`); folded docs drop out of the
readable tree, stop being their own tag-index row (their tags still union onto
the folder's sibling docs), and are excluded from the link graph — a wikilink
that lands on a folded doc resolves to the parent folder-entity. The Phase 2
sibling-metadata merge is untouched (it reads `metadata.md` from disk directly).

**Delivered**
- `vault.py`: new `is_metadata_doc(rel_path, frontmatter)` (the fold rule +
  `fold: false` override); `scan_cached` skips folded docs; `tag_index` rewritten
  around a folded set (`Vault._folded_metadata_paths`) so a folded doc is not its
  own tagged document but its `tags` still attach to siblings; `backlink_index`
  excludes folded docs as sources and remaps resolved targets that land on a
  folded doc to the parent folder; new `Vault.entity_metadata(folder_rel_path)`
  returns the merged bag a folder-entity owns (its `metadata.md` frontmatter +
  path date/slug).
- `apps/api/tests/test_metadata.py`: 4 new tests (fold rule + `kind`/`fold:false`
  override; scan folds `metadata.md` out of the tree; folded doc is not its own
  tagged document; `entity_metadata` returns the folder-owned bag).
- `apps/api/tests/test_backlinks.py`: 1 new test (a link to a folded metadata doc
  resolves to the folder-entity, not the folded doc).

**Verification**
- `pytest apps/api/tests/` — **422 passed** (5 new). No `api-types.ts` regen
  (no model shape change). Web `lint`/`smoke` not run — Phase 3 is API-only, no
  UI change.
- The headline "metadata.md not listed as its own doc" is asserted at the API
  (`/api/scan`'s `documents` omits it; the web tree is built from that list).
- Source files unchanged after read — read-only invariant holds.
- QA subagent pass: **PASS-WITH-NITS**, no blockers (nits below).

**Deviations from plan**
- One pre-existing compare test (`test_compare_siblings_keeps_frontmatter_separate`)
  used `metadata.md` as an incidental sibling fixture; since `metadata.md` is now
  folded out of `scan.documents`, its fixture filename was renamed to `notes.md`.
  The test's intent (compare keeps frontmatter separate per pane) is unchanged.
- "Backlinks/connections resolve to the entity" is realized as: folded docs are
  not link sources, and a link *target* that resolves to a folded doc is remapped
  to its parent folder path. There is no folder-navigation UI yet, so the folder
  path is currently just a backlink-index key; the navigable folder-entity view
  lands with Phase 4/5.

**Handoff — for Phase 4 / Phase 5 / Phase 6**
- Rely on: `is_metadata_doc(rel_path, frontmatter)` (the fold predicate, reusable);
  `Vault._folded_metadata_paths(fingerprint)` (set of folded paths);
  `Vault.entity_metadata(folder_rel_path) -> list[MetadataField]` (the
  folder-entity's own merged bag — **tested but not yet wired to an endpoint/UI**;
  Phase 4's "About this doc" panel should consume it for folder-entities).
- Known gap (deferred to Phase 6): `frontmatter_field_values` (`vault.py`) does
  **not** yet exclude folded docs, so `/api/frontmatter/{field}/values` can still
  list a `metadata.md` path. Apply the fold there when Phase 6 generalizes it.
- Edge case (acceptable, watch in Phase 4): a folder whose *only* doc is a folded
  `metadata.md` contributes no tag-index rows (its tags have no sibling to attach
  to) and no tree document — its metadata is reachable only via `entity_metadata`.
- Search is unchanged: the FTS index walks files independently of `scan`, so a
  folded `metadata.md`'s capture text stays full-text searchable (by design).

## Phase 2 — Sources beyond frontmatter · CLOSED 2026-06-14

**Summary:** The metadata bag now reconciles all three sources. A document's
frontmatter, the `tags`/keys from its folder's sibling `metadata.md`
(`source="sidecar"`), and the date/slug encoded in its path (`source="path"`)
merge into one key namespace, each field keeping its own provenance. `tag_index`
unions frontmatter and sidecar tags, so the snapshot "different tags" problem is
gone — a tag from either source resolves to the same tag.

**Delivered**
- `metadata.py`: `build_frontmatter_metadata(frontmatter, source=...)` now takes a
  `source` arg (threaded through `_build_field`/`_regex_fallback`); new
  `build_path_metadata(rel_path)` derives `date` + `slug` from a
  `YYYY-MM-DD-<slug>` filename stem or, failing that, the parent folder name.
- `vault.py`: `SIDECAR_METADATA_NAME = "metadata.md"`; `Vault._sidecar_frontmatter`
  (sibling lookup; a `metadata.md` is never its own sidecar);
  `Vault._document_metadata_bag` (merges frontmatter + sidecar + path), wired into
  both `Vault.read` and `Vault.document_metadata`; `tag_index` rewritten as a
  two-pass union (collect each folder's sidecar `tags`, then union per doc; a
  `set` dedups so counts are accurate).
- `apps/api/tests/test_metadata.py`: 6 new tests (path date/slug derivation +
  stem-precedence + no-prefix; sidecar/path merge with per-field source; a
  `metadata.md` is not its own sidecar; `tag_index` reconciliation).

**Verification**
- `pytest apps/api/tests/` — **417 passed** (6 new). Web `lint` (line-check +
  tsc) and `smoke` (vite build) — green. No `api-types.ts` regen needed
  (`MetadataField` shape unchanged).
- Source files unchanged after read — read-only invariant holds.
- QA subagent pass: PASS-WITH-NITS, no blockers (nits: path date regex accepts
  calendar-invalid dates — render hint only, slug split still correct).
- Skipped: in-browser verification (no UI in this phase; metadata.md fold lands
  in Phase 3, "About" panel in Phase 4).

**Deviations from plan**
- "Merge by normalized key" is realized by concatenating the three source bags
  into one list that shares the `tags` key (each field keeps its own `source`),
  rather than forcing keys to lowercase — this preserves Phase 1 case behavior
  and matches "each occurrence keeping its source". Tag-value normalization
  stays in `tag_index` (`tag.lower()`), as before.

**Handoff — for Phase 3 / Phase 4**
- Rely on: `Vault._document_metadata_bag(rel_path, parsed)` returns the merged,
  provenance-tagged bag; `Vault.read`/`document_metadata`/`GET /api/metadata` all
  expose it. `build_path_metadata(rel_path)` and `_sidecar_frontmatter(rel_path)`
  are reusable.
- Phase 3 watch-out: `metadata.md` is **still listed as a peer doc** in the tree
  and is still its own row in `tag_index` (it unions its own folder's tags, which
  equal its frontmatter — deduped, no double-count). Folding it out of the
  readable tree and onto a folder-entity is Phase 3's job.
- Known nit (deferred): `_PATH_DATE_SLUG_RE` / `_DATE_RE` validate shape only, so
  a calendar-invalid date like `2026-13-99` is typed `date`. Low impact; revisit
  if a real date lens needs strict parsing (Phase 4).

## Phase 1 — Layer 1: open property bag (API) · CLOSED 2026-06-14

**Summary:** The schema-free metadata bag is live on the API. Every frontmatter
key — known or not — is parsed into `MetadataField` with an inferred render type
and a `source`, exposed on `ReadResult.metadata` and a new `GET /api/metadata`.
Unknown keys are now first-class instead of dropped.

**Delivered**
- New `apps/api/docs_workbench_api/metadata.py`: `build_frontmatter_metadata`
  (YAML parse + nested-key flatten to dotted paths; inline/block lists →
  `type="list"`; regex fallback to `frontmatter_scalars` on invalid YAML);
  `infer_scalar_type` / `infer_string_type` (date/url/number/bool/text by shape).
- `models.py`: `MetadataField {key, values, type, source, raw}`, `MetadataResult`;
  `ReadResult.metadata`.
- `vault.py`: `Vault.read` populates the bag; new `Vault.document_metadata`.
- `main.py`: `GET /api/metadata` → `MetadataResult`.
- `apps/api/pyproject.toml`: `pyyaml>=5.4` declared.
- `apps/web/src/lib/generated/api-types.ts` regenerated.
- `apps/api/tests/test_metadata.py` (11 tests).

**Verification**
- `pytest apps/api/tests/` — **411 passed** (11 new): unknown keys preserved,
  every type inferred, `raw` round-trips, order preserved, nested flatten,
  malformed-YAML fallback, `/api/metadata` + `ReadResult` integration.
- Web `lint` (line-check + tsc) and `smoke` (vite build) — green.
- Source files unchanged after read — read-only invariant holds.
- Skipped: in-browser verification (no UI in this phase; lands in Phase 4).

**Deviations from plan**
- Builder named `build_frontmatter_metadata` (free function in `metadata.py`),
  not a `document_metadata(parsed)` method as the plan sketched — keeps Layer 1
  pure and import-cycle-free (lazy import of `frontmatter_scalars` in the
  fallback only).
- Scan-loop hot-path caching deferred: the bag is built only on `read` /
  `/api/metadata`, not in the scan/index loop, so no hot-path cost yet. Revisit
  in Phase 2/6 if faceting reads it per-doc at scale.

**Handoff — for Phase 2**
- Rely on: `build_frontmatter_metadata(frontmatter) -> list[MetadataField]` and
  `infer_string_type(text)` (reuse for plain-text path/sidecar values).
- `_build_field(key, value, source=...)` already takes a `source` arg — Phase 2
  passes `"sidecar"` / `"path"` and merges by normalized key.
- Watch-out: `MetadataField.key` is currently the literal (case-preserved) key;
  the cross-source **merge by normalized key** is Phase 2's job, not done here.
- `tag_index` (`vault.py:895`) still reads only the `tags:` frontmatter key —
  Phase 2 repoints it at the merged bag.

## Phase 0 — Product decision on paper · CLOSED 2026-06-14

**Summary:** Ratified the open-metadata design on paper before code, per the
CPO-first rule. Two-layer model (open provenance-tagged property bag + typed
lenses), folder-entities, tags-as-dual, read-only invariant.

**Delivered**
- ADR-009 `docs/2-architecture/adr/009-open-metadata-model-typed-lenses.md`.
- PRD `docs/1-product/prd.md`: Must-Have + 2 Should-Haves.
- Acceptance criteria: "Feature Criteria — Open Metadata Model (ADR-009)".
- `MASTER-PLAN.md` (6-phase plan), ledger row, `BACKLOG.md` track.

**Verification**
- N/A (paper phase). Owner ratified the recommended defaults: both endpoint
  forms; fold on either signal with override; conservative inference; YAML with
  regex fast-path.

**Deviations from plan**
- None.

**Handoff — for Phase 1**
- Build Layer 1 in the API; expose on `ReadResult` **and** `/api/metadata`
  (owner ratified both). Keep Reader read-only.
