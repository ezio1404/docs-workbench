---
title: Obsidian Markdown vs Docusaurus Format
created: 2026-05-15
status: strategy
---

# Obsidian Markdown vs Docusaurus Format

## Short Decision

For docs-workbench, Obsidian-style Markdown and Docusaurus-style docs solve
different problems.

- Obsidian Markdown is the better local note and knowledge-vault format.
- Docusaurus format is the better publishable documentation-site format.
- docs-workbench should keep Obsidian-style `.md` as a first-class local reader
  format, borrow Docusaurus-style navigation and layout, and defer `.mdx` until
  it can be rendered safely without executing JSX.
- The best combined path is a local docs vault with a Docusaurus-like shell:
  Markdown remains the source of truth, Obsidian syntax powers local knowledge
  links, and Docusaurus-compatible metadata powers structured reading.

## How This Relates To The Exported Documentation Website List

The exported comparison groups documentation tools into useful buckets:

| Bucket | Examples | Relevance to docs-workbench |
|---|---|---|
| Open-source docs portals | Docusaurus, Nextra, Fumadocs, VitePress, Starlight | Useful UI and navigation references |
| Hosted docs platforms | Mintlify, GitBook, ReadMe, Redocly | Useful product references, but not local-first |
| API docs | Scalar, Swagger UI, Redoc, OpenAPI | Useful later for API reference viewing |
| Component docs | Storybook | Useful for UI component documentation, not the main reader |
| Article/community platforms | Forem, Hashnode, Ghost | Not a fit for local project docs review |
| Content formats | Markdown, MDX, OpenAPI, JSDoc, TypeDoc | Directly relevant to parser and renderer support |

The important split is not "which docs website is best." The important split is
the file and workflow model:

- Obsidian is a local vault model over Markdown files.
- Docusaurus is a website build model over Markdown, MDX, frontmatter, sidebar
  config, routes, and static assets.

## Format Difference

| Area | Obsidian Markdown | Docusaurus Format |
|---|---|---|
| Primary purpose | Local notes, knowledge graph, personal/project vault | Published documentation website |
| Typical files | `.md` | `.md`, `.mdx`, `sidebars.js`, `docusaurus.config.js` |
| Core mental model | Notes linked to other notes in a vault | Pages arranged into a docs site |
| Navigation source | Links, backlinks, folders, tags, graph | Sidebar config, filesystem docs tree, route IDs |
| Link style | Wikilinks, Markdown links, headings, blocks, embeds | Markdown links, route-aware doc links, generated heading anchors |
| Metadata | YAML properties/frontmatter, aliases, tags | YAML frontmatter for title, slug, sidebar label, pagination, TOC, SEO |
| Rich content | Callouts, embeds, local attachments, plugin ecosystem | MDX, React components, admonitions, code blocks, plugins |
| Publishing | Possible, but not the native purpose | Native purpose |
| Best audience | The author or local reviewer | External readers, teams, product users, developer portal users |
| Runtime | Local app reads files directly | Node/React build creates a site or dev server |
| Risk in docs-workbench | Loose links and vault conventions need careful resolution | MDX/JSX can execute code if treated as real MDX |

## Obsidian Markdown Example

This is still Markdown, but it adds vault-specific note behavior:

```markdown
---
aliases:
  - Reader Strategy
tags:
  - docs
  - local-first
---

# Reader Strategy

See the supported file type plan.

[[supported-file-types-strategy]]

![[reader-screenshot.png]]

> [!note]
> Keep local files as the source of truth.
```

Obsidian-style syntax is best when the user is creating connected notes,
research trails, backlinks, local diagrams, screenshots, and evolving project
knowledge.

## Docusaurus-Style Markdown/MDX Example

This is documentation-site content. It may be plain Markdown, but Docusaurus
also supports MDX and docs-specific frontmatter:

```mdx
---
id: reader-strategy
title: Reader Strategy
sidebar_label: Reader Strategy
sidebar_position: 2
pagination_prev: supported-file-types
pagination_next: compare-workflow
toc_min_heading_level: 2
toc_max_heading_level: 4
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Reader Strategy

<Tabs>
  <TabItem value="local" label="Local">
    Local files remain the source of truth.
  </TabItem>
  <TabItem value="published" label="Published">
    Build output can become a public docs site.
  </TabItem>
</Tabs>
```

Docusaurus-style content is best when the goal is a polished website with stable
routes, sidebars, page-level metadata, search, versioning, and deployable
documentation.

