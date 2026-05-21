# Supported File Types Strategy

## Current Decision

docs-workbench should support a small set of file types well before expanding
to every possible document format.

The best baseline is:

- First-class readable and searchable: `.md`, Obsidian-style `.md`, `.txt`
- View-only previews: `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`
- Referenced image assets: `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`,
  `.avif`
- Referenced stylesheet assets for HTML previews: `.css`

## Product Reason

The app is a local documentation reader, not a general file manager. Supported
types should help the user read, search, compare, ask, and cite project
knowledge.

The file support policy should prioritize:

- readable long-form docs
- generated AI review files
- local notes
- source-backed screenshots and diagrams
- common office exports
- safe browser-side previewing

## Current Repo State

The backend parser registry currently supports:

| Type | Renderer | Behavior |
|---|---|---|
| `.md` | `markdown` or `obsidian` | Parsed as text, headings extracted, frontmatter separated |
| `.txt` | `text` | Parsed as plain text |
| `.pdf` | `pdf` | Metadata-only backend parser, opened through view-only frontend |
| `.docx` | `docx` | Metadata-only backend parser, opened through view-only frontend |
| `.xlsx` | `spreadsheet` | Metadata-only backend parser, opened through view-only frontend |
| `.csv` | `spreadsheet` | Metadata-only backend parser, opened through view-only frontend |
| `.html`, `.htm` | `html` | Metadata-only backend parser, opened through sandboxed view-only frontend |

Images and CSS are scanned as assets, not documents.

## Recommended Support Levels

### Tier 1: Core Reader Formats

These should be reliable before adding more formats:

- `.md`
- Obsidian-style `.md`
- `.txt`

Benefits:

- Works with project docs and generated agent outputs.
- Supports search, compare, and AI context directly.
- Gives line and heading context for citations.
- Keeps the local reader fast.

### Tier 2: View-Only Business Formats

These should appear in the tree and open safely:

- `.pdf`
- `.docx`
- `.xlsx`
- `.csv`
- `.html`
- `.htm`

Benefits:

- Lets the app inspect common project attachments.
- Avoids forcing all content through Markdown.
- Keeps source bytes intact.
- Provides a future extraction target for Docling and OCR.

### Tier 3: Local Assets

These should be served only when they are inside the active vault:

- `.png`
- `.jpg`
- `.jpeg`
- `.webp`
- `.gif`
- `.svg`
- `.avif`
- `.css`

Benefits:

- Supports screenshots and diagrams.
- Enables Obsidian image embeds.
- Feeds the image lightbox workflow.
- Sets up OCR extraction later.

## Deferred Formats

| Format | Decision | Reason |
|---|---|---|
| `.doc` | Defer | Legacy format, conversion dependency required |
| `.xls` | Defer | Legacy format, conversion dependency required |
| `.ppt` | Defer | Not central to docs reading |
| `.pptx` | Defer | Useful later, but not MVP |
| `.mdx` | Add later | Useful for Docusaurus compatibility, but JSX must not execute |
| source code files | Add behind code mode | Useful later, but can pollute docs navigation |
| audio/video | Defer | Requires transcription and a different source model |

## Next Additions

### 1. `.mdx`

Add only as safe Markdown-like rendering. Do not execute JSX.

### 2. Code View Mode

Support selected source files only when the user enables a source/code view.
Do not mix code files into the normal docs tree by default.

### 3. Extracted Text For View-Only Files

Use sidecar extraction instead of replacing the view-only behavior:

```text
.airead/cache/reports/brief.pdf.extracted.md
.airead/cache/reports/brief.pdf.tables.json
.airead/cache/screenshots/app.png.ocr.md
```

## Repo Evidence

- `apps/api/docs_workbench_api/file_parsers/__init__.py` defines the current
  parser registry and separates text-capable formats from view-only formats.
- `docs/2-architecture/system-design.md` says PDF, DOCX, XLSX, CSV, HTML, and
  HTM use metadata-only backend parsers and browser-side view-only rendering.
- `docs/1-product/ai-docs-reader-docusaurus-prd.md` defines the MVP supported
  reader files as `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`,
  and `.htm`.
