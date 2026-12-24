# Local Knowledge Workbench Roadmap

Date: 2026-06-08 (Asia/Manila)
Status: Roadmap
Promoted from:
`ai_docs/discussions/_promoted/2026-06-08-local-knowledge-workbench-direction.md`

Status check 2026-12-23: this is the north-star direction, not the status
roadmap. Phases 1, 2, 3 and 7 shipped; 4, 5 and 6 are partly done. Status and
order now live in `ROADMAP.md` §3.2 and `NEXT.md`. The direction below still holds.

## Roadmap Thesis

Docs Workbench should remain a local-first docs reader, but the next direction is
to become a local knowledge workbench:

- fast reader for Markdown, text, and view-only project documents,
- separate read-only editor-style and preview viewer page for source inspection,
- searchable local corpus with durable sidecars,
- version-aware comparison of project docs,
- extraction lane for PDFs, DOCX, spreadsheets, HTML, and images,
- citation-first retrieval for grounded Ask / AI answers,
- visual source board for moodboards, source maps, annotations, and AI-assisted
  object creation,
- exportable bundles, history, annotations, recents, pins, and memory.

The product framing is:

> Local-first NotebookLM-style workbench for project docs, with stronger source
> control, sidecars, citations, and developer workflow integration.

## Current Foundation

- FE upgrade work has completed the major reader/query/router/cache groundwork.
  In the separate FE upgrade ledger, FE Phase 0-3, 5, and 6 are complete; FE
  Phase 4 remains in compatibility soak; later operational-route and hardening
  items are blocked on backend route data and version guards.
- DB Phase 1 and Phase 2 are complete: durable SQLite FTS5 Search-4 and
  document versioning are available.
- BE lightweight work has shipped several workbench-native surfaces: health,
  tags/frontmatter, backlinks, recents/pins, git history/blame, file ops, memory
  promotion, path hardening, vault token enforcement, share bundle export, and
  vault logging.
- ADR-004 accepts the extraction lane behind optional `[docling]`, `[ocr]`, and
  `[markitdown]` extras. Heavy parsing remains opt-in.

## Product Principles

1. Keep the default install local-first and small.
2. Treat source files plus `.airead/` sidecars as the durable default truth.
3. Make citations and version tokens explicit before optimistic or AI-heavy UX.
4. Keep editor-like surfaces read-only until source-save semantics, version
   guards, and sidecar rewrite behavior are explicitly designed.
5. Promote view-only text only through explicit extraction sidecars.
6. Add Postgres, pgvector, Celery, or Redis only after evidence shows the local
   SQLite / sidecar tier is insufficient.
7. Treat visual board AI actions as proposed structured operations, not
   arbitrary code execution.

## Documentation Naming

This file is a **roadmap**: promoted direction, sequencing, and phase choices.
It is not a phase plan and does not start implementation.

Use this naming model:

| Artifact | Role |
|---|---|
| `Discussion` | Durable context and rationale. |
| `Roadmap` | Promoted direction and sequencing. |
| `Phase Plan` | A selected execution slice with target files, steps, acceptance gates, and verification. |
| `Closeout` | Evidence and summary after completed work. |

If a phase is selected later, create a separate phase plan under a topic folder,
for example:

```text
ai_docs/_ONGOING/local-knowledge-workbench/phase-01-version-aware-compare-plan.md
```

Do not rename this roadmap into a plan; plans are narrower execution artifacts.

## Phase 0 - Roadmap Hygiene

Goal: make the current direction easy to resume without stale-state confusion.

Scope:

- Treat this roadmap as the promoted direction artifact.
- Keep the upgrade-plan phase ledger as the execution-status authority for
  FE / BE / DB phase counts.
- Update living state only when a specific roadmap phase becomes active.
- Do not reopen completed FE or DB phases without a concrete regression.

Exit criteria:

- Future agents can find this roadmap from the promoted discussion.
- A selected implementation phase names its source artifact, expected files, and
  verification gate before code work begins.

## Phase 1 - Version-Aware Compare

Goal: make document history and sibling revisions first-class.

Why first:

