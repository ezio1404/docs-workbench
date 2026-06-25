---
name: ai-documentation-policy
description: Use when Codex or another local AI agent makes a meaningful repo change, finishes an AI/dev session, updates project workflow/docs, or must decide where durable AI-assisted work notes belong. Covers closeouts, bugs, concerns, handoffs, refactors, performance findings, reviews, case studies, implementation-ledger rows, DECISIONS.md entries, docs/context/current.md updates, and ADR escalation.
---

# AI Documentation Policy

## Overview

Use this skill to follow the repo's Hybrid Lightweight Closeout workflow. The
source of truth is `docs/3-dev/ai-documentation-policy.md`; this skill is the
shared agent procedure that makes the policy visible through `.agents/skills`
and the linked `.claude`, `.codex`, `.cursor`, and `.gemini` skill folders.

## Procedure

1. Read `AGENTS.md`, then open `docs/3-dev/ai-documentation-policy.md`.
2. Decide whether the session is meaningful. If it changed code, docs,
   workflows, product state, architecture state, verification state, or a
   durable project decision, write one closeout.
3. Put the default session note at
   `ai_docs/closeouts/YYYY-MM-DD-short-title.md`.
4. Keep the closeout compact: scope, changed files, verification, source of
   truth, and remaining risk.
5. Escalate only when the policy table says the work needs a specialized doc.
6. Update `docs/context/current.md` only when the current focus, architecture,
   workflow, known issues, verification state, or source of truth changed.
7. Update `DECISIONS.md` for accepted lightweight decisions; use
   `docs/2-architecture/adr/` only for lasting architecture decisions.
8. Do not turn `ai_docs/____Tracking/implementation-ledger.md` into a session
   log. Use it only for tracked plans, strategies, reviews, and implementation
   notes that need status rows.

## Routing

| Work Type | Destination |
|---|---|
| Normal meaningful AI/dev session | `ai_docs/closeouts/` |
| Durable discussion guidance | `ai_docs/discussions/` |
| Serious or durable bug | `ai_docs/bugs/` |
| Durable concern or unresolved risk | `ai_docs/concerns/` |
| Multi-session continuation details | `ai_docs/handoffs/` |
| Major refactor | `ai_docs/refactors/` |
| Performance investigation | `ai_docs/performance/` |
| Formal AI opinion or critique | `ai_docs/reviews/` |
| Subagent validation pack | `ai_docs/validation-YYYY-MM-DD/` |
| Completed workflow narrative | `ai_docs/case-studies/` |
| Workstream status | `ai_docs/____Tracking/implementation-ledger.md` |
| Lightweight decision | `DECISIONS.md` |
| Lasting architecture decision | `docs/2-architecture/adr/` |

## Closeout Minimum

Each closeout should include:

- title,
- date and status,
- scope,
- changed files,
- verification,
- source of truth,
- remaining risk.

Keep full templates in `docs/3-dev/ai-documentation-policy.md` instead of
duplicating them here.

## Guardrails

- Preserve historical docs unless the user asks for replacement.
- Prefer links to existing specialized docs over copying their full content into
  a closeout.
- Do not create a bug, concern, handoff, refactor, performance note, review,
  case study, ledger row, decision, or ADR unless the work meets that threshold.
- If the policy and an older handoff disagree, follow the policy and mention the
  conflict in the closeout.
