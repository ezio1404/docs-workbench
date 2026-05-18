---
title: Mixed Markdown Flavors And Linking
created: 2026-05-17
status: reference
related:
  - obsidian-vs-docusaurus-format
---

# Mixed Markdown Flavors And Linking

## Short Answer

Yes. A single docs folder can mix normal Markdown, Obsidian-style Markdown,
Docusaurus-style Markdown metadata, text files, and supported view-only
documents.

In docs-workbench, the flavor is detected per file. There is no folder-level
"this folder is Obsidian" or "this folder is Docusaurus" switch.

## Current File Support

Current parser registration is in
`apps/api/docs_workbench_api/file_parsers/__init__.py`.

| File type | Current behavior |
|---|---|
| `.md` | Parsed as Markdown. If Obsidian syntax is detected, the renderer becomes `obsidian`. |
| `.txt` | Parsed as text. |
| `.pdf` | View-only PDF reader. |
| `.docx` | View-only Word reader. |
| `.xlsx` | View-only spreadsheet reader. |
| `.csv` | View-only spreadsheet reader. |
| `.html`, `.htm` | View-only HTML reader. |
| `.mdx` | Not supported yet. Keep MDX deferred until safe rendering exists. |

## Markdown Flavor Detection

The Markdown parser lives in
`apps/api/docs_workbench_api/file_parsers/markdown.py`.

Current behavior:

- YAML frontmatter is split from the body.
- Headings are extracted from unfenced Markdown lines.
- Fenced code blocks are ignored for heading and Obsidian detection.
- A `.md` file becomes `renderer: markdown` when no Obsidian syntax is found.
- A `.md` file becomes `renderer: obsidian` when wikilinks, Obsidian callouts,
  or Obsidian-style tags are detected outside fenced code.

This means these can live side by side:

```text
ai_docs/
|-- product-notes.md
|-- local-vault-note.md
|-- published-doc-page.md
|-- meeting-notes.txt
|-- diagrams/
|   `-- reader-flow.png
`-- references/
    `-- vendor-brief.pdf
```

## Link Resolution

Markdown rendering and link resolution are centralized in
`apps/web/src/lib/markdown/index.ts`.

Supported link patterns:

| Pattern | Behavior |
|---|---|
| Markdown document link | Opens the resolved local document in the reader. |
| Markdown heading link | Opens the document and scrolls to the matching heading. |
| Obsidian wikilink | Rewritten into an internal reader link. |
| Obsidian heading wikilink | Rewritten into an internal reader link with a heading target. |
| Obsidian alias wikilink | Uses the alias as display text, but resolves by the target. |
| Markdown image | Resolves local assets and opens image handling. |
| Obsidian embed | Resolves local assets, or links to a document if the target is a document. |
| External URL | Opens as an external browser link. |
| Missing local target | Renders as an unresolved local reference. |

Example source:

```markdown
# Reader Plan

See the API note:

[API](api.md)

See a heading:

[API endpoints](api.md#Endpoints)

Use an Obsidian-style note link:

[[architecture]]

Use an Obsidian-style heading link:

[[architecture#Runtime Flow]]

Use an alias:

[[architecture|Architecture Notes]]

Embed a local image:

![[assets/flow.png]]
```

## Resolution Order

For local document links, docs-workbench resolves candidates from the active
reader context:

1. Try the target relative to the current file's folder.
2. Try the target from the vault root.
3. If no extension is present, try known document extensions such as `.md`,
   `.txt`, `.pdf`, `.docx`, `.xlsx`, and `.csv`.
4. If the exact path does not match, fall back to filename and filename-without-
   extension matching.

For local assets, docs-workbench uses the same relative-folder and vault-root
candidate pattern against the scanned asset list.

## Docusaurus-Style Metadata

Docusaurus-style frontmatter can be mixed into plain `.md` files. The current
reader uses these fields where supported:

```yaml
---
title: Reader Strategy
sidebar_label: Reader
pagination_prev: supported-file-types
pagination_next: compare-workflow
toc_min_heading_level: 2
toc_max_heading_level: 4
---
```

Current practical split:

- `title`, `sidebar_label`, and `pagination_label` can influence display title.
- `pagination_prev` and `pagination_next` can drive previous/next reader links.
- Obsidian properties such as `aliases` and `tags` can live in the same
  frontmatter block for local-vault authoring.
- MDX and JSX execution are not part of the reader path.

## Current Caveat

Outgoing links are implemented. A clicked internal link can open another reader
document, target a heading, or open a resolved asset.

Backlinks and a full graph view are not currently a first-class indexed feature.
They should be treated as future navigation work, not as existing behavior.

## Recommended Authoring Rule

Use `.md` as the source of truth. Add Obsidian syntax when the file needs local
knowledge-vault behavior. Add Docusaurus-style frontmatter when the file needs
structured reader navigation. Keep MDX out of the folder until the app has a
safe `.mdx` parser and renderer.
