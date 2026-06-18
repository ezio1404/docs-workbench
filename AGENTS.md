# AGENTS.md

This file provides shared guidance for AI agents working in this repository.
Keep durable agent guidance in `.agent/` so Claude, Codex, Cursor, Gemini, and
other local agent tools can read the same source.

## Tone And Style

- Be direct, repository-grounded, and specific.
- Inspect the current files before assuming architecture, commands, or framework choices.
- Preserve local changes unless the user explicitly asks you to remove or revert them.
- Prefer concrete file paths, commands, and tradeoffs over generic advice.

## Shared Agent System

`.agent/` is the canonical source of shared agent context:

```text
.agent/
|-- commands/
|-- rules/
|-- skills/
|-- specs/
`-- workflows/
```

Tool-specific folders link back to `.agent/`:

- `.claude/commands`, `.claude/rules`, `.claude/skills`, `.claude/specs`, `.claude/workflows`
- `.codex/commands`, `.codex/rules`, `.codex/skills`, `.codex/specs`, `.codex/workflows`
- `.cursor/commands`, `.cursor/rules`, `.cursor/skills`, `.cursor/specs`, `.cursor/workflows`
- `.gemini/commands`, `.gemini/rules`, `.gemini/skills`, `.gemini/specs`, `.gemini/workflows`

When adding shared guidance, edit `.agent/...` first. Do not edit the linked
copies as separate sources of truth.

## Commands

Command source material lives in `.agent/commands/`.

| Command | Purpose |
|---|---|
| `new-project` | Scaffold a project from `_template` |
| `plan` | Produce a scoped implementation plan |
| `ship` | Implement, verify, and summarize a change |
| `review` | Review code for bugs, regressions, and missing tests |
| `prd` | Draft or update product requirements |
| `adr` | Draft an architecture decision record |

## Read First

For non-trivial work, read these before editing:

- `@.agent/rules/overall-architecture/RULE.md`
- `@.agent/rules/repo-hygiene/RULE.md`
- `@.agent/rules/cpo-cto/RULE.md`
- `@.agent/specs/SPEC.md`

## Skills

| Skill | Trigger |
|---|---|
| `ai-documentation-policy` | AI agent makes a meaningful repo change, closes a session, or decides where AI-assisted work notes belong |
| `awesome-design-md` | User requests a DESIGN.md reference, brand-inspired visual direction, or UI restyling |
| `docs-grounded-markdown` | User asks to create or update docs, plans, specs, or roadmaps |
| `karpathy-guidelines` | Coding or review work benefits from explicit assumptions, minimal scope, and verifiable goals |
| `local-browser-verification` | User asks to inspect localhost, verify UI behavior, or capture screenshots |
| `ux-function-designer` | Meaningful user-visible UI/UX design, review, or implementation work |

## Workflows

| Workflow | Trigger |
|---|---|
| `project-change` | Code, docs, infra, or test changes in a generated project |
| `ai-assisted-change` | Changes made with substantial AI assistance |

## Living State

Use these files to preserve context between sessions:

- `NOW.md` for the current project focus.
- `BACKLOG.md` for prioritized work.
- `TODO.md` for small active tasks.
- `DECISIONS.md` for accepted decisions that are too small for an ADR.
- `docs/context/current.md` for the current session handoff.
- `docs/3-dev/ai-documentation-policy.md` for AI-assisted session closeouts,
  specialized `ai_docs` routing, and when to update current context.

## Workflow

1. Understand the request and inspect the relevant files.
2. Work in CPO mode first: user, problem, value, priority, scope, and success criteria.
3. Work in CTO mode second: architecture, implementation, quality, operations, and delivery.
4. Make focused edits that match the current project conventions.
5. Run the cheapest meaningful verification.
6. Use `.agent/skills/ai-documentation-policy/SKILL.md` for meaningful
   AI-assisted sessions, then summarize changed files, verification, and
   remaining risk.
