# Workspace Tabs Strategy

## Current Decision

docs-workbench currently has two workspace pages:

```text
Reader | Compare
```

The next best tabs are:

```text
Reader | Compare | Search | Assets | Ask
```

Links, Overview, and Tables/Data are useful, but should not all become permanent
tabs immediately.

## Product Reason

Reader and Compare are the core workflows. Extra tabs should only exist when
they give a workflow enough room and reduce clutter in the reader.

## Current Repo State

`WorkspacePage` currently supports only:

```ts
export type WorkspacePage = "reader" | "compare";
```

Search, AI chat, image assets, and view-only documents already exist as features
around those pages, but they do not have full workspace surfaces yet.

## Recommended Tabs

| Tab | Purpose | Benefit | Priority |
|---|---|---|---|
| Reader | Read one active document | Main reading flow | Existing |
| Compare | Compare sibling files | Review agent outputs or versions side by side | Existing |
| Search | Search across the vault | Turns the app from file opening into knowledge finding | High |
| Assets | Browse images and view-only files | Makes screenshots, diagrams, PDFs, and office docs easy to inspect | High |
| Ask | Source-grounded AI chat | Gives prompt preview, sessions, memory, stdout/stderr enough room | High |
| Links | Obsidian links/backlinks/unresolved references | Useful for vault hygiene | Medium |
| Overview | Vault summary and scan health | Useful after scanning large folders | Medium |
| Tables/Data | Markdown tables, CSV, XLSX sheets | Useful when docs contain inventories and reports | Conditional |

## Recommended Product Shape

Start with:

```text
Reader | Compare | Search | Assets | Ask
```

Keep Links in the Reader right panel first.

Keep Overview as the scan landing page first.

Add Tables/Data only if table-heavy docs become common.

## Tab Benefits

### Search

Benefits:

- shows results across `.md` and `.txt`
- can add source/type filters
- can show line and heading context
- can open directly into the Reader
- becomes the natural entry point for large vaults

This should be the first new tab because `/api/search` already exists.

### Assets

Benefits:

- image gallery for screenshots and diagrams
- fast lightbox access without hunting through Markdown
- list of PDF, DOCX, XLSX, CSV, and HTML files
- clear distinction between document files and image assets

### Ask

Benefits:

- promotes the current AI drawer into a full workspace
- shows included paths clearly
- gives prompt preview enough room
- shows session history and sidecar memory
- can support Reader, Compare, and future Source Set modes

### Links

Benefits:

- shows outgoing links, backlinks, embeds, and unresolved links
- helps clean up Obsidian-style vaults
- should stay lazy and detection-gated

### Overview

Benefits:

- file counts by type
- sources and scan root summary
- unsupported files summary
- largest files
- docs without headings
- extraction/index status later

### Tables/Data

Benefits:

- central place for Markdown tables
- CSV/XLSX inspection
- copy/export table data
- compare table outputs across source folders

This tab is useful only if table-heavy docs become common.

## Implementation Notes

- Do not overload the Reader with every workflow.
- Keep Compare separate because synchronized scroll and pane geometry need a
  dedicated workspace.
- Keep Ask source-scoped. It should never imply the whole vault is included
  unless the user selected a source set explicitly.
- Make tabs URL-addressable once there are more than two workspace pages.

## Repo Evidence

- `apps/web/src/lib/workbench.ts` currently defines `WorkspacePage` as only
  `reader` or `compare`.
- `apps/api/docs_workbench_api/main.py` already exposes `/api/search`,
  `/api/compare`, `/api/assets`, `/api/files`, and AI endpoints.
- `docs/1-product/ai-docs-reader-docusaurus-prd.md` already names search,
  comparison, agent surfaces, assets, links, and Docusaurus-style navigation as
  product requirements.
