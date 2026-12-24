# AI Documentation Policy

Date adopted: 2026-05-18
Status: Accepted

This policy defines where AI-assisted development notes belong. The default is
Hybrid Lightweight Closeout: every meaningful AI/dev session gets one compact
closeout, and only durable issues or decisions get routed into specialized docs.

Shared agent procedure: `.agents/skills/ai-documentation-policy/SKILL.md`.
Agents that read `AGENTS.md` should use that skill before closing meaningful
AI-assisted sessions.

## Goals

- Preserve session memory without turning `ai_docs/` into a transcript archive.
- Keep durable facts discoverable by folder and source-of-truth document.
- Keep `NOW.md` short, current, and useful as a handoff.
- Preserve historical docs. Do not reorganize or delete old records to adopt
  this policy.

## Default Rule

Create one closeout for every meaningful AI/dev session:

```text
ai_docs/closeouts/YYYY-MM-DD-short-title.md
```

A session is meaningful when it changes code, docs, workflows, product state,
architecture state, verification state, or a durable project decision. Skip a
closeout for small answers that do not change repo state.

Closeouts should be compact. They should name the changed files, verification,
source of truth, and remaining risks. They should not duplicate long plans,
full prompts, terminal logs, or implementation ledgers.

## Source Of Truth Rules

| Location | Role | Update Rule |
|---|---|---|
| `ai_docs/closeouts/` | Default session memory | Add one compact note for each meaningful AI/dev session. |
| `ai_docs/discussions/` | Durable discussion guidance | Add one topic file when a conversation produces reusable product, workflow, or implementation guidance that is not itself a closeout or specialized artifact. |
| `NOW.md` | Current focus and session handoff | Update only when the current focus, known issues, verification state, or source of truth changes. Keep the current focus and the one before it; move anything older to `ai_docs/_ARCHIVE/living-state/`. Do not append session history. |
| `ROADMAP.md` §3 and `NEXT.md` | Track status and the queue | Update the track's row in `ROADMAP.md` when a phase closes. Strike the item in `NEXT.md` when it ships. Do not keep a separate ledger. |
| `ai_docs/_ARCHIVE/` | Retired files | Read-only history: old living-state files, the old ledgers, and the unused project scaffold. Never update them. |
| `ai_docs/validation/` | Subagent validation pack | Use for evidence-checking runs produced by AI orchestration or subagents; date-prefix each file. Keep separate from saved opinion reviews. |
| `ai_docs/_ONGOING/` and `ai_docs/_DONE/` | Track plans | A track's plan lives in `_ONGOING/<track>/` while it has open phases. Move the folder to `_DONE/<track>/` when the track closes. |
| `docs/2-architecture/adr/` | Lasting architecture decisions | Use for architecture choices with durable consequences. |
| `DECISIONS.md` | Lightweight accepted decisions | Use for durable decisions that are too small for an ADR. |

## Escalation Table

| Trigger | Destination | Notes |
|---|---|---|
| Normal meaningful AI/dev session | `ai_docs/closeouts/` | Default. Keep it short and link any specialized docs. |
| Durable discussion guidance | `ai_docs/discussions/` | Use for reusable conversation-derived guidance. Keep one topic per file and do not use it as a transcript archive. |
| Serious or durable bug | `ai_docs/bugs/` | Use when the bug needs evidence, follow-up, or cross-session memory. |
| Durable concern, risk, or unresolved tradeoff | `ai_docs/concerns/` | Use when it should be revisited, not buried in a closeout. |
| Multi-session continuation details | `ai_docs/handoffs/` | Use when the next agent needs operational steps, command context, or validation sequence. |
| Major refactor plan or result | `ai_docs/refactors/` | Use for structural changes that span modules or sessions. |
| Performance investigation or performance source of truth | `ai_docs/performance/` | Use for measurements, tuning tracks, and performance decisions. |
| Review findings | `ai_docs/reviews/` | Use for saved AI opinions, critiques, findings, and ratings from Codex, Claude Code, Gemini, or other chats. |
| Subagent validation pack | `ai_docs/validation/` | Use for validation evidence produced by AI orchestration. Keep it separate from reviews unless the artifact is primarily an opinion critique. |
| Case study or completed workflow narrative | `ai_docs/case-studies/` | Use for durable lessons from a shipped behavior or incident. |
| Workstream status | `ROADMAP.md` §3 | Update the track's row. Strike shipped items in `NEXT.md`. |
| Lasting architecture choice | `docs/2-architecture/adr/` | Use the ADR folder instead of `ai_docs/`. |

## Closeout Template

```markdown
# Short Title Closeout

Date: YYYY-MM-DD (Asia/Manila)
Status: Complete | Partial | Blocked

## Scope

- What changed and why.
- What was intentionally out of scope.

## Changed Files

- `path/to/file.md` - short reason.

## Verification

- `command` - passed, failed, or skipped with reason.

## Source Of Truth

- Link the policy, plan, decision, or handoff that future agents should read
  first.

## Remaining Risk

- Known risk, follow-up, or `None`.
```

## Bug Template

```markdown
# Bug: Short Title

Date: YYYY-MM-DD
Status: Open | Fixed | Parked
Severity: Low | Medium | High | Critical

## Observed

What happened, with evidence.

## Expected

What should happen.

## Impact

Who or what is affected.

## Evidence

- File, command, screenshot, log excerpt, or reproduction path.

## Next Action

The next concrete step.
```

## Concern Template

```markdown
# Concern: Short Title

Date: YYYY-MM-DD
Status: Open | Accepted | Mitigated | Parked

## Concern

The unresolved risk or tradeoff.

## Evidence

The repo evidence or observation that makes this concern durable.

## Decision Needed

What would resolve or mitigate it.

## Review Trigger

When to revisit this concern.
```

## Handoff Template

```markdown
# Handoff: Short Title

Date: YYYY-MM-DD
Status: Ready | Partial | Blocked

## Current State

What is true now.

## Done

- Completed work with file evidence.

## Verified

- Commands or manual checks already completed.

## Next Steps

- Ordered continuation steps.

## Risks

- Known blockers or assumptions.
```