## What docs-workbench Already Supports

Current docs-workbench behavior is closer to a local reader with selected
Docusaurus-style navigation features:

| Capability | Current behavior |
|---|---|
| Normal Markdown | `.md` files render as `markdown` when no Obsidian syntax is detected |
| Obsidian Markdown | `.md` files render as `obsidian` when wikilinks, Obsidian callouts, or tags are detected outside fenced code |
| Frontmatter | YAML frontmatter is separated from body content and shown as metadata |
| Docusaurus pagination | `pagination_label`, `pagination_next`, and `pagination_prev` are read from frontmatter |
| Docusaurus-style layout | The app uses a Docusaurus-inspired navbar, left docs tree, middle reader, and right outline |
| Docusaurus MDX | Deferred; `.mdx` is not part of the current parser registry |
| JSX execution | Not supported and should stay blocked in the reader |

The current parser boundary is intentionally conservative. Backend parsers
support `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, and `.htm`.
Markdown rendering uses `markdown-it` and `DOMPurify`; scripts, iframes, and
style tags are forbidden. HTML rendering is isolated in the view-only sandboxed
preview lane instead of the Markdown renderer.

## Best Of Both Target

Yes, docs-workbench can get the best of both, but it should combine the durable
parts rather than adopting every feature from both ecosystems.

The target model:

| Layer | Best from Obsidian | Best from Docusaurus | docs-workbench hybrid |
|---|---|---|---|
| Authoring | Plain local `.md` files, wikilinks, embeds, tags, aliases | Frontmatter, stable titles, docs ordering, pagination | One `.md` file can be both a local note and a structured docs page |
| Navigation | Links, backlinks, unresolved links, folder context | Sidebar, page outline, previous/next, searchable docs tree | Left tree plus link graph plus right outline plus previous/next |
| Reading UX | Fast local note opening, local attachments | Polished docs layout, readable width, code/table styling | Docusaurus-like reader for local vault files |
| Knowledge model | Vault graph and note relationships | Curated docs hierarchy and routes | Graph for discovery, hierarchy for reading order |
| Metadata | `aliases`, `tags`, local properties | `title`, `sidebar_label`, `sidebar_position`, `pagination_*`, `toc_*` | A shared frontmatter subset that can serve both modes |
| Rich content | Callouts, embeds, local images | Admonitions, MDX components, plugin rendering | Safe callouts/admonitions and assets first; inert MDX later |
| Safety | Local-only files | Build-time rendering | No JSX execution inside the reader |
| Review workflow | Local knowledge context | Published docs organization | docs-workbench-only compare, annotations, bookmarks, and AI context |

The best product shape is:

```text
ai_docs/
|-- reads/
|   `-- reader-strategy.md
|-- codex_reads/
|   `-- reader-strategy.md
|-- assets/
|   `-- reader-screenshot.png
`-- .airead/
    |-- annotations/
    |-- memory/
    `-- sessions/
```

Each Markdown file can use a safe shared frontmatter profile:

```yaml
---
title: Reader Strategy
aliases:
  - Local Docs Reader
tags:
  - docs
  - local-first
sidebar_label: Reader
sidebar_position: 2
pagination_prev: supported-file-types
pagination_next: compare-workflow
toc_min_heading_level: 2
toc_max_heading_level: 4
---
```

That gives one file three useful lives:

| Use | Behavior |
|---|---|
| Obsidian-style note | `aliases`, `tags`, wikilinks, embeds, and backlinks make it useful in a vault |
| docs-workbench reader page | title, outline, assets, callouts, previous/next, annotations, and AI context work locally |
| Future Docusaurus export candidate | `sidebar_*`, `pagination_*`, and `toc_*` fields map toward Docusaurus-style docs |

## Existing Pagination Integration

docs-workbench already has the right pagination foundation. The hybrid should
reuse it, not create a second navigation system.

Current flow:

```text
Markdown frontmatter
  -> apps/api/docs_workbench_api/vault.py pagination_metadata()
  -> DocumentPagination on DocumentSummary and ReadResult
  -> apps/web/src/lib/workbench.ts buildReaderPagination()
  -> ReaderWorkspace previous/next buttons
```

The current behavior already supports:

| Field | Current role |
|---|---|
| `pagination_label` | Label shown when another page links to this page |
| `pagination_prev` | Explicit previous target |
| `pagination_next` | Explicit next target |
| `pagination_prev: null` | Disable previous button |
| `pagination_next: null` | Disable next button |
| no explicit target | Fall back to the current source's reading order |

