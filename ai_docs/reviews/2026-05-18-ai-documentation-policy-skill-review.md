# Review: `ai-documentation-policy` SKILL.md

Date: 2026-05-18 (Asia/Manila)
Status: Findings only — no edits applied
Reviewer: Claude (Opus 4.7), conversational review at user request

## Scope

Reviewed `.agent/skills/ai-documentation-policy/SKILL.md` against its
source-of-truth doc `docs/3-dev/ai-documentation-policy.md` and the
sibling agent prompt at
`.agent/skills/ai-documentation-policy/agents/openai.yaml`.

Out of scope: editing the SKILL, editing the policy, or proposing
a replacement structure. This is a findings-only pass.

## Strengths

- **Single source of truth is named.** SKILL.md lines 11–13 point at
  `docs/3-dev/ai-documentation-policy.md`, avoiding policy duplication.
- **Routing table is the centerpiece.** Lines 38–49 give an agent the
  decision aid it actually needs at session-close time.
- **Threshold language is consistent.** "Meaningful," "durable," and
  "lasting" recur in the guardrails (lines 67–74), discouraging
  trivial-session spam in `ai_docs/`.
- **Guardrails close obvious failure modes.** Preserve history, prefer
  links over duplication, do not escalate below threshold, prefer policy
  over stale handoffs.

## Friction points

1. **"Meaningful" is undefined in the SKILL.** Step 2 (line 18) lists
   positive triggers but no counter-example. A one-liner like "tweaks,
   formatting passes, or exploration that left no artifact are not
   meaningful" would tighten the default.
2. **Closeout Minimum is self-contradictory.** Lines 53–61 list the
   required fields, then line 63 says "Keep full templates in
   `docs/3-dev/ai-documentation-policy.md` instead of duplicating them
   here." The minimum-vs-template line is fine, but the disclaimer
   reads as if the minimum itself violates the anti-duplication rule.
3. **No tie-breaker between adjacent routing buckets.** Real work
   straddles `closeouts/`, `handoffs/`, `case-studies/`, and the
   ledger. Worth one explicit fallback line: "when in doubt, write a
   closeout and link out to specialized docs."
4. **`ai_docs/discussions/` appears in the routing table but not in
   the procedure.** The procedure (steps 1–8) names closeouts,
   `docs/context/current.md`, `DECISIONS.md`, ADRs, and the ledger —
   but never `discussions/`. Either add a trigger to the procedure or
   drop it from the table.
5. **Step 6 is a conditional update masquerading as a sequenced
   step.** Numbered procedures imply order; "Update
   `docs/context/current.md` only when…" is conditional. A separate
   "Update Triggers" subsection would read more honestly than steps 6
   and 7 pretending to be sequential.

## Drift risk

- SKILL claims `docs/3-dev/ai-documentation-policy.md` is the source
  of truth but does not say what to do when SKILL and policy diverge.
  The current guardrail at line 74 only handles SKILL vs. *older
  handoffs*. Suggested addition: "If this SKILL and the policy
  disagree, follow the policy and fix this file."
- `agents/openai.yaml` `default_prompt` says "close a meaningful
  AI/dev session," collapsing the entire routing decision into
  "closeout." OpenAI-driven agents that read only this prompt will
  default to closeouts and never escalate. Either reword the prompt
  to mention routing, or accept the default behavior intentionally.

## Net read

Solid as a routing reference; weakest as a *decision* aid. The
routing table earns its keep. The procedure section is doing two
jobs (sequence + conditional updates) and would read more clearly if
split.

## Source Of Truth

- `.agent/skills/ai-documentation-policy/SKILL.md`
- `docs/3-dev/ai-documentation-policy.md`
- `.agent/skills/ai-documentation-policy/agents/openai.yaml`

## Remaining Risk

- Findings are not yet applied. If accepted, they imply small edits
  to SKILL.md (clarify "meaningful," add divergence rule, split
  procedure vs. update triggers) and one optional edit to
  `openai.yaml`.
- No code, docs, workflow, or living-state file changed this session.
  No `docs/context/current.md` or `DECISIONS.md` update is warranted
  unless and until the findings are acted on.
