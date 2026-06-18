# `dw` CLI as the substrate for NotebookLM-style synthesis + an ideas canvas

Date: 2026-06-13
Status: Discussion (follow-up to ZenNotes-evolution Phase 4)
Origin: `ai_docs/_ONGOING/zennotes-evolution/PHASE-4-cli-and-ripgrep.md` exit
criteria ("A follow-up discussion doc maps NotebookLM-style synthesis + canvas
onto `dw` + Ask")

## Why this doc exists

Phase 4 shipped two additive surfaces: a ripgrep-backed exact/regex search mode
and the `dw` CLI. The CLI was always intended as more than a convenience — it is
the **scriptable, pipe-friendly contract over the vault** that future
agent-facing features stand on, the role ZenNotes' `zen` CLI + MCP server play.
This doc records how the two not-yet-built features (NotebookLM-style synthesis,
and an ideas canvas) are expected to compose onto `dw` + the existing Ask
workspace, so the CLI's shape was designed with them in mind rather than
retrofitted later.

## What `dw` gives these features today

- **A stable, documented contract.** Every command has a `--json` envelope and a
  fixed exit-code table (`apps/cli/README.md`). Agents can branch on exit codes
  (3 = API down, 4 = write conflict) instead of scraping prose.
- **One write path.** `dw` is API-only by decision: `dw append` goes through
  `POST /api/files/write` (mtime-checked), so anything an agent writes is
  indexed and vault-logged exactly like a human edit. No second source of truth.
- **Both search backends.** `dw search` (FTS5 ranked) and `dw search --regex` /
  `--exact` (ripgrep line search) cover both "what's relevant" and "where
  exactly" — synthesis needs the first, citation/grounding needs the second.
- **Read + structure.** `dw read`, `dw list`, `dw tags`, `dw backlinks` expose
  the graph an agent needs to gather a working set without bespoke endpoints.

## NotebookLM-style synthesis (sketch, not a commitment)

The shape: pick a working set of documents → ask grounded questions → get
answers with citations back to specific lines.

- **Gather**: `dw search <q> --json` and `dw tags <t>` to assemble a candidate
  set; `dw list <folder>` for explicit folders. The set is just a list of paths.
- **Ground**: `dw read <path>` for content; `dw search --regex` to locate exact
  quote lines for citations (the rg backend already returns line + char-offset
  highlights, which is what a citation chip needs).
- **Synthesize**: the existing Ask workspace already runs an agent over included
  paths; synthesis is Ask with a larger, query-assembled working set plus a
  citation-rendering step. No new write surface required for read-only Q&A.
- **Capture (optional)**: a synthesis worth keeping is written back with
  `dw append` (or a future `dw write`), so it lands in the vault and the index
  like any note — closing the loop without a parallel store.

Open questions: citation anchoring (reuse the Phase 2 annotation-anchor
prefix/text/suffix model?), working-set persistence (saved sets already exist in
Search — reuse vs. a new concept), and token budgeting for large sets.

## Ideas canvas (sketch)

A spatial canvas of cards (documents, search results, synthesis outputs) with
links between them — the "ideas" surface ZenNotes gestures at.

- Cards are vault-backed: a card references a path (`dw read`) or a saved query
  (`dw search`), so the canvas is a *view*, not a separate datastore.
- Edges can mirror real backlinks (`dw backlinks`) and/or be canvas-only
  annotations persisted in a sidecar (same pattern as annotations/bookmarks).
- An agent can populate or rearrange the canvas through `dw` exactly as a human
  would, because the canvas reads/writes only through the same API contract.

This is deliberately the least-defined piece and should get its own PRD/spec
before any code.

## Recommendation

Treat `dw` as frozen-enough to build on: its `--json` envelopes and exit codes
are now documented and tested. Synthesis is the nearer-term, lower-risk follow
(it's mostly read-side + Ask reuse); the canvas needs a product decision first
(CPO before CTO). Neither is a Phase in the ZenNotes plan — they sit on top of
it, as the README already states.