So the integration is:

1. Keep `DocumentPagination` as the previous/next contract.
2. Add adjacent document metadata for title, aliases, tags, sidebar labels,
   sidebar positions, and TOC settings.
3. Make the reading order smarter by using `sidebar_position` before
   alphabetical sort.
4. Make labels smarter by using `pagination_label`, then `sidebar_label`, then
   `title`, then first heading, then filename.
5. Resolve explicit `pagination_prev` and `pagination_next` through the same
   resolver as Obsidian/Docusaurus links: direct path, document ID/slug, alias,
   then filename.
6. Keep the current warning behavior when a configured target cannot be found.

That means pagination becomes the Docusaurus-style spine of the hybrid reader,
while Obsidian links and backlinks remain the graph/discovery layer.

The product behavior should be:

| Scenario | Expected behavior |
|---|---|
| No pagination frontmatter | Use local source tree reading order |
| `sidebar_position` exists | Order the left tree and fallback previous/next by that position |
| `pagination_prev` or `pagination_next` exists | Override only that side |
| `pagination_prev: null` or `pagination_next: null` exists | Hide that side |
| Obsidian wikilinks exist | Use them for inline navigation and backlinks, not previous/next order |
| Target cannot resolve | Keep the existing visible warning |

This keeps Docusaurus-style curated reading paths and Obsidian-style freeform
links separate, which is important. Previous/next should answer "what should I
read in sequence?" Wikilinks/backlinks should answer "what is related?"

## Hybrid Feature Policy

The hybrid should be strict about what is supported now, next, and later.

| Feature | Decision | Reason |
|---|---|---|
| `.md` | Support first-class | Common source format for both worlds |
| Obsidian wikilinks | Support | Local note navigation is core to the vault model |
| Obsidian image embeds | Support | Screenshots and diagrams matter for project docs |
| Obsidian backlinks | Support as derived metadata | Useful for discovery, but should not be hand-authored |
| Obsidian plugins | Do not support as runtime plugins | Too open-ended and not needed for the reader |
| Docusaurus-style layout | Support | This is the desired reading feel |
| Docusaurus frontmatter subset | Expand support | Safe metadata; good bridge between local and publishable docs |
| Docusaurus sidebars config | Read later, not first | File tree plus frontmatter ordering is simpler for local use |
| Docusaurus MDX | Add later as safe text/Markdown-like rendering | JSX execution is the risky part |
| MDX imports/components | Render as inert placeholders later | Helpful for inspection, unsafe as executable UI |
| Docusaurus build/deploy | Not a docs-workbench goal | That belongs to Docusaurus itself |

## Recommended Implementation Path

### Phase 1: Shared Metadata Profile

Extend the current frontmatter interpretation beyond pagination:

| Field | Use |
|---|---|
| `title` | Display title and search title |
| `aliases` | Obsidian-style alternate names and link resolution |
| `tags` | Search/filter metadata |
| `sidebar_label` | Left tree label |
| `sidebar_position` | Local docs tree ordering |
| `pagination_label` | Previous/next button label |
| `pagination_prev` | Previous page override |
| `pagination_next` | Next page override |
| `toc_min_heading_level` | Right outline lower bound |
| `toc_max_heading_level` | Right outline upper bound |

This gives Docusaurus-like structure without introducing MDX runtime risk.

### Phase 2: Unified Link And Backlink Index

Keep Obsidian links as local-first behavior:

| Input | Reader behavior |
|---|---|
| &#91;&#91;some-note&#93;&#93; | Resolve to the matching local document |
| &#91;&#91;some-note#Heading&#93;&#93; | Resolve to document plus heading |
| &#91;&#91;some-note&#124;Label&#93;&#93; | Render with custom label |
| !&#91;&#91;image.png&#93;&#93; | Render as a safe local image figure |
| Missing target | Show unresolved link state |

Then derive backlinks from the scan index. Do not store backlinks manually.

### Phase 3: Docusaurus-Like Reader Polish

Prioritize the reading surface:

| Surface | Direction |
|---|---|
| Left sidebar | Source folders, nested docs, labels, positions, active state |
| Middle reader | Readable width, better code blocks, tables, images, callouts |
| Right panel | Outline, links, backlinks, assets, metadata |
| Top nav | Search, folder controls, theme, reveal folder, AI/chat entry |
| Bottom nav | Previous/next from tree order or frontmatter |

### Phase 4: Safe MDX Inspection

Add `.mdx` only after the safe Markdown path is solid.

