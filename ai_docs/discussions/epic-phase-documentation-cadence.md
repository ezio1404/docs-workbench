# Epic And Phase Documentation Cadence

Date: 2026-05-18 (Asia/Manila)
Status: Guidance

## Current Decision

Use one durable source of truth for an epic, then write compact notes around
meaningful work sessions and phase boundaries. Do not create one document for
every checklist item inside a phase unless that item creates a durable bug,
concern, decision, handoff, refactor note, performance finding, review, or ADR.

The default shape is:

```text
1 epic source of truth
+ compact closeouts for meaningful sessions
+ phase summaries when a phase reaches a real status boundary
+ specialized docs only for durable exceptions
```

## Product Reason

The goal is useful memory, not transcript storage. A future agent or maintainer
should be able to answer these questions quickly:

- What is the epic?
- Which phase are we in?
- What changed in the last meaningful session?
- What evidence proves a phase is done or still incomplete?
- Which risks, decisions, or handoffs need special attention?

If every small checklist item becomes its own Markdown file, the important
state becomes harder to find. If only the final epic result is documented,
multi-session work loses evidence and handoff quality.

## Documentation Units

| Unit | Document it when | Destination |
|---|---|---|
| Epic | The work has multiple phases, modules, or sessions. | One source-of-truth plan/status doc in the appropriate `ai_docs/` folder, or a status row in `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` when it is only a tracked workstream. |
| Phase | The phase starts, completes, is blocked, or changes scope. | A section in the epic doc, a phase summary, or a compact closeout. |
| Meaningful session | The session changes code, docs, workflow, product state, architecture state, verification state, or a durable decision. | `ai_docs/closeouts/YYYY-MM-DD-short-title.md`. |
| Checklist item | The item is just one step inside the phase. | Usually no separate doc; include it in the phase summary or epic status. |
| Durable bug | The bug needs evidence, follow-up, or cross-session memory. | `ai_docs/bugs/`. |
| Durable concern or risk | The risk should be revisited instead of buried in a closeout. | `ai_docs/concerns/`. |
| Multi-session continuation | The next agent needs operational steps, commands, or validation sequence. | `ai_docs/handoffs/`. |
| Lightweight decision | The decision is accepted but too small for an ADR. | `DECISIONS.md`. |
| Lasting architecture decision | The decision has durable architecture consequences. | `docs/2-architecture/adr/`. |

## Epic Pattern

Use this pattern for large work:

```text
ai_docs/<bucket>/<epic-or-track-name>.md
ai_docs/closeouts/YYYY-MM-DD-<phase-or-session>.md
ai_docs/handoffs/YYYY-MM-DD-<continuation>.md        # only if needed
ai_docs/concerns/YYYY-MM-DD-<risk>.md               # only if needed
DECISIONS.md or docs/2-architecture/adr/...         # only if needed
```

Good epic source-of-truth examples include:

- a refactor note under `ai_docs/refactors/`,
- a performance track under `ai_docs/performance/`,
- a case-study or completed workflow narrative under `ai_docs/case-studies/`,
- a tracker row in `ai_docs/_ARCHIVE/tracking/implementation-ledger.md` when the
  work only needs status tracking.

## Phase Pattern

A phase is not a folder full of every small task. A phase is a coherent unit of
delivery with a goal and evidence.

For a phase, record:

- the phase goal,
- what changed,
- what was verified,
- what remains,
- whether the phase is complete, partial, or blocked.

A collection of completed checklist items can be summarized as one phase result
when the items belong to the same phase goal. Do not mark a phase complete until
the verification evidence for that phase actually passed.

## Session Pattern

The closeout is the default session memory. It should stay compact:

- scope,
- changed files,
- verification,
- source of truth,
- remaining risk.

For a session that implements one phase, one closeout can also act as the phase
summary. For a session that only completes part of a phase, the closeout should
say the phase is partial and name the remaining work.

## Example

```text
Epic:
  ai_docs/performance/reader-performance-integrated-strategy.md

Phase results:
  ai_docs/performance/reader-performance-track/phase-results.md

Session or phase closeouts:
  ai_docs/closeouts/2026-05-18-reader-phase-1.md
  ai_docs/closeouts/2026-05-19-reader-phase-2.md

Exceptions only when needed:
  ai_docs/concerns/reader-cache-staleness-risk.md
  DECISIONS.md
  docs/2-architecture/adr/...
```

## Rule Of Thumb

- If it explains the whole workstream, make or update the epic source of truth.
- If it records what happened in a meaningful work session, write one compact
  closeout.
- If it proves a phase boundary, summarize the phase once.
- If it is just a checklist item, fold it into the phase summary.
- If it is durable risk, bug, decision, refactor, performance, review, or
  handoff material, route it to the specialized folder.

## Source Of Truth

- `docs/3-dev/ai-documentation-policy.md` defines the routing policy.
- `.agent/skills/ai-documentation-policy/SKILL.md` defines the agent procedure.
- `ai_docs/closeouts/README.md` defines the closeout bucket.
- `ai_docs/performance/2026-05-16-reader-performance-integrated-strategy.md`
  shows an epic/track-style source of truth.
- `ai_docs/performance/reader-performance-track/phase-results.md` shows compact
  phase result summarization.
