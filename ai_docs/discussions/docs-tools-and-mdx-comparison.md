# Docs Tools And MDX Components Comparison

Date: 2026-05-18 (Asia/Manila)
Status: Discussion — for review before any renderer or tooling change

## Purpose

This note answers two questions:

1. How does docs-workbench compare with Docusaurus and other documentation
   tools?
2. How do the MDX components listed at
   [mdxjs.com/table-of-components](https://mdxjs.com/table-of-components/)
   map onto what docs-workbench currently renders, and which ones could be
   adopted without becoming a static-site generator?
3. How does Microsoft's
   [MarkItDown](https://github.com/microsoft/markitdown) compare with
   docs-workbench, and where would it belong if adopted later?

It is grounded in the current renderer wiring at
`apps/web/src/lib/markdown/index.ts` (uses `markdown-it@14` with `dompurify`,
verified 2026-05-18) and the renderer metadata contract in
`docs/2-architecture/system-design.md` and `docs/2-architecture/data-models.md`
(values: `markdown`, `obsidian`, `html`, `text`). MarkItDown facts are based on
the upstream README and OCR plugin README checked on 2026-05-18.

This is discussion material. No renderer swap, dependency add, or doc-site
adoption is implied until a follow-up plan is accepted.

## Identity Of docs-workbench

docs-workbench is a *local reader / workbench*, not a *publisher*.

- Backend: Python + FastAPI scans a folder on disk and returns content plus
  renderer metadata.
- Frontend: React + Vite renders markdown / obsidian / html / text inline.
- No build-time site generation, no public deploy, no auth, no
  versioning, no Algolia search, no theme registry.
- Primary surface is `ai_docs/` and arbitrary local project folders —
  inspection of working files and AI artifacts, not publishing.

Tools below are compared against this identity. "Worse on X" usually means
"X is out of scope by design," not a defect. MarkItDown is handled separately
because it is a converter/extraction tool, not a docs-site renderer.

## Comparison: docs-workbench vs. Documentation Tools

Legend: ✅ supported, ⚠️ partial / possible with work, ❌ not in scope or absent.

| Capability | docs-workbench | Docusaurus | MkDocs (Material) | VitePress | Nextra | GitBook | Sphinx | Obsidian Publish |
|---|---|---|---|---|---|---|---|---|
| Primary model | Local reader of any folder | Static site generator | Static site generator | Static site generator | Static site generator (Next.js) | Hosted SaaS + Git sync | Static site generator | Hosted publish of an Obsidian vault |
| Build step required | ❌ none | ✅ required | ✅ required | ✅ required | ✅ required | ⚠️ managed | ✅ required | ⚠️ managed |
| Public deploy target | ❌ localhost only | ✅ any static host | ✅ any static host | ✅ any static host | ✅ Vercel/static | ✅ gitbook.com | ✅ Read the Docs etc. | ✅ publish.obsidian.md |
| Renderer engine | `markdown-it@14` | MDX via remark/rehype | Python-Markdown | markdown-it + Vue | MDX via remark/rehype | Proprietary | reStructuredText / MyST | Obsidian renderer |
| MDX / JSX in content | ❌ | ✅ | ❌ | ⚠️ Vue components | ✅ | ❌ | ⚠️ via MyST | ❌ |
| Markdown source HTML | ❌ disabled (`html: false`) | ⚠️ via MDX | ⚠️ via extension | ⚠️ | ⚠️ via MDX | ⚠️ | ⚠️ | ❌ |
| Sanitization | ✅ DOMPurify | ⚠️ relies on build | ⚠️ depends on plugins | ⚠️ | ⚠️ | ✅ managed | ⚠️ | ✅ managed |
| Heading anchors / TOC | ✅ custom rule | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ |
| Task list checkboxes | ✅ custom rule | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Code highlighting | ⚠️ default `<code>` only | ✅ Prism/Shiki | ✅ Pygments | ✅ Shiki | ✅ Shiki | ✅ | ✅ Pygments | ⚠️ |
| Admonitions (note/warn/tip) | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ via plugin |
| Tabs / tabbed code | ❌ | ✅ | ✅ (plugin) | ⚠️ plugin | ✅ | ✅ | ⚠️ plugin | ❌ |
| Mermaid diagrams | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Math (KaTeX/MathJax) | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Footnotes | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Wiki / `[[obsidian-links]]` | ⚠️ renderer flag exists; behavior limited | ❌ | ⚠️ plugin | ❌ | ❌ | ❌ | ❌ | ✅ native |
| Full-text search | ⚠️ backend search API; no FTS5 yet (see roadmap) | ✅ Algolia / local | ✅ lunr / Material search | ✅ local | ✅ local | ✅ managed | ✅ | ✅ managed |
| Versioning | ❌ | ✅ first-class | ⚠️ plugin | ⚠️ | ⚠️ | ✅ | ✅ | ❌ |
| i18n | ❌ | ✅ | ✅ (plugin) | ✅ | ⚠️ | ✅ | ✅ | ❌ |
| Side-by-side compare | ✅ (Compare Phase 1+2) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Read non-markdown files | ✅ pdf, docx, xlsx, html, text | ❌ | ❌ | ❌ | ❌ | ⚠️ | ⚠️ | ⚠️ |
| Local AI Ask flow | ✅ | ❌ | ❌ | ❌ | ❌ | ⚠️ AI add-on | ❌ | ❌ |
| Live-edit on disk | ✅ (open folder, edit in editor, refresh) | ⚠️ dev server | ⚠️ dev server | ⚠️ dev server | ⚠️ dev server | ❌ | ⚠️ dev server | ❌ |

Reading of the table:

- docs-workbench wins on: zero-build local inspection, multi-format file
  reading, side-by-side compare, AI Ask, and reading folders that were never
  designed as a "doc site" (notably `ai_docs/`).
- It loses on: in-content interactivity (no MDX/JSX), code highlighting depth,
  admonitions/tabs/math/mermaid out of the box, versioning, i18n, hosted
  publishing.
- Most of the "loses on" row is *renderer richness*, not *category mismatch*.
  Those are addressable inside markdown-it without changing identity.

## Comparison: docs-workbench vs. MarkItDown

MarkItDown is not a Docusaurus/MkDocs-style documentation tool. It is a Python
library and CLI for converting files to Markdown for LLM and text-analysis
pipelines. Its README positions the output as reasonably human-friendly but
primarily meant for text analysis, not high-fidelity human document conversion.

That makes MarkItDown a possible *input extraction layer* for docs-workbench,
not a replacement for docs-workbench itself.

| Capability | docs-workbench today | MarkItDown |
|---|---|---|
| Product shape | FastAPI + React local reader/workbench | Python library + CLI |
| Primary job | Browse, read, search, compare, annotate, and ask over a local docs folder | Convert one file, URL, stream, or response to Markdown |
| UI | ✅ React reader, Compare, Search, Ask, view-only renderers | ❌ none |
| Folder scan and tree | ✅ vault scan under selected docs root | ❌ no workbench tree |
| Markdown/text files | ✅ first-class text-capable files | ✅ pass-through/conversion target |
| PDF/DOCX/XLSX/CSV/HTML | ✅ visual view-only renderers; text not currently available to Search/Ask/Compare | ✅ converts to Markdown text |
| PPTX, EPUB, ZIP, Outlook, audio, YouTube | ❌ unsupported or out of scope today | ⚠️ supported through MarkItDown core/optional extras |
| Images/OCR | ❌ not implemented in docs-workbench | ⚠️ image metadata/OCR paths; OCR plugin can use LLM vision for embedded images |
| Visual fidelity | ✅ original document viewers for PDF/DOCX/XLSX/HTML | ❌ Markdown extraction only |
| Search/Ask source text for view-only files | ❌ currently unavailable | ✅ possible extraction source |
| Side-by-side compare | ✅ for text-capable files | ❌ no compare UI |
| Security boundary | Vault-rooted local file APIs and DOMPurify-rendered Markdown | Must be wrapped carefully; upstream warns it performs I/O with process privileges |

Current repo evidence matters here:

- `apps/api/docs_workbench_api/file_parsers/__init__.py` registers `.pdf`,
  `.docx`, `.xlsx`, `.csv`, `.html`, and `.htm` as view-only parser entries.
- `apps/api/docs_workbench_api/file_parsers/view_only.py` returns empty
  `content` and `line_count: 0` for those files.
- `docs/2-architecture/system-design.md` states that Search, Compare, and AI
  context continue to use text-capable files only.

So the clean integration is not "replace the viewer with MarkItDown." The
clean integration is:

```text
Original file stays view-only for visual reading
  -> optional MarkItDown extraction job
  -> .airead/cache/<source-path>.extracted.md
  -> Search / Ask / future FTS can index the derived Markdown
```

This matches the existing local RAG direction in
`ai_docs/discussions/local-rag-docling-rapidocr-strategy.md`: derived text belongs in
sidecars, original files remain the durable source, and extracted content must
be visibly bounded before it enters AI context.

## MarkItDown Adoption Boundary

If pursued, MarkItDown should be treated like Docling or RapidOCR: an optional
parser/extraction lane behind an explicit feature flag or optional install.

Recommended boundary:

- Keep PDF.js, docx-preview, SheetJS, and the sandboxed HTML iframe for visual
  reading.
- Add extraction only for cache/search/Ask use cases.
- Store derived Markdown under `.airead/cache/` and key it by source path,
  file size, mtime, and converter version.
- Prefer MarkItDown's narrow local conversion APIs when converting local vault
  files.
- Keep LLM-assisted OCR/image-description behavior default-off.
- If conversion fails or times out, fall back to the current view-only behavior
  and surface extraction status separately.

Do not add it as a baseline dependency until representative local files prove
that the extraction quality and dependency weight are worth it.

## MDX Components Table → docs-workbench Mapping

The MDX components table at
[mdxjs.com/table-of-components](https://mdxjs.com/table-of-components/)
defines the HTML elements MDX exposes for override (`a`, `blockquote`, `code`,
`em`, `h1`–`h6`, `hr`, `img`, `li`, `ol`, `p`, `pre`, `strong`, `table`, `td`,
`th`, `thead`, `tr`, `ul`) plus the higher-level idioms most MDX-using sites
add on top (admonitions, tabs, callouts, code groups, mermaid, math).

The base HTML elements are all produced by `markdown-it` today. The gap is the
*higher-level idioms*. Because docs-workbench renders with `markdown-it`, the
direct ecosystem to draw from is markdown-it plugins, not remark/rehype. Where
a remark/rehype plugin is the most-used implementation in MDX land, the
markdown-it equivalent is named below.

| MDX-world feature | Base element it maps to | docs-workbench today | Closest markdown-it plugin | Effort to adopt |
|---|---|---|---|---|
| `h1`–`h6` with anchor IDs | `h1`–`h6` | ✅ custom rule already sets `id`, `data-heading-key`, `data-heading-line` | `markdown-it-anchor` (could replace custom rule, optional) | None unless we want slug-style anchors |
| Custom `a` rewriting | `a` | ✅ `link_open` rule rewrites and emits a close stack | n/a | Done |
| Task list checkboxes | `li` | ✅ custom `readonly_task_list_items` core rule | `markdown-it-task-lists` | Done (custom) |
| Tables | `table`, `thead`, `tr`, `td`, `th` | ✅ default | n/a | Done |
| Footnotes (`[^1]`) | inline + list | ❌ | `markdown-it-footnote` | S — drop-in |
| Definition lists | `dl`/`dt`/`dd` | ❌ | `markdown-it-deflist` | S |
| Abbreviations (`*[HTML]: ...`) | `abbr` | ❌ | `markdown-it-abbr` | S |
| Subscript / superscript | `sub`, `sup` | ❌ | `markdown-it-sub`, `markdown-it-sup` | S |
| Inline marks (`==text==`) | `mark` | ❌ | `markdown-it-mark` | S |
| Inserted / deleted (`++ins++`, `~~del~~`) | `ins`, `s` | ⚠️ `~~del~~` only | `markdown-it-ins`, `markdown-it-mark` | S |
| Admonitions (note/warn/tip/danger) | container `div` | ❌ | `markdown-it-container` (configure named blocks) | S — single plugin + small CSS |
| Tabs / code groups | container + script | ❌ | `markdown-it-container` + small client-side tab toggler | M — needs a tiny React `<Tabs>` mount around generated containers |
| Collapsible / details | `details`/`summary` | ❌ (DOMPurify allows `details`/`summary`) | `markdown-it-container` or `markdown-it-collapsible` | S |
| Mermaid diagrams | `pre code` (lang=mermaid) | ❌ | `markdown-it-textual-uml` *or* a custom fence renderer that emits a placeholder for client-side `mermaid.render` | M — adds `mermaid` runtime |
| Math (KaTeX) | `span.katex` / `div.katex-display` | ❌ | `markdown-it-katex` (or `@vscode/markdown-it-katex`) + KaTeX runtime CSS | M — adds KaTeX |
| Syntax-highlighted code blocks | `pre code` | ⚠️ unstyled | Configure `markdown-it` `highlight` option with `highlight.js` or `shiki` | M — picks one highlighter; affects bundle size |
| Copy-button on code blocks | `pre` wrapper | ❌ | None upstream — a custom `fence` renderer plus a small client mount | S |
| Image with caption / figure | `figure`/`figcaption` | ❌ | `markdown-it-implicit-figures` | S |
| Smart typography (smart quotes, dashes) | text nodes | ❌ (`typographer: false`) | Built-in: enable `typographer: true` | XS — config flip; check sanitizer interaction |
| Emoji (`:tada:`) | text | ❌ | `markdown-it-emoji` | S |
| Wiki-style `[[links]]` (obsidian) | `a` | ⚠️ renderer flag is `obsidian` but behavior is limited | `markdown-it-wikilinks` plus current link rewriting | M — interacts with backend link resolution |
| Custom JSX components (`<MyChart/>`) | arbitrary React | ❌ (would require MDX) | None at markdown-it level | L — would require swap to MDX or a remark/rehype pipeline |

Effort key: XS = config flip, S = drop-in plugin, M = plugin + runtime + CSS,
L = renderer architecture change.

## What MDX Itself Would Require

Adopting MDX proper (so that authors can write `<Foo />` inside `.md`/`.mdx`
files) is *not* a "plugin." It would mean:

- Replacing `markdown-it` with a remark/rehype pipeline (`@mdx-js/mdx` or
  `next-mdx-remote` style at runtime).
- Compiling MDX to React components in the browser or at fetch time, and
  registering a component map.
- Re-doing the sanitization story — DOMPurify on a string of HTML is no longer
  the model; the component map becomes the trust boundary.
- Re-doing the custom rules (heading IDs with line numbers, task-list
  readonly rule, link rewriting) as remark/rehype plugins.

This is an architecture-grade change and would need its own ADR. It is *not*
recommended as part of any docs-experience lift; the markdown-it plugin path
covers the bulk of the visible MDX win at a fraction of the cost.

## Recommendation

1. **Do not become Docusaurus.** Hosted, versioned, MDX-powered doc-site
   delivery is out of scope and would conflict with the
   `Auth: None / localhost` product shape recorded in `prd.md` and
   `api-contracts.md`.
2. **Borrow the in-content richness, not the publishing model.** A small,
   bounded set of markdown-it plugins closes the most visible gap (admonitions,
   footnotes, syntax highlighting, mermaid, math, copyable code).
3. **Sequencing if pursued later** (each as its own session under the
   existing AI documentation policy):
   1. XS: enable `typographer`, add `markdown-it-footnote`, `-deflist`,
      `-sub`, `-sup`, `-mark`, `-ins`, `-emoji`, `-implicit-figures`. Verify
      against the DOMPurify allow-list.
   2. S: admonitions via `markdown-it-container` with named blocks
      (`note`, `warn`, `tip`, `danger`); CSS only, no JS.
   3. M: syntax highlighting — pick one of `highlight.js` or `shiki`. ADR
      worth opening for bundle-size tradeoff.
   4. M: mermaid via a custom fence renderer + the `mermaid` runtime, lazy
      loaded.
   5. M: KaTeX, lazy loaded, only on documents that contain math.
   6. Defer copy-button, tabs, and wikilinks until there is a use case in
      `ai_docs/` content.
4. **Do not adopt MDX.** Track it as a Won't-Now decision in `DECISIONS.md`
   if and when steps 1–3 ship, with the reason being "renderer architecture
   change with no current author demand."
5. **Do not treat MarkItDown as a renderer swap.** Treat it as an optional
   extraction sidecar candidate for view-only files, after a quality/dependency
   spike on real docs-workbench vault files.

## Non-Goals

- Migrating away from `markdown-it`.
- Building a public documentation site, an Algolia index, or versioned docs.
- Adding a theme registry or per-doc layout selection.
- Supporting arbitrary inline React components inside content files.
- Replacing browser-native/view-only document renderers with converted Markdown.
- Enabling LLM-assisted conversion or OCR by default.

## Open Questions

- Do `ai_docs/` authors actually want admonitions and mermaid, or is the
  current plain-markdown style sufficient? (Sample by skimming the 12 most
  recent `ai_docs/` files before approving step 1.)
- Is the syntax-highlighter bundle-size cost acceptable for a tool that is
  expected to render large folders? Decide between `highlight.js` (smaller,
  weaker) and `shiki` (larger, themed, async).
- Should the wikilink renderer flag be removed if Obsidian-style linking is
  not on the near-term roadmap, to stop documenting capability we don't ship?
- Which real vault file types would benefit from MarkItDown extraction first:
  PDF, DOCX, XLSX/CSV, PPTX, HTML, images, or ZIP archives?
- Is MarkItDown extraction good enough on local docs-workbench samples to justify
  an optional dependency, or should Docling/RapidOCR remain the planned
  extraction path?

## References

- Current renderer: `apps/web/src/lib/markdown/index.ts:669` (`MarkdownIt`
  config) and the surrounding custom rules.
- Renderer contract: `docs/2-architecture/system-design.md` and
  `docs/2-architecture/data-models.md` (values `markdown`, `obsidian`,
  `html`, `text`; `html` value verified in API responses).
- MDX components table: `https://mdxjs.com/table-of-components/`.
- Docs quality lift plan (companion track):
  [`./docs-and-process-quality-lift-plan.md`](./docs-and-process-quality-lift-plan.md).
- MarkItDown companion note:
  [`./markitdown-comparison-and-integration.md`](./markitdown-comparison-and-integration.md).
- Product shape constraints: `docs/1-product/prd.md`,
  `docs/2-architecture/api-contracts.md`.
- Microsoft MarkItDown README:
  `https://github.com/microsoft/markitdown/blob/main/README.md`.
- MarkItDown OCR plugin README:
  `https://github.com/microsoft/markitdown/blob/main/packages/markitdown-ocr/README.md`.