Safe `.mdx` means:

- parse frontmatter and headings
- render normal Markdown sections
- show JSX imports/components as visible inert blocks or placeholders
- do not execute imports
- do not mount React components
- do not evaluate JavaScript

This makes Docusaurus and Fumadocs/Nextra-style docs inspectable without turning
docs-workbench into a website runtime.

### Phase 5: Optional Export Profile

Later, add an export/check mode:

| Check | Purpose |
|---|---|
| Wikilink conversion | Show which links need Markdown/Docusaurus links |
| Asset path validation | Confirm local images can be published |
| Frontmatter compatibility | Flag fields unknown to Docusaurus |
| Sidebar readiness | Show files missing labels or positions |
| MDX risk report | List JSX/import blocks that docs-workbench will not execute |

This would help turn local `ai_docs/` notes into publishable docs without making
publishing the core app.

## Final Answer

The best combined product is not "Obsidian plus Docusaurus plus every plugin."
It is:

```text
Obsidian-style authoring
+ Docusaurus-style reading
+ docs-workbench comparison and local AI context
+ safe Markdown rendering
+ optional future export checks
```

That gives the project a practical advantage:

- better than plain Obsidian for structured reading and compare workflows
- better than plain Docusaurus for local review, sibling-folder comparison, and
  file-scoped AI context
- safer than full MDX execution inside a local reader

## Recommended Rule For This Project

Use this rule when choosing or converting docs:

| Need | Use |
|---|---|
| Local research notes | Obsidian-style `.md` |
| AI review notes under `ai_docs/` | Normal `.md` or Obsidian-style `.md` when links/assets matter |
| Published project docs | Docusaurus-style `.md` or `.mdx` outside docs-workbench's safe reader path |
| Docs-workbench readable docs | `.md` without executable JSX |
| Future Docusaurus compatibility | Safe `.mdx` rendering only after JSX is stripped or rendered inert |
| API reference | OpenAPI plus a viewer such as Scalar, Swagger UI, or Redoc |
| UI component docs | Storybook or a dedicated component-docs surface |

## Conversion Notes

### Obsidian to Docusaurus

Convert these before publishing:

| Obsidian feature | Docusaurus equivalent |
|---|---|
| Wikilinks | Markdown links or route-aware doc links |
| Image embeds | Markdown images or static asset imports |
| Tags | Frontmatter tags, page metadata, or content taxonomy |
| Backlinks | Not automatic unless a plugin or custom build step provides them |
| Loose note names | Stable doc IDs, slugs, and sidebar entries |
| Local-only attachments | Static assets under a published asset path |

### Docusaurus to docs-workbench

Convert or constrain these before reading locally:

| Docusaurus feature | docs-workbench handling |
|---|---|
| Plain `.md` | Supported |
| Docusaurus frontmatter | Partially supported; pagination fields are useful |
| Sidebar config | Not read as a Docusaurus sidebar config today |
| `.mdx` JSX components | Deferred; should not execute |
| Theme/plugin behavior | Not supported as runtime behavior |
| Static asset paths | Need to resolve inside the active vault |

## Product Position

docs-workbench should not compete with Docusaurus as a site generator. It should
compete with the local reading and review gap around generated project docs.

The product should:

- Keep Obsidian-style Markdown for local knowledge work.
- Keep normal Markdown for generated review and strategy notes.
- Keep Docusaurus-style layout, previous/next navigation, outline, search, and
  content width as UX references.
- Keep comparison as a first-class docs-workbench feature because Docusaurus
  does not natively solve same-filename sibling-folder comparison.
- Add `.mdx` only as safe, non-executing content rendering.

## Sources

- docs-workbench supported type plan: `ai_docs/discussions/supported-file-types-strategy.md`
- docs-workbench Markdown rendering plan:
  `ai_docs/discussions/markdown-components-table-image-lightbox-strategy.md`
- docs-workbench architecture: `docs/2-architecture/system-design.md`
- docs-workbench API contracts: `docs/2-architecture/api-contracts.md`
- Docusaurus create doc:
  `https://docusaurus.io/docs/create-doc`
- Docusaurus sidebar:
  `https://docusaurus.io/docs/sidebar`
- Docusaurus docs frontmatter:
  `https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs`
- Docusaurus table of contents:
  `https://docusaurus.io/docs/markdown-features/toc`
- Obsidian basic syntax:
  `https://obsidian.md/help/syntax`
- Obsidian internal links:
  `https://obsidian.md/help/links`