- It is the most direct non-heavy next product step.
- It is a known blocker for frontend operational-route work.
- It aligns with the workbench identity: source control and document evolution,
  not just reading one file at a time.

Scope:

- Decide the version heuristic for date-prefixed siblings such as
  `2026-05-17-topic.md` and `2026-05-18-topic.md`.
- Define the vault-level config shape for enabling or tuning that heuristic.
- Add backend version discovery APIs only after the heuristic is documented.
- Keep existing path-based Compare behavior unchanged until the version mode is
  explicitly selected.

Exit criteria:

- A user can identify versions of one logical document.
- Compare can open a version pair without confusing unrelated same-name files.
- The version-aware Compare config is documented and test-covered.

## Phase 2 - Read-Only Editor And Preview Page

Goal: provide a separate page for source inspection with editor-style and
rendered preview modes, without enabling in-app saves.

Why this is separate:

- It keeps Reader focused on daily reading, annotations, search handoff, and
  workspace continuity.
- It avoids turning the product into a source editor before save/version
  semantics are safe.
- It gives Markdown and text files a clearer inspection workflow: raw source on
  one side or mode, rendered preview on the other.

Scope:

- Add a future standalone route/page for read-only source inspection.
- Provide editor-style viewing for raw Markdown/text/source content.
- Provide rendered preview mode for the same document.
- Make the no-save boundary visible in the product model: the first version is
  a viewer only.
- Keep file saving, writeback, conflict handling, and sidecar rewrites out of
  scope for this roadmap phase.

Exit criteria:

- A user can open a document in the separate page and switch between raw
  editor-style view and rendered preview.
- There is no save button, autosave, file mutation, or source rewrite path.
- Reader behavior remains unchanged.

## Phase 3 - Extraction Lane

Goal: make view-only formats searchable, citable, and Ask-able without making
heavy parsers mandatory.

Scope:

- Implement the ADR-004 extraction lane behind optional extras:
  `[docling]`, `[ocr]`, and `[markitdown]`.
- Write extracted Markdown and structured artifacts into `.airead/cache/`.
- Run extraction through a process-isolated worker model, not FastAPI
  `BackgroundTasks`.
- Track extraction work through a local job ledger.
- Preserve `ViewOnlyParser` fallback when optional extras are not installed.

Exit criteria:

- Extracted sidecars can be indexed and inspected.
- Search results and future citations carry parser engine and confidence.
- Heavy dependencies remain opt-in and are not installed by default.

## Phase 4 - Citation-First Retrieval

Goal: make Ask and future Studio features source-grounded by default.

Scope:

- Add a retrieval API that returns citation rows before generating answers.
- Use stable fields: path, heading, line range, page, snippet, engine,
  confidence, rank, and version token where available.
- Share scope vocabulary with Search so current document, folder, compare set,
  and selected source sets do not drift.
- Keep semantic/vector retrieval optional until lexical retrieval is proven
  insufficient.

Exit criteria:

- Ask can cite back to concrete source locations.
- Extracted content and Markdown content use the same citation contract.
- Failed or unbound citations fail closed instead of becoming vague prose.

## Phase 5 - FE Operational Routes

Goal: expose operational route pages only after backend data exists.

Scope:

- Start frontend operational-route work after backend prerequisites are in
  motion or available.
- Route candidates: `/indexing`, `/documents/$documentId`, and extraction/job
  status surfaces.
- Keep route loaders scoped to route-owned data; do not move provider-owned
  sidecar fetching without a clear payoff.

Exit criteria:

- Operational pages render from backend read models.
- Route compatibility remains green.
- Existing reader, search, compare, and ask flows do not regress.

## Phase 6 - Grounded Ask And Studio

Goal: turn grounded retrieval into useful work products.

Scope:

- Add Ask citation anchors and context-pack transparency.
- Add Studio generators only after citation resolution is strict enough to
  reject unbound answers.
- Keep local CLI agents optional and keep non-AI reader/search/compare flows
  independent.

Exit criteria:

- Ask answers show inspectable source context and clickable citations.
- Studio outputs require citations.
- Users can distinguish Markdown-verbatim citations from OCR-derived citations.

