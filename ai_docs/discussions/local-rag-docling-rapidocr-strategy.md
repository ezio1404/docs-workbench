# Local RAG, Docling, RapidOCR, LightRAG, And RAG-Anything Strategy

## Current Decision

docs-workbench should build a small custom local RAG layer first, then keep
LightRAG and RAG-Anything as optional advanced adapters.

The core product is still a local documentation reader. The filesystem remains
the source of truth, Reader and Compare stay explicit workflows, and AI context
must show exactly which files are included before any model or local CLI is
called.

## CPO View

### User

The primary user is a local developer or project owner reviewing project docs,
agent outputs, screenshots, PDFs, and generated notes.

### Problem

The app can read and compare files, but NotebookLM-style workflows need better
source selection, retrieval, citations, and extracted text from view-only files.
Without this, AI answers only work well for already-readable Markdown and text.

### Value

A local RAG layer would let the app answer questions across selected sources
while still preserving local control, transparent citations, and repository
grounding.

### Success Criteria

- A user can select a set of sources and ask questions across them.
- Answers cite exact local files, headings, line ranges, pages, or snippets.
- PDF, DOCX, image, and scanned-document text can be extracted into sidecar
  artifacts without modifying the original source.
- Search and AI context can reuse cached extraction artifacts.
- The app can run locally without requiring a hosted knowledge base.

### Non-Goals

- Do not replace the Reader and Compare workflows with a generic chat app.
- Do not make direct AI provider APIs mandatory.
- Do not make LightRAG, RAG-Anything, Docling, or OCR dependencies mandatory for
  the baseline reader.
- Do not store the only copy of generated knowledge in an opaque database.

## CTO View

### Layer Map

```text
Local files
  -> parser/OCR layer
     - existing Markdown parser
     - existing text parser
     - Docling for structured PDFs, DOCX, tables, and layout-rich documents
     - RapidOCR for image and scanned-document OCR fallback
  -> sidecar artifacts
     - .airead/cache/<source-path>.extracted.md
     - .airead/cache/<source-path>.tables.json
     - .airead/cache/<source-path>.citations.json
  -> retrieval layer
     - SQLite FTS first
     - embeddings later if measured search quality is not enough
     - LightRAG optional for graph/entity retrieval
     - RAG-Anything optional for multimodal experiments
  -> answer layer
     - explicit prompt pack
     - included source list
     - citations
     - local CLI or optional provider adapter
```

## Options

| Option | What It Is | Best For | Tradeoff |
|---|---|---|---|
| Custom local RAG | docs-workbench-owned retrieval and prompt packing | Local-first control, exact citations, tight UI integration | More implementation work |
| LightRAG | Graph/vector retrieval engine | Entity relationships, cross-document concepts, knowledge graph exploration | Higher indexing/model/storage complexity |
| RAG-Anything | Multimodal RAG framework built on LightRAG | Mixed PDFs, Office docs, images, tables, equations | Heavy dependency surface and stronger framework assumptions |
| Docling | Parser/converter layer | Structured document extraction from PDFs, Office docs, tables, layout | Parser only; still needs retrieval and answer layer |
| RapidOCR | OCR layer | Images, screenshots, scanned PDFs, fallback OCR | OCR only; still needs layout, retrieval, and citations |

## Recommended Path

### Phase 1: Custom Local RAG Foundation

Add a docs-workbench-owned retrieval foundation before adopting a heavy RAG
framework.

- Keep filesystem source of truth.
- Keep `.airead/` hidden from normal scan, search, and compare lists.
- Store extracted text and metadata in `.airead/cache/`.
- Add source-set selection for NotebookLM-style asking.
- Add citation objects before improving answer generation.
- Use SQLite FTS for fast local retrieval over Markdown, text, and extracted
  sidecar text.

### Phase 2: Docling Extraction Lane

Add Docling as a parser lane for documents that need better structure than the
current browser-side view-only rendering can provide.

Use it for:

- PDF text extraction.
- DOCX extraction.
- Tables.
- Page-aware text blocks.
- Layout-rich documents where citations need page or section context.

Do not use Docling as the default for plain Markdown or text.

### Phase 3: RapidOCR Fallback Lane

Add RapidOCR for image-heavy or scanned sources where Docling or native text
extraction is not enough.

Use it for:

