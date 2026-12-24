# Discussions

Reusable guidance distilled from product, workflow, or implementation
discussions.

Use this folder when a conversation produces durable guidance that should be
findable later, but does not meet the threshold for a closeout, bug, concern,
handoff, refactor, performance note, review, case study, decision, or ADR.

Keep one topic per Markdown file. Link to the policy, plan, code path, or
source-of-truth document that grounds the guidance.

Discussion subfolders may group a long-running topic track. `UPGRADE/` holds
architecture-upgrade discussions until one is promoted into a roadmap, phase
plan, decision, or ADR. `code-editors/` holds the CodeMirror 6 / Monaco / Ace
evaluation behind ADR-005 and ADR-010.

Use `_promotion-queue/` only for discussions that are ready to evaluate for
roadmap promotion. Use `_promoted/` for discussions that have already landed in
a source-of-truth artifact. Promoted notes should keep a `Status: Promoted`
line and a link to the active artifact.

Use `Roadmap` for promoted direction and sequencing. Use `Plan` only after a
specific roadmap phase is selected for execution.

When a queued topic is specifically about AI behavior, agents, Ask, memory,
context packing, or AI validation, prefix its local slug with `ai_`.
