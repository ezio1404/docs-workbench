# Phase Implementation Agent Orchestration

Date: 2026-05-18 (Asia/Manila)
Status: Guidance

## Current Decision

Use a **sequential-agent hybrid** for phase implementation.

The main session owns the roadmap, phase order, acceptance criteria, integration
review, verification, and documentation updates. A sub-agent can implement one
phase at a time, but separate phase agents should not run independently unless
their file scopes are clearly disjoint.

Default shape:

```text
main session
  -> select next phase
  -> brief one sub-agent for that phase
  -> review and integrate the result
  -> verify acceptance evidence
  -> update closeout/tracker
  -> start the next phase
```

## Why

The active phase tracker covers shared product surfaces: Reader, Compare,
Search, Ask, workspace handoffs, URL state, AI context, and documentation
state. Running multiple phase agents freely can create conflicting assumptions
about the same state owners.

Sequential phase execution keeps the phase boundary meaningful: one phase has a
goal, changed files, verification evidence, remaining work, and a final status
of complete, partial, or blocked.

## Operating Model

1. Main session selects the next phase from the active tracker.
2. Main session writes a tight phase brief:
   - phase goal,
   - files or modules allowed,
   - files or modules explicitly out of scope,
   - exit criteria,
   - tests or checks to run,
   - documentation expected after the phase.
3. One sub-agent implements that phase only.
4. Main session reviews the diff, resolves integration issues, and runs the
   cheapest meaningful verification.
5. Main session updates the closeout and tracker before starting the next
   phase.

## Parallel Work Rule

Parallel agents are acceptable only for independent side work:

- read-only audits,
- test additions for an already-scoped phase,
- documentation reference checks,
- backend/frontend slices with non-overlapping files,
- verification that can run while implementation continues.

Do not run parallel agents for separate product phases when they may edit the
same state layer, component shell, context provider, URL state contract, or
phase-tracker source of truth.

## Phase Brief Template

```text
Phase:
Goal:
Allowed files/modules:
Out of scope:
Exit criteria:
Verification:
Documentation:
Return format:
  - changed files
  - verification run
  - remaining risk
```

## Source Of Truth

- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md` - active phase tracker
  and completion protocol.
- `ai_docs/discussions/epic-phase-documentation-cadence.md` - phase and session
  documentation cadence.
- `docs/3-dev/ai-documentation-policy.md` - closeout and specialized-doc
  routing policy.
