# Read-Only Document Type Support Filter

## Status

Applied support policy.

This note filters a broad document-type inventory into a practical support plan
for docs-workbench. The default assumption is that most non-Markdown formats are
read-only.

## Product Rule

Support fewer formats, but support them honestly.

docs-workbench should not become a general file manager, office editor, browser,
media player, or database workbench. It should help users inspect, read,
compare, cite, and ask questions over project knowledge.

The strongest default policy is:

- First-class text formats can participate in reader features.
- Most business and exported formats should be view-only.
- Source assets should be referenced, not turned into top-level documents.
- OCR and extraction artifacts should stay machine-readable and traceable.
- Editing source documents is out of scope.

## Current Repo Baseline

The current supported reader formats are:

| Support Level | Types | Current Behavior |
|---|---|---|
| First-class text | `.md`, `.txt` | Parsed, readable, searchable, comparable, AI-context eligible |
| Obsidian Markdown | `.md` with Obsidian syntax | Parsed as Markdown with Obsidian-aware links/assets |
| View-only | `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm` | Metadata-only backend parser, browser-side viewer |
| Referenced assets | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`, `.css` | Served only as vault-local assets, not documents |

Current repo evidence:

- `apps/api/docs_workbench_api/file_parsers/__init__.py` separates text-capable
  renderers from view-only renderers.
- `apps/api/docs_workbench_api/vault.py` keeps image and CSS formats in
  `ASSET_EXTENSIONS`.
- `apps/api/docs_workbench_api/ai_context.py` rejects view-only files for AI
  context.
- `apps/api/docs_workbench_api/annotations.py` limits annotations to Markdown
  and text files.

## Filtered Support Tiers

### Tier 1: First-Class Reader Formats

These should remain the core of the product.

| Type | Extensions | Support |
|---|---|---|
| Markdown | `.md`, `.markdown` | Full reader support |
| Obsidian Markdown | `.md` | Full reader support with Obsidian detection |
| Plain text | `.txt` | Full reader support without Markdown behavior |

Allowed capabilities:

- reader rendering
- search
- compare
- annotations and bookmarks
- AI context
- future citations

Reason: these are the best formats for local project docs, AI notes, review
files, lightweight knowledge bases, and durable handoffs.

### Tier 2: Read-Only Document Viewers

These should open safely but not participate in deeper reader features at first.

| Type | Extensions | Recommended Support |
|---|---|---|
| PDF | `.pdf` | View-only |
| Word document | `.docx` | View-only |
| Spreadsheet | `.xlsx`, `.csv` | View-only |
| HTML page | `.html`, `.htm` | View-only, sandboxed |
| Presentation | `.pptx`, `.odp`, exported `.pdf` | View-only later |
| OpenDocument text | `.odt` | View-only later |
| OpenDocument spreadsheet | `.ods` | View-only later |
| Rich text | `.rtf` | View-only or text extraction later |
| TSV | `.tsv` | Spreadsheet-like view-only or text table later |

Default blocked capabilities:

- no editing
- no compare
- no annotations
- no AI context
- no search, unless an extracted-text sidecar exists

Reason: these files are common in business, research, and documentation, but
they are not good primary text sources until extraction exists.

### Tier 3: Assets And Visual Evidence

These should be available as referenced assets and lightbox/preview material,
not as normal reader documents.

| Type | Extensions | Recommended Support |
|---|---|---|
| Common images | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif` | Vault-local assets |
| Scanned images | `.tif`, `.tiff`, `.heic` | OCR/extraction candidate later |
| Diagrams | `.drawio`, `.mmd`, `.puml`, `.plantuml`, `.excalidraw` | View-only or source preview later |
| Design files | `.fig`, `.sketch`, `.xd`, `.psd`, `.ai` | Defer |

Reason: screenshots, diagrams, and scanned documents matter, but their product
role is evidence. They should connect to Markdown notes, OCR artifacts, and
lightbox views.

### Tier 4: Structured And Machine-Readable Files

These should be visible only through a deliberate code/data mode or extraction
workflow, not mixed into the normal docs tree by default.

| Type | Extensions | Recommended Support |
|---|---|---|
| JSON | `.json` | Code/data view later |
| JSONL | `.jsonl`, `.ndjson` | Code/data view later |
| YAML | `.yml`, `.yaml` | Code/data view later |
| TOML | `.toml` | Code/data view later |
| XML | `.xml` | Code/data view later |
| SQL | `.sql` | Code/data view later |
| SQLite | `.sqlite`, `.db` | Defer or metadata-only |
| Analytics formats | `.parquet`, `.feather`, `.avro`, `.orc` | Defer |

