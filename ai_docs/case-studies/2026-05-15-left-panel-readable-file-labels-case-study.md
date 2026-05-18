# Left Panel Readable File Labels Case Study

## Summary

The left document tree now shows readable document titles while preserving raw
file paths as the stable identity for open, compare, search, tabs, deep links,
and file reads.

This was an additive backend contract change plus a focused frontend rendering
change. The backend computes `display_title` and `title_source` during scan and
read. The frontend document tree uses that title as the main label and keeps
the original path visible as muted context.

## Product Context

docs-workbench is a local documentation reader where the file system remains
the source of truth. Many useful notes use machine-friendly names such as:

- `local-rag-docling-rapidocr-strategy.md`
- `2026-05-15-reader-highlight-readability-case-study.md`
- `001-api_json-uiCase.md`

Those names are good for sorting and storage, but they are noisy in the left
panel. The reader needs a more human label without weakening the raw file path
contract that powers the rest of the app.

## Problem

The document tree previously rendered `node.name`, which is the raw filename.
That made the sidebar harder to scan when documents had date prefixes, order
prefixes, hyphenated slugs, underscores, or camelCase names.

The risky part was identity. Search, compare, open tabs, active state, and file
resolution all depend on raw `path` and `name`. A readable sidebar label should
not become a new identifier.

## What Changed

### 1. Add Display Metadata To Scan And Read Results

`apps/api/docs_workbench_api/models.py` now includes:

- `DocumentSummary.display_title`
- `DocumentSummary.title_source`
- `ReadResult.display_title`
- `ReadResult.title_source`

These fields are additive. Existing `path`, `source`, `name`, `extension`,
`renderer`, `headings`, and `pagination` fields remain unchanged.

### 2. Compute Labels At The Backend Scan Boundary

`apps/api/docs_workbench_api/vault.py` now computes the display title in
`document_summary_for`, so scan responses and read responses use the same
metadata.

The title precedence is:

1. frontmatter `sidebar_label`
2. frontmatter `title`
3. frontmatter `pagination_label`
4. first Markdown heading
5. formatted filename stem

The filename fallback strips leading date or order prefixes, replaces hyphens
and underscores with spaces, splits simple camelCase and PascalCase names, and
preserves common acronyms such as `AI`, `API`, `OCR`, `RAG`, `PDF`, `CSV`,
`JSON`, `UI`, and `UX`.

### 3. Keep The Sidebar Readable But Traceable

`apps/web/src/components/DocumentTree.tsx` now renders
`document.display_title` as the main row label.

The muted secondary row still shows renderer type plus the raw path. The button
tooltip also keeps the raw path, so duplicate readable titles can still be
distinguished.

### 4. Preserve Raw Identity Everywhere Else

The tree still uses raw `node.path` as its React key and open target.

The existing compare and search helpers still use raw `document.path` and
`document.name`. `sourceScopedLabel`, compare filename matching, selected file
maps, open-tab state, and file resolution were intentionally left unchanged.

### 5. Regenerate Frontend API Types

`apps/web/src/lib/generated/api-types.ts` was regenerated from the updated
FastAPI OpenAPI schema.

`apps/web/src/App.tsx` now carries `display_title` and `title_source` when a
`ReadResult` is converted back into a `DocumentSummary` for open document tabs.

## Why This Worked

The implementation keeps identity and presentation separate:

- Identity stays in raw `path` and `name`.
- Presentation lives in `display_title`.
- Traceability is preserved through `title_source` and visible raw path context.

Computing the title on the backend also means the UI does not need to duplicate
Markdown frontmatter parsing, heading fallback, or filename cleanup rules.

## Files Changed

- `apps/api/docs_workbench_api/models.py`
  - added display-title metadata fields to scan and read models
- `apps/api/docs_workbench_api/vault.py`
  - added title precedence and filename formatting helpers
  - attaches display metadata during document summary creation
  - returns the same display metadata from `Vault.read`
- `apps/api/tests/test_vault.py`
  - covers sidebar label, title, pagination label, heading, and filename fallback
  - verifies raw `name` and `path` remain unchanged
- `apps/web/src/components/DocumentTree.tsx`
  - renders readable labels in the left document tree
  - keeps renderer and raw path as muted secondary context
- `apps/web/src/App.tsx`
  - preserves display metadata when read results become document-tab summaries
- `apps/web/src/lib/generated/api-types.ts`
  - regenerated API contract types

## Verification

Checks run:

```bash
uv run pytest apps/api/tests/test_vault.py -q
pnpm --dir apps/web build
```

Results:

- `36 passed in 0.31s`
- production web build completed successfully
- Vite still reports the existing large chunk warning for bundled viewer assets

## Current Result

- The current `local-rag-docling-rapidocr-strategy.md` note displays from its
  first heading: `Local RAG, Docling, RapidOCR, LightRAG, And RAG-Anything Strategy`.
- A filename-only fixture named `local-rag-docling-rapidocr-strategy.md`
  falls back to `Local RAG Docling RapidOCR Strategy`.
- The current `2026-05-15-reader-highlight-readability-case-study.md` note
  displays from its first heading: `Reader Highlight Readability Case Study`.
- A file with `sidebar_label:` frontmatter uses that label before all other
  title sources.
- Raw filename and relative path remain available in the sidebar context.
- Compare, search, open-tab identity, deep links, and file reads still use raw
  paths and names.

## Remaining Risks

- Frontmatter scalar parsing is intentionally simple. It supports the current
  single-line title fields, not nested YAML structures.
- Duplicate display titles are expected and allowed. The visible raw path
  context is the current disambiguation strategy.
- Folder labels are still raw folder names. This change applies to document
  rows first.
- Pagination labels still use the existing reader pagination helper, not the
  new `display_title` field.

## Suggested Follow-Up Topics

1. Folder label humanization
   - whether source and folder labels should also strip prefixes and slugs
   - how to keep compare folder names precise

2. Duplicate readable titles
   - when to show filename versus full relative path as secondary text
   - whether duplicate detection should alter the row context

3. Frontend label reuse
   - whether pinned and recent documents should use `display_title`
   - whether open tabs should stay raw filenames or switch to readable labels

4. Richer frontmatter parsing
   - whether to add a real YAML parser
   - whether Docusaurus-specific fields need broader support
