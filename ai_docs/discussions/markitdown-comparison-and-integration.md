# markitdown Comparison And Integration Sketch

Date: 2026-05-18 (Asia/Manila)
Status: Discussion — for review before any dependency or parser change

## Purpose

Answer how docs-workbench compares with Microsoft's
[`markitdown`](https://github.com/microsoft/markitdown), and where (if
anywhere) it would belong inside this project.

Grounded in the current server-side parser registry at
`apps/api/docs_workbench_api/file_parsers/__init__.py` (verified 2026-05-18)
and the frontend dependency set in `apps/web/package.json`.

Caveat: `markitdown` is an external Microsoft project and its feature set
evolves. The capabilities described below reflect what its README and
converter modules expose as of the assistant's knowledge cutoff. Verify
against the repo's current README before committing to anything.

## What markitdown Is

- A Python library and CLI maintained by Microsoft.
- One job: take a file (or URL) and emit a single Markdown string optimised
  for LLM consumption.
- Pluggable converter registry. Out of the box covers, among others:
  PDF, DOCX, PPTX, XLSX, HTML, CSV, JSON, XML, ZIP, EPUB, images (OCR /
  captioning, optionally via an LLM), audio (speech-to-text), MSG email,
  YouTube URLs (transcript fetch).
- No UI, no folder browser, no search, no compare, no rendering. It is a
  *converter library*.

## Identity Contrast

| | docs-workbench | markitdown |
|---|---|---|
| Shape | FastAPI backend + React frontend | Python library + CLI |
| Primary job | Interactive *reading* of a local folder | One-shot *conversion* of a file/URL to Markdown |
| Output | Rendered HTML in a browser (per renderer kind) | A Markdown string on stdout / return value |
| Surface area | Scan, read, search, compare, AI Ask, bookmarks | `markitdown path/to/file.ext` |
| State | Stateful session (selected folder, open files) | Stateless function call |
| UI | React + Vite + Tailwind | None |
| Audience | A local user inspecting docs and `ai_docs/` | An LLM pipeline, a script, or a developer |

They are not competitors. They are different *layers* — markitdown is a
candidate *input transformer* for the layer below docs-workbench's reader.

## Capability Comparison (Grounded In Current Repo)

Today docs-workbench treats anything other than `.md`/`.txt` as *view-only*:
the file is shipped to the browser and rendered by `pdfjs-dist`,
`docx-preview`, or SheetJS. That means the server has **no text content**
for those files — no FTS, no Ask context, no Compare against markdown.

| Capability | docs-workbench today | markitdown |
|---|---|---|
| `.md` text content | ✅ `MarkdownParser` returns text + headings | ✅ pass-through |
| `.txt` text content | ✅ `TextParser` | ✅ pass-through |
| `.pdf` server-side text | ❌ `ViewOnlyParser(".pdf", "pdf")` | ✅ converts to Markdown |
| `.docx` server-side text | ❌ `ViewOnlyParser(".docx", "docx")` | ✅ converts to Markdown |
| `.xlsx` server-side text | ❌ `ViewOnlyParser(".xlsx", "spreadsheet")` | ✅ converts to Markdown tables |
| `.csv` server-side text | ❌ `ViewOnlyParser(".csv", "spreadsheet")` | ✅ converts to Markdown tables |
| `.html`/`.htm` server-side text | ❌ `ViewOnlyParser(".htm[l]", "html")` | ✅ HTML → Markdown |
| `.pptx` | ❌ unsupported (parser missing) | ✅ |
| `.epub` | ❌ | ✅ |
| `.zip` | ❌ | ✅ (recurses) |
| Images (OCR / caption) | ❌ | ⚠️ optional, may require an external LLM |
| Audio (transcribe) | ❌ | ⚠️ optional |
| YouTube URL transcript | ❌ | ✅ |
| Browser rendering of a PDF/DOCX/XLSX | ✅ `pdfjs-dist` / `docx-preview` / `xlsx` | ❌ |
| Folder scan + tree | ✅ `vault.py` | ❌ |
| Side-by-side Compare | ✅ | ❌ |
| AI Ask flow | ✅ | ❌ |
| Search API | ✅ (basic; FTS5 on roadmap) | ❌ |
| Local UI | ✅ React | ❌ |

Plain reading: docs-workbench owns the *experience* layer; markitdown owns
the *extraction* layer.

## Where markitdown Could Slot In

The honest answer is "as an optional `FileParser` for the view-only
extensions, gated behind a feature flag." The parser registry already has
the right seams.

Current shape:

```python
PARSERS: dict[str, FileParser] = {
    ".md": MarkdownParser(),
    ".txt": TextParser(),
    ".pdf": ViewOnlyParser(".pdf", "pdf"),
    ".docx": ViewOnlyParser(".docx", "docx"),
    ".xlsx": ViewOnlyParser(".xlsx", "spreadsheet"),
    ".csv": ViewOnlyParser(".csv", "spreadsheet"),
    ".html": ViewOnlyParser(".html", "html"),
    ".htm": ViewOnlyParser(".htm", "html"),
}
```

Possible shape with an opt-in `MarkitdownParser`:

