# NOW

Use this file for the current project focus. Keep it short enough for an agent
to read at the start of every session.

## Current Focus (2026-05-18)

- **P1 — Dimension roadmap execution.** Source of truth:
  `ai_docs/2026-05-17-path-to-4-and-5-per-dimension.md`.
- **P2 — Companion rating snapshot.** Use
  `ai_docs/2026-05-17-project-rating-and-suggested-topics.md` to understand
  the current scores before selecting a phase.
- **P3 — Validation evidence.** Check
  `ai_docs/validation-2026-05-17/2026-05-17-validation-perf-tests-docs.md`
  when working on performance, tests, docs/process, or CI claims.

Recommended first lane from the roadmap sequencing is **§7 Implementation
quality**, especially Quality-1 through Quality-4 component/provider
decomposition, unless the user selects another dimension.

## Active Constraints

- CPO mode comes before CTO mode; select the target dimension, user value,
  scope, and acceptance signal before implementation.
- Do not mark any dimension phase complete until the acceptance signal is
  verified and `$ai-documentation-policy` has produced the required closeout.
- Preserve the rating and roadmap history. Add new closeouts or focused follow-on
  docs instead of overwriting prior review artifacts.
- Keep roadmap work scoped to the selected phase and its named files/surfaces.
- Keep `.agent/` as the shared AI guidance source.
- Preserve local changes and update docs when behavior changes.

## Next Checkpoint

- [ ] Choose the exact roadmap phase to execute from
  `ai_docs/2026-05-17-path-to-4-and-5-per-dimension.md`.
- [ ] Read the selected phase's current score, deliverables, named files, and
  acceptance signal before editing.
- [ ] Implement the selected phase as a focused session.
- [ ] Run the cheapest meaningful verification for the touched surface.
- [ ] Add the required closeout, then update the phase tracker only if the
  acceptance evidence is real.

## Closing Remarks

- Previous Compare and Ask focus is closed:
  `ai_docs/closeouts/2026-05-18-active-focus-closing-remarks.md`.
- New active focus is the dimension roadmap. Start from the roadmap file, not
  from stale TODO text.