Reason: these files are useful, but showing every config, lock file, and data
dump in the docs tree would create noise. They belong in an explicit source/data
mode.

### Tier 5: Research And Publishing Formats

These are valuable, but should not all be first-class in the first pass.

| Type | Extensions | Recommended Support |
|---|---|---|
| Bibliography | `.bib`, `.ris` | Text/code view later |
| LaTeX | `.tex` | Text/code view later |
| Quarto | `.qmd` | Markdown-like support later |
| R Markdown | `.Rmd` | Markdown-like support later |
| Jupyter Notebook | `.ipynb` | Notebook view or extracted Markdown later |
| EPUB | `.epub` | View-only later |

Reason: these are strong research formats, but each needs a specific parser or
viewer to avoid poor rendering.

### Tier 6: OCR And Document AI Artifacts

These are important for the broader OCR workflow and should be treated as
artifacts, not random files.

| Artifact | Extensions | Recommended Support |
|---|---|---|
| Original upload | `.jpg`, `.png`, `.pdf`, `.tif`, `.tiff` | Asset or view-only |
| OCR text | `.txt` | First-class text |
| OCR layout | `.json` | Artifact/data view later |
| hOCR | `.hocr`, `.html` | Sandboxed/view-only or extraction view |
| ALTO XML | `.xml` | Artifact/data view later |
| Extraction result | `.json` | Artifact/data view later |
| Validation report | `.md`, `.csv` | Markdown or spreadsheet view |
| Final export | `.csv`, `.xlsx`, `.pdf` | View-only |

Recommended philosophy:

```text
original file
-> extracted machine-readable artifacts
-> human-reviewable Markdown report
-> final export
```

Reason: this keeps auditability. The user can inspect the original, the machine
output, and the human-readable review without losing provenance.

## Explicitly Deferred Formats

These should not be added until there is a clear product reason:

| Group | Examples | Reason |
|---|---|---|
| Legacy Office | `.doc`, `.xls`, `.ppt` | Conversion dependencies and edge cases |
| Apple/iCloud formats | `.pages`, `.numbers`, `.key` | Platform-specific and poor local parser support |
| Cloud-native docs | Google Docs, Sheets, Slides, Notion cloud | Requires account/API/export workflow |
| Email archives | `.eml`, `.msg`, `.mbox` | Different navigation and privacy model |
| Audio/video | `.mp3`, `.wav`, `.mp4`, `.mov`, `.mkv` | Requires transcription and media UX |
| Archives | `.zip`, `.rar`, `.7z`, `.tar.gz` | Needs unpacking, trust, and nested scan policy |
| Raw design files | `.fig`, `.psd`, `.ai`, `.indd` | Specialized proprietary formats |

## Recommended Near-Term Roadmap

### Phase 1: Keep Core Stable

Keep `.md`, Obsidian `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`,
`.htm`, and image/CSS assets as the reliable baseline.

### Phase 2: Safe HTML Preview

Applied: `.html` and `.htm` are sandboxed view-only documents. CSS is allowed
only as vault-local preview support, not as a first-class reader feature.

### Phase 3: Add Code/Data Mode

Add an explicit mode for `.json`, `.yaml`, `.toml`, `.xml`, `.sql`, `.bib`,
`.tex`, and source files. This should be opt-in so normal docs navigation stays
clean.

### Phase 4: Add Extracted Text Sidecars

For view-only files, add sidecar extraction instead of making the viewer do
everything:

```text
.airead/cache/reports/brief.pdf.extracted.md
.airead/cache/reports/brief.pdf.tables.json
.airead/cache/screenshots/receipt.png.ocr.md
```

Once sidecars exist, search and AI context can use the extracted Markdown while
the original file remains view-only.

## Final Filter

Best immediate support set:

| Category | Formats |
|---|---|
| First-class | `.md`, Obsidian `.md`, `.txt` |
| Read-only now | `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm` |
| Read-only next | `.pptx`, `.odt`, `.ods`, `.rtf`, `.tsv` |
| Asset support | `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.svg`, `.avif`, `.css` |
| Future code/data mode | `.json`, `.jsonl`, `.yaml`, `.toml`, `.xml`, `.sql`, `.bib`, `.tex` |
| Future extraction | scanned images, PDFs, hOCR, ALTO XML, OCR JSON |

Everything else should be deferred until there is a concrete workflow.