- PNG, JPG, and screenshots.
- Scanned PDF pages.
- Image-only document evidence.
- Fallback extraction when structured parsers return weak text.

Keep OCR output visibly labeled as OCR-derived because it can contain errors.

### Phase 4: Embeddings

Add embeddings only after SQLite FTS has a real quality problem.

Embeddings are useful for:

- semantic search across differently worded content
- vague user questions
- source recommendation
- clustering related notes

But embeddings add model choice, vector dimensions, storage migration, and
re-indexing concerns.

### Phase 5: Optional LightRAG Adapter

Add LightRAG only when the product needs graph/entity retrieval.

Use it for:

- cross-document relationship questions
- entity-centric navigation
- knowledge graph exploration
- larger vaults where simple chunk retrieval is weak

Do not make it the baseline path. It has stronger LLM, embedding, reranker, and
storage expectations than the current local reader.

### Phase 6: Optional RAG-Anything Lab

Add RAG-Anything as a separate experiment or advanced mode, not as the first
implementation.

Use it for:

- multimodal RAG experiments
- text, image, table, and equation retrieval
- testing external parser pipelines against our custom artifacts
- comparing its output with docs-workbench's own extraction/cache design

The safest integration point is its content-list insertion style: docs-workbench
can keep owning parsing/caching and pass structured content lists into the
framework later.

## Citation Contract

Every AI answer should be able to point back to local evidence.

Minimum citation object:

```json
{
  "path": "reads/example.md",
  "renderer": "markdown",
  "heading": "Architecture",
  "line_start": 42,
  "line_end": 58,
  "page": null,
  "snippet": "The backend scans the selected docs vault..."
}
```

For PDFs and extracted documents, `page` should be filled when available. For
OCR-derived text, the citation should include the OCR engine and confidence if
the parser provides it.

## Sidecar Storage Shape

```text
ai_docs/
|-- reads/example.md
`-- .airead/
    |-- memory/
    |   `-- reads/example.md.chat.md
    |-- cache/
    |   |-- reads/example.md.extracted.md
    |   |-- reports/brief.pdf.extracted.md
    |   |-- reports/brief.pdf.tables.json
    |   `-- screenshots/app.png.ocr.md
    `-- index/
        |-- search.sqlite3
        `-- manifest.json
```

The sidecar cache is derived data. The original file remains the durable source.

## Why Not Start With LightRAG

LightRAG is useful, but it is not the parser/OCR layer. It also adds indexing,
LLM, embedding, reranker, and storage decisions before docs-workbench has a
stable citation and source-set contract.

Starting with LightRAG would risk hiding the most important product behavior:
what source was used, what text was extracted, and why an answer is grounded.

## Why Not Start With RAG-Anything

RAG-Anything is closer to the multimodal NotebookLM direction, but it brings a
larger pipeline. That is useful for experiments, but risky as the core product
path because docs-workbench already has its own local vault, Reader, Compare,
AI prompt packing, and `.airead/` memory/cache direction.

Use RAG-Anything after the app has its own source and citation model, then
compare its multimodal results against our controlled parser lanes.

## Practical Product Shape

The NotebookLM-inspired product should evolve toward:

```text
Sources | Reader | Compare | Chat | Studio | Notes
```

- Sources: selected source set for retrieval and AI context.
- Reader: current file reading and citations.
- Compare: sibling document comparison.
- Chat: source-grounded Q&A.
- Studio: generated artifacts such as briefing, FAQ, timeline, glossary,
  study guide, and flashcards.
- Notes: saved AI answers and human notes.

## External References

- LightRAG: https://github.com/HKUDS/LightRAG
- RAG-Anything: https://github.com/HKUDS/RAG-Anything
- LightRAG paper page: https://huggingface.co/papers/2410.05779

## Repo Evidence

- `docs/2-architecture/system-design.md` currently defines docs-workbench as a
  local filesystem-backed reader with no database for MVP.
- `docs/2-architecture/headless-ai-cli-memory-plan.md` already defines
  `.airead/` as the sidecar location for memory, annotations, and extracted
  cache.
- `apps/api/docs_workbench_api/ai_context.py` currently packs Reader or Compare
  context explicitly and rejects view-only files for AI context.
- `pyproject.toml` currently keeps the backend dependency set small:
  FastAPI and Uvicorn for runtime, pytest/httpx for development.
