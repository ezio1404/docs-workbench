# ai_docs

Durable memory of AI-assisted work on this repo: what was produced, what broke,
what was decided, and what is still open.

Canonical routing rules live in
[`docs/3-dev/ai-documentation-policy.md`](../docs/3-dev/ai-documentation-policy.md).
This README is the short version.

## Purpose

`ai_docs/` documents AI responses and results, bugs found, concerns, ideas,
discussions, and case studies of difficult bugs. Some discussions are promoted
into a roadmap. A roadmap is direction and sequencing; it does not start
implementation until a specific phase is selected.

## Buckets

| Bucket | What it holds |
|---|---|
| [`_ONGOING/`](./_ONGOING/) | Roadmaps and phase plans for tracks that still have open phases. One folder per track. |
| [`_DONE/`](./_DONE/) | The same folders for closed tracks. Move a track here when its last phase closes; `ROADMAP.md` §3 holds the status. |
| [`closeouts/`](./closeouts/) | AI response / session results. Default destination for meaningful work. |
| [`bugs/`](./bugs/) | Durable bug records that need evidence or cross-session memory. |
| [`concerns/`](./concerns/) | Unresolved risks and revisit-worthy tradeoffs that should not be buried in a closeout. |
| [`discussions/`](./discussions/) | Ideas and durable guidance from product, workflow, or implementation conversations. |
| [`case-studies/`](./case-studies/) | Narratives of hard-to-fix bugs and completed workflows. |
| [`refactors/`](./refactors/) | Major refactor plans and notes. |
| [`performance/`](./performance/) | Performance investigations. |
| [`reviews/`](./reviews/) | Saved AI opinions, critiques, ratings, and CPO/CTO/CFO passes from Codex, Claude Code, Gemini, or other chats. |
| [`validation/`](./validation/) | Subagent validation packs and evidence-checking runs produced by AI orchestration, one dated file per report. Keep these separate from opinion reviews. |
| [`handoffs/`](./handoffs/) | Multi-session continuation details. |
| [`_ARCHIVE/`](./_ARCHIVE/README.md) | Retired files, read-only: old living-state files, the old ledgers, and the unused project scaffold. Track status is in the root `ROADMAP.md` §3. |

Project-level decisions go to `DECISIONS.md`; lasting architecture decisions go
to `docs/2-architecture/adr/`.

## Promotion Path: Discussion → Roadmap → Phase Plan

A discussion becomes a roadmap when it has a clear user, value, scope, and
acceptance signal. A roadmap becomes implementation only after one phase is
selected and narrowed into a phase plan. Make the trail visible:

1. **On the discussion doc**, near the top, set a status line:

   ```
   Status: Idea | Under discussion | Promotion queue | Promoted | Parked | Rejected
   Area: Frontend | Backend | Architecture | AI | Product | Process
   Touches: Frontend, Backend
   ```

   When `Promoted`, append the roadmap section it landed in, e.g.
   `Promoted: ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md §4 Search-4`.

   Use `Frontend` when the acceptance signal is mostly user-facing app
   behavior or `apps/web` work. Use `Backend` for API, vault, parser, search,
   persistence, or security-boundary work. Use `Architecture` when the topic
   changes data ownership, runtime/framework choices, storage shape, contracts,
   or multiple subsystems. Use `AI` when the topic is about Ask, agents,
   model/tooling behavior, AI memory, AI validation, prompt/context packing, or
   AI-assisted workflow.

   For folders or files whose subject matter is AI-specific, prefix the local
   slug with `ai_`, for example `_promotion-queue/ai_context-memory.md`.
   Do not add `ai_` only because an AI agent wrote the note; `ai_docs/` already
   carries that meaning.

   If a discussion is ready to be evaluated for roadmap promotion but has not
   landed yet, an optional folder name is `discussions/_promotion-queue/`.
   Once promoted, move it to `discussions/_promoted/`, keep `Status: Promoted`,
   and link to the active source-of-truth artifact.

2. **On the roadmap**, when it originates from a discussion, add one line near
   the top:

   ```
   Promoted from: ai_docs/discussions/_promoted/<file>.md
   ```

3. **When a phase is selected**, create a narrower phase plan. Use
   `roadmap` for the product direction and `plan` for a selected execution
   slice. Example:

   ```text
   ai_docs/_ONGOING/<topic>-roadmap.md
   ai_docs/_ONGOING/<topic>/phase-01-<phase-name>-plan.md
   ```

4. **In `NOW.md`** (Current Focus) and **`NEXT.md`** (the queue), reference the
   selected roadmap or phase plan, not the originating discussion. The roadmap
   is the bridge from durable discussion to execution.

5. **After acceptance**, add a closeout in `closeouts/` and update the track's
   row in the root `ROADMAP.md` §3, linking the plan and the closeout. Move the
   track folder to `_DONE/` when its last phase closes.

### Naming Vocabulary

| Term | Use for |
|---|---|
| `Discussion` | Durable context or reasoning. It is not execution authority. |
| `Roadmap` | Promoted direction, sequencing, and phase choices. Use this instead of unfinished-work wording for direction that has not been selected. |
| `Phase plan` | A selected execution slice with target files, steps, acceptance gates, and verification. |
| `Active` | The phase currently being implemented. |
| `Blocked` | A phase that cannot proceed until a dependency or decision lands. |
| `Deferred` | A phase intentionally postponed. |
| `Complete` | Verified and closed with a closeout. |

Avoid labeling promoted direction as unfinished or unstarted. If the work is
direction and sequencing, call it a roadmap. Reserve `Blocked`, `Deferred`, and
`Complete` for phase ledgers or execution-status tables.

## Conventions

- Filenames begin with `YYYY-MM-DD-` when the doc captures a moment in time
  (closeouts, case studies, reviews, validation packs). Topic-only docs
  (strategies, durable discussions) may omit the date.
- Preserve historical docs. Add new files instead of overwriting prior
  artifacts; mark the older one Superseded at its top.
- One topic per file. Link related docs with relative paths.

## Out of scope

- Render fixtures are not docs. They live in `tests/fixtures/markdown-vault/`
  (moved out of `ai_docs/__test/` on 2026-12-23); scan that folder as its own
  vault to use them.
- Do not log every fix or one-turn issue. The routing policy thresholds in
  `docs/3-dev/ai-documentation-policy.md` decide whether a file is warranted.
