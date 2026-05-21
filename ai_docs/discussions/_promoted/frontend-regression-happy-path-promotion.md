# Frontend Regression Happy Path Promotion

Date: 2026-05-21 (Asia/Manila)
Status: Promoted
Area: Process
Touches: Frontend, QA, Documentation
Promoted: `docs/4-qa/frontend-regression-happy-paths.md`

## Purpose

Capture the discussion decision that Docs Workbench needs a stable happy-path
regression catalog before adding more frontend features or updates. The promoted
artifact is the QA source of truth, not this discussion note.

## Decision

The frontend happy paths should be tracked as stable scenario IDs that can be
used in three ways:

- manual regression checklists before and after frontend changes,
- Playwright automation backlog items,
- acceptance evidence when new Reader, Search, Compare, Ask, marks, routing, or
  view-only features are added.

The promoted QA artifact is:

- [`docs/4-qa/frontend-regression-happy-paths.md`](../../../docs/4-qa/frontend-regression-happy-paths.md)

The test-plan entry point is:

- [`docs/4-qa/test-plan.md`](../../../docs/4-qa/test-plan.md)

## Product Framing

User: the local project owner and agents shipping Docs Workbench changes.

Problem: frontend features are broad and interconnected. Reader actions hand off
to Search, Compare, and Ask; annotations and bookmarks depend on selected text;
view-only files must remain excluded from text-context features; routing and
cache changes can regress visible user flows.

Value: new features can be added with a known happy-path safety net instead of
re-deriving expected behavior from code each session.

Success signal: before calling a frontend feature complete, the relevant
`FR-HP-*` group from the QA catalog has either passed manually, passed in
Playwright, or has documented skipped scenarios with reasons.

## Promoted Scope

The promoted catalog currently covers:

- Core Smoke: launch, scan, saved folders, tabs, folder open, theme.
- Reader: Markdown, Obsidian Markdown, text, outline, pagination, handoffs,
  pins, recents, image lightbox.
- Marks: annotation and bookmark create/open/update/delete happy paths.
- Search: vault/folder/document/saved-set scopes, filters, paging,
  search-to-reader, and selected-text handoff.
- Compare: same-filename sibling selection, side-by-side, headings, diff,
  tables, sync scroll, export.
- Ask: reader and compare context, selection prompts, preview, local agent run,
  sessions, memory.
- View Only: PDF, DOCX, XLSX, CSV, HTML, HTML-to-doc link, and exclusion checks.
- Persistence and commands: direct routes, compact URL state, changed-file
  refresh, Reader side-panel state, source column, command palette.

## Boundaries

This promotion does not add executable Playwright tests yet. It promotes the
scenario catalog as the source of truth for what should be automated next.

Negative paths, security abuse cases, path traversal, unavailable local agents,
broken files, empty vaults, and performance thresholds stay outside the happy
path catalog.

## Next Action

Create a Playwright fixture for the catalog and automate the Core Smoke group
first.

