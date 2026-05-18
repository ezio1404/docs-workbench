# AI Docs Reader Docusaurus-Style PRD

**Project:** docs-workbench / AI Docs Reader  
**Author:** AI-assisted draft  
**Date:** 2026-05-13  
**Status:** Draft  
**Reference POC:** `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader`

## 1. Problem Statement

Local project knowledge is scattered across Markdown review files, agent outputs,
Obsidian-style notes, screenshots, and plain text notes. The existing POC can
read and compare local Markdown files, but its UI still feels like a utility
surface rather than a polished documentation site.

The product should become a local documentation reader with a Docusaurus-like
feel: persistent navigation, searchable docs, readable content width, right-side
outline, dark/light theme support, clean code/table rendering, and a dedicated
comparison workflow. It must remain local-first and grounded in the working
`ai_docs_reader` POC while moving to stronger infrastructure and a more polished
React + shadcn UI.

## 2. Goal

Create a local file reader for project documentation that feels as structured
and readable as Docusaurus while supporting Markdown, Obsidian-style Markdown,
and plain text files.

## 3. Users

| User Type | Description | Pain Point |
|---|---|---|
| Primary | Local developer or project owner reviewing generated project docs, agent reviews, and study notes | Needs fast navigation, search, comparison, and readable long-form docs without publishing a site |
| Secondary | AI agent working in the repo | Needs stable paths, explicit document structure, and docs that reflect current repo state |
| Future | Team member reviewing local docs | Needs a familiar docs-site UI without learning Obsidian or a custom tool |

## 4. Current State From POC

The POC under `finance-suite/tools/ai_docs_reader` already provides:

- Python HTTP server and CLI entrypoints in `server.py` and `cli.py`.
- A local vault abstraction rooted at `finance-suite/ai_docs` in `core.py`.
- Browser UI in `static/app.html`, `static/app.js`, `static/components.js`,
  and `static/app.css`.
- Read and Compare tabs.
- Source and file tree navigation.
- Markdown rendering for headings, lists, code blocks, tables, blockquotes, and
  frontmatter.
- Obsidian-style support for wikilinks, embeds, image assets, callouts, tags,
  heading links, outgoing links, backlinks, unresolved links, and metadata.
- Local CLI agent bridge for Codex, Claude, and Gemini through `agents.py`.
- Search, missing counterpart detection, same-filename comparison, heading/table
  compare modes, diff mode, and synchronized compare scrolling.

The POC is working and should be treated as the behavioral baseline. The next
product step is a productization pass that preserves the proven local-reader
capabilities while improving infrastructure, design system quality, routing,
testability, and long-term maintainability.

## 5. Target Stack And Infrastructure Direction

The productized implementation should use:

| Layer | Direction | Requirement |
|---|---|---|
| Frontend | React + shadcn/ui | Build the reader, navigation, comparison, search, and agent surfaces as reusable components instead of continuing the static vanilla UI |
| Styling | Tailwind-compatible shadcn design system | Provide consistent tokens, light/dark mode, accessible components, and Docusaurus-like reading polish |
| Backend | Python managed by `uv` | Keep local file scanning, parsing, comparison, search, safe asset serving, and local CLI agent invocation in Python |
| API | Typed HTTP API | Expose explicit contracts for tree, read, search, links, assets, compare, agents, ask, and prompt preview |
| Runtime | Local dev server | Run frontend and backend locally with clear scripts and ports |
| Packaging | Repo-friendly local tool | Preserve a simple local launch path similar to the working `./ai-docs-run` behavior |

Infrastructure requirements:

- Replace ad hoc browser UI structure with a real React app structure.
- Keep backend behavior compatible with the current POC before adding new
  features.
- Use `uv` for Python dependency management, environment sync, and backend test
  commands.
- Define API response shapes clearly so frontend work does not depend on
  implicit JSON payloads.
- Add focused tests for vault path safety, file format detection, Markdown/text
  parsing, search, and compare behavior.
- Keep local CLI agent execution isolated behind a backend adapter with timeout,
  dry-run/prompt preview, stdout/stderr capture, and no shell-string injection.