```python
class MarkitdownParser(FileParser):
    """Convert non-text files to Markdown for indexing/Ask, while still
    letting the frontend render the original via its existing viewer."""

    def parse(self, path: Path) -> FileParseResult:
        # 1. Convert with markitdown → markdown_text
        # 2. Return text=markdown_text, renderer=existing_view_renderer
        # 3. (Optional) cache by path + mtime hash
        ...
```

What the seam unlocks:

- Search across PDFs, DOCX, XLSX, PPTX, etc. (FTS5 plan already in the
  roadmap becomes meaningful for non-markdown files).
- AI Ask can see the text of those files instead of skipping them.
- Compare can diff a PDF section against a markdown section, by text.
- The frontend viewer does not have to change — the existing
  `pdfjs-dist` / `docx-preview` / SheetJS path stays for visual reading.
  The Markdown is the *index/Ask* content, not the *display* content.

## Tradeoffs To Decide Before Adopting

- **Dependency weight.** `markitdown` is a substantial Python dep with many
  transitive packages (PDF, DOCX, PPTX libs, optional Whisper, optional
  Azure / OpenAI clients). Adding it as an unconditional dep is heavy.
  Recommended: install as an optional `uv` extra (e.g. `docs-workbench-api[markitdown]`)
  and have the parser fall back to `ViewOnlyParser` when the import fails.
- **LLM-assisted features.** Some markitdown converters (image
  captioning) optionally call an external LLM. Default-off is mandatory
  for a `localhost / Auth: None` product. The settings story should refuse
  to enable LLM-assisted conversion unless the user explicitly opts in
  via env var, alongside the existing Ask provider config.
- **Determinism / freshness.** Conversion is non-trivial; output should be
  cached keyed on `(path, mtime, file_size, markitdown_version)` to avoid
  re-converting on every read.
- **Failure mode.** If conversion fails or times out, the file must still be
  readable in the browser. The parser must degrade to view-only and surface
  the failure as renderer metadata, not as a hard error.
- **Security.** ZIP / EPUB / HTML conversion can pull in arbitrary content.
  The existing `vault.safe_path` boundary still applies on the *input*
  side, but the *output* Markdown should run through the same sanitization
  the frontend already does (`dompurify` after `markdown-it`).
- **Licensing.** Confirm `markitdown`'s license is compatible with this
  repo before adding it.

## Non-Goals

- Replacing the existing frontend viewers. `pdfjs-dist` / `docx-preview` /
  SheetJS continue to handle visual rendering — markitdown's Markdown is
  not pixel-faithful and would degrade the reading experience.
- Adopting markitdown as a hard dependency. It must be optional.
- Enabling LLM-assisted conversion by default. Off unless explicitly opted
  into.
- Becoming a markitdown-style CLI. docs-workbench is a UI; conversion
  belongs behind the existing read/search/Ask APIs.

## Recommendation

1. **Treat markitdown as the missing extraction layer.** Not a competitor —
   the layer that turns view-only files into searchable, Ask-able text.
2. **Open an ADR before adoption** ("ADR-00x: optional markitdown
   extraction for non-text files") covering: optional install, cache
   strategy, fall-back to view-only, LLM-conversion default-off.
3. **Sequenced rollout** (each as its own session under the AI docs policy):
   1. S: spike — install `markitdown` in a throwaway env, run it over a
      few representative `ai_docs/` PDFs and the project's DOCX/XLSX
      samples, record output quality.
   2. S: implement `MarkitdownParser` as an optional drop-in that returns
      text plus the existing renderer kind, with a `mtime` cache.
   3. S: wire search and Ask to use the extracted text. Frontend rendering
      unchanged.
   4. S: documentation pass — `setup-guide.md` (optional extra),
      `api-contracts.md` (no schema change if `extension` and `renderer`
      stay; `text` simply becomes non-empty for view-only types when the
      extra is installed), `prd.md` (note that non-markdown files become
      searchable when the extra is enabled).
4. **If the spike fails** (extraction quality too low for the actual
   `ai_docs/` corpus, or dependency weight too high), close as a Won't-Now
   in `DECISIONS.md` and revisit later.

## Open Questions

- Which file types actually appear in real `ai_docs/` and target folders?
  If the corpus is ~95% markdown, the integration value is mostly
  speculative — a quick `find` over a few representative folders would
  settle this before any code.
- Does the existing Ask flow already chunk/embed text, and how would
  extracted Markdown be fed to it without reshaping the chunker?
- Should extracted Markdown be visible to the user (e.g. a toggle to view
  the "extracted text" alongside the rendered PDF), or kept as a backend
  index only?

## References

- `apps/api/docs_workbench_api/file_parsers/__init__.py` — current
  parser registry (verified 2026-05-18).
- `apps/api/docs_workbench_api/file_parsers/view_only.py` — current
  view-only parser shape.
- `apps/web/package.json` — current frontend renderers (`pdfjs-dist`,
  `docx-preview`, `xlsx`, `markdown-it`, `dompurify`).
- `docs/2-architecture/system-design.md`, `docs/2-architecture/api-contracts.md` —
  renderer contract.
- Companion discussion:
  [`./docs-tools-and-mdx-comparison.md`](./docs-tools-and-mdx-comparison.md).
- External: `https://github.com/microsoft/markitdown` (verify current
  feature set before commitment).