## Phase 7 - Visual Source Board

Goal: create a separate canvas workspace for arranging sources, images, notes,
annotations, relationships, and AI-generated board objects on one large
whiteboard.

Why this is separate:

- It is a major workflow beside Reader, Compare, Search, and Ask.
- It is closer to a source moodboard / visual research board than a Figma clone.
- It needs its own interaction model, persistence model, and AI command model.

Product shape:

```text
Left column    Source and asset list
Center         Infinite board / canvas
Right column   Inspector, important tools, selected-object details, AI helper
Floating bar   Board tools: select, shape, note, connector, image/source card
Bottom panel   Assistant Console for board commands, logs, and proposed changes
```

Scope:

- Add a future standalone board route/workspace.
- Represent docs, images, search results, citations, annotations, and notes as
  board objects.
- Support visual relationships through connectors, groups, highlights, and
  layout regions.
- Use a terminal-like **Assistant Console** for natural-language board commands
  before adding any real shell terminal.
- Let AI create proposed board operations such as source cards, clusters, notes,
  connectors, and summaries.
- Require user review before applying AI-generated board operations.
- Persist boards later as `.airead/boards/<board>.json` sidecars.

Recommended technical direction:

- Use TypeScript + React in the existing Vite app.
- Prefer a canvas SDK that supports custom source cards and application-owned
  object types. `tldraw` is the stronger long-term fit for custom docs-workbench
  board objects; Excalidraw is better only for a fast sketch-board MVP.
- Keep Python/FastAPI for board persistence, asset loading, and AI command
  endpoints.
- Treat `xterm.js` as an optional later terminal mode. The first version should
  use an app-owned Assistant Console, not a real shell.

Natural-language object creation:

- User types an instruction in the Assistant Console.
- The AI service returns structured board operations, not arbitrary JavaScript.
- The UI previews operations before applying them.
- Every applied operation is recorded in board history.

Example operation model:

```json
{
  "operations": [
    {
      "type": "create_source_card",
      "path": "docs/2-architecture/system-design.md",
      "x": 120,
      "y": 80
    },
    {
      "type": "create_note",
      "text": "Cache invalidation concern",
      "x": 420,
      "y": 80
    },
    {
      "type": "connect",
      "from": "source-card-1",
      "to": "note-1"
    }
  ]
}
```

Exit criteria:

- A user can open a dedicated board workspace with left/right columns, central
  canvas, floating toolbar, and bottom Assistant Console.
- Source/image/note cards can be placed and connected on the board.
- Board save/load uses local `.airead/boards/` sidecars.
- AI-generated board changes are previewed before apply.
- No real local shell, command execution, or file mutation is introduced by the
  Assistant Console.

## Phase 8 - Hardening And Scale

Goal: raise confidence after the product shape stabilizes.

Scope:

- Expand API endpoint baseline tests and E2E smoke coverage.
- Add vault-scale indexing benchmarks.
- Add watcher / snapshot work when the file-operation lifecycle is settled.
- Consider Postgres / pgvector only with a documented SQLite bottleneck.
- Consider Celery / Redis only after the optional Postgres tier exists and the
  local process-pool worker is insufficient.

Exit criteria:

- CI or local smoke covers the core workflow.
- Performance claims are backed by representative-vault metrics.
- Optional infrastructure is justified by evidence, not by stack preference.

## Phase Selection Guidance

No phase is active from this document. When a phase is selected, create a
separate phase plan first.

Choose **Phase 1 - Version-Aware Compare** if a future session should avoid
heavy dependencies and still move the product direction forward.

Choose **Phase 2 - Read-Only Editor And Preview Page** if a future session
should add source/preview inspection without introducing save behavior.

Choose **Phase 3 - Extraction Lane** if a future session should unlock PDF /
DOCX / XLSX / HTML / image content for Search and Ask.

Choose **Phase 7 - Visual Source Board** if a future session should start the
separate whiteboard/moodboard workflow. Begin with a phase plan and an SDK
decision before any package is added.

Do not start frontend operational-route surfaces until backend route data exists
for the operational surfaces they need.
