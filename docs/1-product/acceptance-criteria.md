# Acceptance Criteria — Definition of Done

A feature is **done** when ALL of the following are true:

## Code
- [ ] Feature works as described in the user story
- [ ] Code follows project coding standards (`docs/3-dev/coding-standards.md`)
- [ ] No hardcoded secrets or env values
- [ ] PR has been reviewed (even if solo — self-review counts)

## Tests
- [ ] Unit tests written and passing
- [ ] Integration tests written and passing (if applicable)
- [ ] E2E test covers the happy path (Playwright)
- [ ] Security checks run and no new critical findings

## Documentation
- [ ] `setup-guide.md` updated if setup changed
- [ ] API contract updated if endpoint changed (`docs/2-architecture/api-contracts.md`)
- [ ] Data model updated if schema changed

## CI/CD
- [ ] All GitHub Actions workflows passing
- [ ] No regressions in existing tests

## Deployment
- [ ] Works on local environment
- [ ] Works on staging (if stg environment exists)

---

# Feature Criteria — Unified Document Workspace (in-place Markdown editing, ADR-010)

One surface reads and edits: opening a `.md`/text file lands in a CodeMirror
editor with an Editor / Split / Preview toggle; office formats stay view-only.
(Supersedes the separate read-only-Reader split of ADR-005.)

- [ ] Opening a `.md`/text file from the tree, search, or command palette lands
  in the unified workspace in **Editor** mode by default (no separate
  "Edit in Workbench" hop).
- [ ] A user setting chooses the default mode (Editor / Split / Preview); a
  tab's last-used mode persists and wins over the default once the tab is
  touched.
- [ ] Office-format tabs (PDF/DOCX/XLSX/CSV/HTML) show no Editor/Split toggle and
  no edit surface — view-only Preview only; the API rejects writes to those
  extensions.
- [ ] Split shows the live edited content beside the source as you type; Preview
  is the rendered Reader surface (where annotations/outline anchor) and reflects
  saved content, refreshing on save. Split's live preview reuses the one shared
  markdown renderer.
- [ ] Saving (`Mod+S`) refreshes the rendered Preview for the same file and
  Search results without an app restart or full rescan.
- [ ] Saving over a file that changed on disk since it was opened prompts a
  conflict dialog (reload theirs / overwrite / cancel); no silent overwrite.
- [ ] Closing a dirty tab warns before discarding changes.
- [ ] Annotation/bookmark anchors that no longer match are re-validated and
  flagged stale **on save**, never silently deleted.

---

# Feature Criteria — Theming & Visual Parity (ADR-007, ADR-008)

A structured theme system replaces the binary dark flag; nothing about the
read-only product semantics or view-only formats changes.

- [x] Reading measure stays readable (~70–90ch, centered, no horizontal
  dead-zone or overflow) at 1280px, 2560px, and 3840px — verified in-browser
  (`playwright/phase-1-layout/`).
- [x] Theme choice persists per device (own localStorage key, not the per-vault
  snapshot) and survives a reload and a vault switch.
- [ ] A theme picker in Settings → Appearance offers Family (GitHub, Warm),
  Mode (Light/Dark/Auto, where Auto follows `prefers-color-scheme`), and Variant
  (e.g. Dark / Dark-Dimmed); the choice applies instantly.
- [ ] Every surface (sidebar, panels, reader, popovers, lightbox, editor) reads
  correctly in each variant — no `.dark`-only assumptions left broken.
- [ ] Code blocks are syntax-highlighted in the Reader and Editor and recolour
  with the active theme; the existing Fold/Copy controls still work.
- [ ] Office / view-only formats (PDF/DOCX/XLSX/CSV/HTML) are visually
  unaffected by the theme change.

---

# Feature Criteria — Open Metadata Model (ADR-009)

Metadata is read-only: the Reader never writes back into source files. Unknown
keys are first-class, not dropped.

- [ ] A document with arbitrary, undeclared frontmatter keys (e.g.
  `client: acme`, `reading_difficulty: hard`) shows every key in an "About this
  doc" panel, each rendered by its inferred type (text/list/date/url/bool/number)
  — no key is hidden for lacking a hardcoded handler.
- [ ] The same tag declared in a doc's frontmatter and in a sibling
  `metadata.md` resolves to one tag in the namespace; each occurrence still
  reports its `source` (frontmatter | sidecar | path).
- [ ] A snapshot folder's `metadata.md` (or a doc with `kind: metadata`) folds
  into the folder-entity's properties and is not listed as a separate readable
  document in the tree.
- [ ] Tags appear in both surfaces: as chips in "About this doc" and as
  traversable "N other docs tagged #x" edges in "Connections / Related"; the
  chip links to its edge expansion.
- [ ] Any metadata key can be used as a facet/filter, generalizing today's
  tag and single-field browsing, without code added per key.
- [ ] Source files are byte-for-byte unchanged after viewing/filtering metadata
  (no write-back); type inference never corrupts the displayed `raw` value.