- Provide a one-command local startup path for backend plus frontend.

## 6. Scan Scope And Header Controls

The header must include:

- Folder path input for the local project or docs folder.
- Scan button.
- Clear scan status, such as idle, scanning, loaded, empty, or error.

MVP scan priority:

- Prioritize reading only `ai_docs/` folders.
- If the user enters a project folder path, scan `project_folder/ai_docs/**`.
- If the user enters an `ai_docs` folder path directly, scan that folder
  recursively.
- Read every supported file inside the detected `ai_docs/` folder tree.
- Supported reader files for MVP are `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`,
  `.csv`, `.html`, and `.htm`.
- Local image/assets referenced by Obsidian embeds may be served only when they
  are inside the detected `ai_docs/` folder.
- Do not scan the rest of the project tree in MVP.

Auto-detection rules:

- A path ending in `ai_docs` is treated as the vault root.
- A project folder containing `ai_docs/` is treated as a project root, and the
  vault root becomes `project_folder/ai_docs`.
- If multiple `ai_docs/` folders are found later, the MVP should ask the user to
  choose instead of merging them silently.
- If no `ai_docs/` folder exists at the entered path, show a clear empty/error
  state and do not fall back to scanning the full project.

## 7. First Feature Priority

The first productized feature should be comparison of similarly named files
across sibling folders, with synchronized scrolling.

Target example:

```text
ai_docs/
|-- reads/paddleocr-lab-review.md
|-- codex_reads/paddleocr-lab-review.md
`-- claude_reads/paddleocr-lab-review.md
```

The app should treat `reads`, `codex_reads`, and `claude_reads` as sibling
source folders. When a user selects one file, the Compare workflow should find
matching or similar filenames in sibling folders and open them side by side.

Rules:

- The primary match is exact basename match, such as `paddleocr-lab-review.md`.
- Similar-name matching can be added after exact matching, but it must be
  explicit and reviewable before opening a comparison.
- Comparison candidates must come from sibling source folders under the same
  configured vault root.
- Users can choose which sibling source folders participate in comparison.
- Each selected folder has one file selector, and the selected files must share
  the same exact filename before comparison runs.
- The default comparison view is 2 or 3 panes side by side.
- Synchronized scroll is required and enabled by default.
- Users can toggle synchronized scroll off when needed.
- Missing sibling matches must be shown clearly instead of silently skipped.

## 8. Product Principles

- Local-first: read files from local folders; no hosted service requirement.
- Docs-site feel: navigation, outline, search, theme, and content rhythm should
  feel closer to Docusaurus than to a raw file browser.
- Source truth: show the actual file path, source folder, metadata, and format.
- Explicit scan root: the app reads from the detected `ai_docs/` vault and does
  not silently scan unrelated project folders.
- AI optional: local CLI agent support remains useful but never becomes required
  to read files.
- Comparison is separate: keep comparison as a dedicated workflow instead of
  squeezing it into the default reader.
- Format-aware rendering: render each supported file type honestly instead of
  forcing all files through the same Markdown path.
- Detection-gated Obsidian support: only use Obsidian linking/formatting UI when
  the selected Markdown file contains Obsidian syntax.

## 9. Docusaurus-Inspired UX Direction

The target experience should borrow these Docusaurus-style patterns:

- Sticky top navbar with product name, folder path input, Scan button, search,
  theme toggle, and key actions.
- Three-column body on desktop:
  - left column for sources and folder-based navigation
  - middle column for the active file content
  - right column for the outline or document contents map
- Left docs sidebar for source/folder/file navigation, with collapsible nested
  groups.
- Main reading column with constrained readable width and polished typography.
- Middle column renders the selected `.md`, Obsidian-style `.md`, `.txt`, or
  view-only document file.
- Right-side panel shows what is inside the current file, such as headings,
  sections, links, backlinks, assets, metadata, or text-file line/search context.
- Light/dark color mode with a visible navbar toggle.
- Search accessible from the top navigation.
- Code blocks with syntax-friendly styling, copy affordance, and optional title.
- Admonition/callout rendering for note, tip, info, warning, and danger-style
  blocks.
- Previous/next document navigation within the current source or folder.
- Mobile behavior that keeps navigation usable without crowding the reader.

This does not require adopting Docusaurus as the implementation framework. The
requirement is the feel and interaction model, implemented with React and
shadcn/ui and grounded in the existing local reader.

## 10. Supported File Formats

### Markdown `.md`

Must support:

- Headings and right-side outline.
- Paragraphs, lists, blockquotes, tables, inline code, fenced code blocks, and
  links.
- YAML frontmatter shown as metadata, not as normal body text.
- Stable heading anchors.
- Search matches and section extraction.

### Obsidian-Style Markdown `.md`

Obsidian-style Markdown is a first-class supported format. The reader must
support Obsidian linking and practical Obsidian formatting without requiring
Obsidian itself.

Renderer rule:

- If a Markdown file contains Obsidian syntax, use the Obsidian-aware renderer.
- If a Markdown file does not contain Obsidian syntax, display it as normal
  Markdown.
- If a file is `.txt`, display it as plain text.
- Do not show Obsidian-specific links, backlinks, embeds, or unresolved-link UI
  for normal Markdown or text files.

Must support Obsidian linking:

- Wikilinks: `[[note]]`, `[[note|label]]`, `[[note#Heading]]`, and `[[#Heading]]`.
- Embeds: `![[note]]` and `![[image.png]]`.
- Local image assets served safely from the vault.
- Missing/unresolved links shown clearly.
- Backlinks and outgoing links for the current note.

Must support Obsidian formatting:

- Obsidian callouts such as `> [!note] Title`.
- Common callout types such as note, info, tip, warning, danger, todo, question,
  quote, and example.
- Tags such as `#topic`.
- Metadata/frontmatter as a separate card.
- Embedded note cards for `![[note]]`.
- Embedded image figures for `![[image.png]]`.
- Internal heading navigation from wikilinks.

Obsidian support is a local-reader compatibility layer, not a full Obsidian
clone. The MVP will not include graph view, plugins, canvas, live editing, or
sync.

### Plain Text `.txt`

Must support:

- Readable monospaced or prose display mode.
- Search and line-numbered matches.
- Optional soft wrapping toggle.
- Safe rendering as escaped text.
- File metadata such as path, source, size, and last modified time when
  available.

Plain text files do not need heading outline unless the product later introduces
heuristics for section detection.

### Renderer Selection

The backend should return enough metadata for the frontend to choose the correct
renderer without guessing.

| File Type | Detection | Renderer |
|---|---|---|
| Normal Markdown | `.md` with no Obsidian syntax | Markdown renderer |
| Obsidian Markdown | `.md` with wikilinks, embeds, Obsidian callouts, or tags | Obsidian-aware Markdown renderer |
| Plain text | `.txt` | Text renderer |
| PDF | `.pdf` | View-only PDF.js renderer |
| Word document | `.docx` | View-only docx-preview renderer |
| Spreadsheet | `.xlsx` or `.csv` | View-only SheetJS grid renderer |

The current POC already detects Obsidian syntax through `has_obsidian_syntax`.
The productized backend should preserve that behavior and expose it in the read
API.

View-only files appear in the document tree and open in the reader, but they do
not participate in search, compare, or AI context. Legacy Office files (`.doc`,
`.xls`) and PowerPoint files (`.ppt`, `.pptx`) remain unsupported.

## 11. Requirements

### Must Have MVP

- [ ] Header includes a folder path input and Scan button.
- [ ] Auto-detect the active vault from either an entered `ai_docs` folder or an
      entered project folder containing `ai_docs/`.
- [ ] Read files only from the detected `ai_docs/` folder recursively.
- [ ] Do not scan the rest of the project tree in MVP.
- [ ] Support `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, and
      `.htm` files in the file tree.
- [ ] Render the desktop body as three columns: left navigation, middle file
      content, and right outline/document contents.
- [ ] The left column must show source folders and a recursive folder-based file
      tree.
- [ ] Nested folders must be collapsible and must expose supported text-capable
      and view-only files for opening in the reader.
- [ ] The middle column must render the selected file content, with Markdown,
      Obsidian-style Markdown, and text handled by their format-specific
      renderers.
- [ ] The middle column must render PDF, DOCX, XLSX, CSV, HTML, and HTM files as
      view-only browser-side previews without download, print, edit, delete, or
      external-open controls.
- [ ] Renderer selection must be detection-gated: Obsidian behavior only applies
      to Markdown files detected as Obsidian-style.
- [ ] The right column must summarize what is inside the selected file:
      headings/outline for Markdown, Obsidian links and assets when present, and
      useful line/search context for plain text.
- [ ] Detect Obsidian-style syntax in Markdown and enable Obsidian-specific UI
      only when relevant.
- [ ] Support Obsidian linking as a first-class reader capability.
- [ ] Support Obsidian formatting for callouts, tags, embeds, metadata, and
      internal heading links.
- [ ] Use React + shadcn/ui for the productized frontend.
- [ ] Use a Python backend managed by `uv`.
- [ ] Provide a Docusaurus-style shell: top navbar, left sidebar, main reader,
      and right outline panel.
- [ ] Preserve the existing Read and Compare workflow split.
- [ ] Prioritize comparison of same/similar filenames across sibling source
      folders.
- [ ] Enable synchronized scrolling by default in side-by-side comparison panes.
- [ ] Provide global search across supported file types.
- [ ] Provide current-file search context and line/heading result context.
- [ ] Show file path, source folder, format, and metadata.
- [ ] Show the detected vault root and scan status after scanning.
- [ ] Support light/dark color mode.
- [ ] Keep local CLI agent bridge optional and clearly labeled as local CLI only.
- [ ] Keep all file path resolution constrained to the configured vault.
- [ ] Provide typed backend API contracts for read, tree, search, compare, links,
      assets, agents, ask, and prompt preview.
- [ ] Provide a documented local startup path for frontend plus backend.

### Should Have

- [ ] Copy file path and heading anchor actions.
- [ ] Previous/next document navigation.
- [ ] Keyboard-friendly sidebar and search interactions.
- [ ] Code block copy button and language/title display.
- [ ] Better empty states for missing files, missing links, and unsupported
      syntax.
- [ ] User-selectable reader width.
- [ ] Export comparison output to Markdown.
- [ ] Persist UI state in the URL for shareable local routes.
- [ ] Component-level design coverage for navbar, sidebar, reader, outline,
      metadata, search results, compare panes, callouts, and agent dock.
- [ ] Similar-name suggestions for files that do not share an exact basename.

### Could Have

- [ ] Multi-vault selector.
- [ ] Version/source switcher similar to docs version selectors.
- [ ] Full-text search index for larger vaults.
- [ ] Mermaid or diagram rendering behind a safe local toggle.
- [ ] Agent-generated comparison summaries saved as local notes.

### Won't Have In MVP

- [ ] Hosted publishing.
- [ ] Direct OpenAI, Anthropic, or Google provider API calls.
- [ ] Multi-user auth.
- [ ] File editing.
- [ ] Obsidian plugin compatibility.
- [ ] Obsidian graph or canvas.
- [ ] Database requirement for the first productized pass.

## 12. Core Workflows

### Browse And Read

1. User opens the local reader.
2. User enters a project path or an `ai_docs` path in the header.
3. User clicks Scan.
4. App detects the active `ai_docs/` vault.
5. App scans `ai_docs/**` recursively for supported files.
6. App groups supported files by source folder.
7. Left column shows sources plus a recursive nested folder tree.
8. User selects a supported document from any nested folder.
9. Middle column displays the selected file content.
10. Right column displays the file outline or document contents map.
11. URL updates so the selected local route can be restored.

### Search

1. User enters a query in the navbar search.
2. App searches `.md` and `.txt` files. View-only files are omitted.
3. Results show source, path, heading or line number, and a short snippet.
4. User opens a result and lands on the matching file context.

### Compare

1. User opens Compare.
2. User selects a base file from one source folder.
3. App searches sibling source folders for exact basename matches first.
4. If exact matches are missing, app can show explicit similar-name candidates.
5. User opens 2 or 3 sibling files side by side.
6. Synchronized scroll is enabled by default.
7. App also supports diff, headings, or tables mode after the side-by-side view.
8. User can ask a local CLI agent about the comparison with explicit comparison
   context.

### Ask Local Agent

1. User chooses agent, context mode, and prompt.
2. App builds the prompt from current file, current section, comparison, or no
   context.
3. App invokes only configured local CLI commands.
4. App shows stdout, stderr, timeout, and return status clearly.

## 13. Success Metrics

| Metric | Target |
|---|---|
| First useful read | User can open a local document in under 2 clicks after launch |
| Scan clarity | User can enter a project path or `ai_docs` path, scan, and see the detected vault root |
| Format coverage | `.md`, Obsidian-style `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, and `.htm` files appear and render safely |
| Navigation clarity | User can identify source, current file, outline, and path without opening dev tools |
| Search utility | Search result opens the correct file and context for supported formats |
| Compare utility | Same/similar filename comparison works across sibling source folders |
| Sync scroll | Side-by-side comparison panes scroll together by default and can be toggled off |
| Local safety | Requests outside the configured vault are rejected |
| AI boundary | UI and docs make clear that agent calls use local CLIs only |
| Infra clarity | A new developer can run backend and frontend locally from documented commands |
| Design quality | Core reader screens use consistent shadcn components, spacing, typography, and light/dark states |

## 14. Acceptance Criteria

- [ ] Header has a folder path input and Scan button.
- [ ] Entering a project folder with `ai_docs/` scans only
      `project_folder/ai_docs/**`.
- [ ] Entering an `ai_docs/` folder directly scans that folder recursively.
- [ ] If the entered folder does not resolve to an `ai_docs/` folder, the app
      shows a clear empty/error state and does not scan unrelated folders.
- [ ] Scan results show the detected vault root and scan status.
- [ ] The file tree includes text-capable and view-only supported files while
      excluding unsupported files from the reader workflow.
- [ ] The desktop body uses three columns: left source/folder tree, middle file
      content, and right outline/document contents panel.
- [ ] The left column groups files by source first, then preserves nested folder
      structure under each source.
- [ ] Nested supported files are visible, selectable, and open the correct
      reader view.
- [ ] The middle column is always the primary content surface for the selected
      file.
- [ ] The right column shows the selected file's internal structure or useful
      contents context rather than duplicating the main body.
- [ ] Opening a normal Markdown file renders headings, tables, code blocks,
      lists, links, and frontmatter correctly.
- [ ] Opening a normal Markdown file does not show Obsidian-specific link,
      backlink, embed, or unresolved-link UI unless Obsidian syntax is detected.
- [ ] Opening an Obsidian-style note renders wikilinks, embeds, callouts, tags,
      metadata, and local image assets without unsafe path traversal.
- [ ] Obsidian wikilinks navigate to the correct local file or heading when the
      target exists.
- [ ] Missing Obsidian links are visibly marked as unresolved.
- [ ] Obsidian callouts render with distinct readable styling by callout type.
- [ ] Obsidian note embeds and image embeds render inline in the middle content
      column, while related links/assets appear in the right column.
- [ ] Opening a text file renders escaped text and searchable line-level content
      without Markdown or Obsidian rendering.
- [ ] Opening PDF, DOCX, XLSX, CSV, HTML, and HTM files renders a view-only
      browser-side preview and disables search context, compare, and AI context
      affordances.
- [ ] The reader has a Docusaurus-like layout on desktop: navbar, left sidebar,
      reading column, and right outline.
- [ ] The frontend is implemented in React with shadcn/ui components and a
      coherent design token approach.
- [ ] The backend is implemented in Python with `uv`-managed dependencies and
      documented local commands.
- [ ] Mobile layout remains usable without overlapping the sidebar, reader,
      outline, or agent dock.
- [ ] Light/dark mode can be toggled and persists locally.
- [ ] Search works across `.md` and `.txt` while omitting view-only files.
- [ ] Compare remains a separate page or tab.
- [ ] Selecting a file in one source folder can open same-basename sibling files
      from other source folders in Compare.
- [ ] Similar-name comparison candidates are visible and user-confirmed before
      opening if there is no exact basename match.
- [ ] Side-by-side comparison panes have synchronized scrolling enabled by
      default.
- [ ] Missing sibling files are shown as missing states with the expected path or
      source name.
- [ ] Agent context preview or dry-run remains available before invoking a local
      CLI.
- [ ] Backend tests cover vault path safety, supported file detection, read
      behavior for Markdown, Obsidian-style Markdown, text, and view-only
      formats.
- [ ] Frontend verification covers the primary read layout, compare layout,
      theme toggle, search results, and mobile layout.

## 15. Risks And Mitigations

| Risk | Likelihood | Mitigation |
|---|---:|---|
| Docusaurus-style polish becomes a full framework migration | Medium | Treat Docusaurus as UX reference first; decide framework separately in architecture docs |
| Obsidian compatibility scope grows too wide | High | Keep a documented supported subset and mark unsupported syntax honestly |
| Plain text support weakens Markdown assumptions | Medium | Add format-aware render paths instead of routing `.txt` through Markdown parsing |
| Folder input accidentally scans too much of a project | Medium | MVP only scans the detected `ai_docs/` folder and rejects full-project fallback scanning |
| Product rewrite loses working POC behavior | Medium | Treat the POC as behavioral parity baseline and migrate feature-by-feature |
| Similar-name matching opens the wrong file | Medium | Exact basename match is the default; similar matches require visible user confirmation |
| Sync scroll feels wrong across unrelated document lengths | Medium | Enable by default for sibling comparisons and provide an obvious toggle |
| React + shadcn polish delays core reader parity | Medium | Build shell, reader, tree, and search first; leave advanced visual polish for later passes |
| Backend API contracts drift from frontend assumptions | Medium | Define typed payloads and add integration tests for core endpoints |
| Large vaults make naive search slow | Medium | Start with simple search; add indexed search only when measured |
| Local CLI agent calls feel like provider API calls | Medium | Keep labels, docs, and prompts explicit: local CLI only |
| Path traversal or unsafe asset access | Medium | Reuse and extend existing safe vault path guards |

## 16. Open Questions

- [ ] Should docs-workbench own the productized implementation, or should the
      POC stay in `finance-suite/tools/ai_docs_reader` until the first pass is
      complete?
- [ ] Should the Python backend use FastAPI as the default ASGI layer, or should
      it stay framework-light until the first React UI is stable?
- [ ] Should `.txt` files be compared in the same modes as Markdown, or only in
      side-by-side and raw diff modes?
- [ ] What threshold should define "similar named file" after exact basename
      matching fails?
- [ ] Should Obsidian links resolve across all sources or stay scoped to the
      current source first?
- [ ] Should search be simple runtime scanning for MVP or pre-indexed from the
      start?
- [ ] Should the header remember the last successful `ai_docs` path locally?
- [ ] Should future versions support multiple `ai_docs` vaults at once, or keep
      one active vault per session?

## 17. Source References

Local evidence:

- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/server.py`
- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/core.py`
- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/cli.py`
- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/static/app.html`
- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/static/app.js`
- `/home/ejanton/personal/projects/finance-suite/tools/ai_docs_reader/static/app.css`
- `/home/ejanton/personal/projects/finance-suite/ai_docs/reader-plan.md`
- `/home/ejanton/personal/projects/finance-suite/ai_docs/README.md`
- `/home/ejanton/personal/projects/docs-workbench/pyproject.toml`
- `/home/ejanton/personal/projects/docs-workbench/package.json`
- `/home/ejanton/personal/projects/docs-workbench/justfile`

External UX reference:

- Docusaurus sidebar concepts: https://docusaurus.io/docs/sidebar
- Docusaurus theme configuration, navbar, and color mode: https://docusaurus.io/docs/api/themes/configuration
- Docusaurus code block behavior: https://docusaurus.io/docs/markdown-features/code-blocks
- Docusaurus heading and table of contents behavior: https://docusaurus.io/docs/markdown-features/toc
