# NotebookLM-Inspired Product Path

## Current Decision

docs-workbench should become NotebookLM-inspired, not a full NotebookLM clone.

The right direction is a local-first source-grounded knowledge workbench:

```text
Sources | Reader | Compare | Chat | Studio | Notes
```

## Product Reason

NotebookLM's useful pattern is not just chat. The useful pattern is:

1. choose sources
2. ask source-grounded questions
3. receive citations
4. save useful outputs
5. generate study or briefing artifacts from selected sources

docs-workbench can do this locally with project files while preserving explicit
source paths and local AI CLI boundaries.

## Current Repo Fit

docs-workbench already has pieces that map well to a NotebookLM-style product:

| Existing Piece | NotebookLM-Style Role |
|---|---|
| Reader | Source viewer |
| Compare | Multi-source comparison |
| Search | Source discovery |
| AI prompt pack | Grounded context builder |
| AI sessions | Chat history |
| `.airead/memory` | Saved per-source memory |
| View-only files | Future extracted sources |
| Image assets | Visual source evidence |

## Recommended Product Shape

### Sources

Purpose:

- show all supported documents and assets
- let user select/deselect sources for Chat and Studio
- show extraction/index status later

Benefits:

- makes AI context explicit
- avoids accidentally asking across the whole vault
- supports source sets similar to a notebook

### Reader

Purpose:

- read one source
- inspect headings, metadata, links, images, and citations
- open view-only files

Benefits:

- preserves the current docs-reader strength
- gives citations a place to navigate back to

### Compare

Purpose:

- compare same-name sibling files
- support side-by-side, diff, headings, and table modes

Benefits:

- remains better than NotebookLM for agent-output comparison
- fits the existing source folder workflow

### Chat

Purpose:

- ask questions against selected sources
- show included paths
- show citations
- save useful answers to Notes

Benefits:

- source-grounded Q&A
- local control
- less context ambiguity

### Studio

Purpose:

- generate structured artifacts from selected sources

Good first artifacts:

- briefing
- FAQ
- timeline
- glossary
- action items
- study guide
- flashcards

Benefits:

- creates durable outputs instead of one-off chat responses
- supports onboarding and review workflows
- can save generated Markdown back into `.airead/` or a visible notes folder

### Notes

Purpose:

- collect saved AI answers
- collect human notes
- show generated Studio artifacts
- optionally stamp selected insights into source docs later

Benefits:

- keeps source files unchanged by default
- gives the user a stable knowledge trail

## Implementation Path

### Phase 1: Source Sets

Add selected-source state:

- selected paths
- source-set name
- included/excluded status
- summary of token/character size

### Phase 2: Citation Contract

Every answer should cite:

- path
- renderer
- heading or page
- line range when available
- snippet

### Phase 3: Chat Workspace

Promote the current AI drawer into a workspace tab:

- selected source list
- prompt editor
- preview pack
- run action
- session history
- citations
- memory toggle

### Phase 4: Studio Artifacts

Generate Markdown artifacts from selected sources:

- briefing
- FAQ
- timeline
- glossary
- action items
- study guide
- flashcards

### Phase 5: Extraction And Retrieval

Add:

- Docling extraction lane
- RapidOCR fallback lane
- SQLite FTS
- optional embeddings later

## Non-Goals

- Do not require hosted provider APIs.
- Do not hide source paths.
- Do not make AI mandatory for reading docs.
- Do not replace Compare with generic chat.
- Do not make public sharing or account management part of the local MVP.

## Repo Evidence

- `docs/2-architecture/headless-ai-cli-memory-plan.md` defines explicit Reader
  and Compare context packing and local CLI-only agent execution.
- `apps/api/docs_workbench_api/ai_context.py` currently validates AI context
  mode, included paths, sidecar memory, and explicit omissions.
- `docs/2-architecture/system-design.md` keeps the filesystem as the source of
  truth and the MVP local-only.
- `docs/1-product/ai-docs-reader-docusaurus-prd.md` already defines Reader,
  Compare, search, local CLI agent support, and Docusaurus-style navigation.
