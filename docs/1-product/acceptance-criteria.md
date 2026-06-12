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

# Feature Criteria — Editor Workspace (Markdown editing, ADR-005)

A separate read/write split: the Reader never edits; the Editor never opens
view-only formats.

- [ ] Opening a `.md`/text file from the tree, search, or command palette
  defaults to the Reader (read-only), exactly as today.
- [ ] The Editor workspace is reachable only via explicit "Edit in Workbench"
  actions: reader tab menu, document tree context menu, command palette.
- [ ] Only Markdown/text files can be opened in the Editor; office-format
  tabs (PDF/DOCX/XLSX/CSV/HTML) never show an edit affordance, and the API
  rejects writes to those extensions.
- [ ] Saving in the Editor (`Mod+S`) is reflected in an already-open Reader
  tab for the same file and in Search results without an app restart or
  full rescan.
- [ ] Saving over a file that changed on disk since it was opened prompts a
  conflict dialog (reload theirs / overwrite / cancel); no silent overwrite.
- [ ] Closing a dirty Editor tab warns before discarding changes.
- [ ] Annotations whose anchors no longer match after an edit are flagged as
  stale, never silently deleted.
- [ ] With the Editor feature flag off, the app behaves byte-for-byte like
  the read-only product (no editor routes, actions, or shortcuts).
