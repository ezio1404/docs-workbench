# AGENTS.md

This file provides shared guidance for AI agents working in this repository.
Keep durable agent guidance in `.agents/` so Claude, Codex, Cursor, Gemini, and
other local agent tools can read the same source.

## Tone And Style

- Be direct, repository-grounded, and specific.
- Inspect the current files before assuming architecture, commands, or framework choices.
- Preserve local changes unless the user explicitly asks you to remove or revert them.
- Prefer concrete file paths, commands, and tradeoffs over generic advice.

## Shared Agent System

`.agents/` is the single source of truth — one copy of every command, rule,
skill, spec, and workflow. `AGENTS.md` enumerates them in the tables below, so
**every** CLI can see and use them. Each agent loads the same files through its
own native mechanism:

| Agent | Sees shared skills/commands via |
|---|---|
| Codex | reads `AGENTS.md` natively |
| Gemini CLI | reads `GEMINI.md` -> `@AGENTS.md` import |
| Claude Code | `@AGENTS.md` import **plus** native discovery — `.claude/skills` and `.claude/commands` symlink to `.agents/` |

```text
.agents/
|-- commands/    # slash-command source — Claude loads via .claude/commands symlink
|-- rules/       # project rules — imported in "Read First" below
|-- skills/      # agent skills — Claude loads via .claude/skills symlink
|-- specs/       # spec / index docs
`-- workflows/   # repeatable workflows
```

To add a skill/command/rule: put it under `.agents/...` and list it in this
file. That one step makes it visible to every CLI — Codex and Gemini read it
here; Claude also picks it up natively through the two `.claude/` symlinks.
The only other thing in `.claude/` is Claude-only config (`settings*.json`).
Codex and Gemini need no folder of their own, so there is no `.codex/`.

## Commands

Command source material lives in `.agents/commands/`.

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

- `@.agents/rules/overall-architecture/RULE.md`
- `@.agents/rules/repo-hygiene/RULE.md`
- `@.agents/rules/cpo-cto/RULE.md`
- `@.agents/rules/coding/RULE.md`
- `@.agents/specs/SPEC.md`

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

Use these files to preserve context between sessions. Each answers one question,
and no other file repeats it:

- `GOALS.md`: why, guard rails, and the two tracked projects (docs-workbench + mydraw).
- `ROADMAP.md`: where every track stands, and what shipped.
- `NEXT.md`: the ordered queue of what to build next.
- `NOW.md`: what is in flight right now. It is also the session handoff; keep it short.
- `DECISIONS.md`: accepted decisions that are too small for an ADR.
- `CHANGELOG.md`: user-visible changes.
- `docs/3-dev/ai-documentation-policy.md`: where AI-assisted session notes go.

`ai_docs/_ARCHIVE/` holds retired files (the old backlog, todo list, context
handoff, ledgers, and the unused project scaffold). Read them for history. Do
not update them and do not recreate them elsewhere.

## Workflow

1. Understand the request and inspect the relevant files.
2. Work in CPO mode first: user, problem, value, priority, scope, and success criteria.
3. Work in CTO mode second: architecture, implementation, quality, operations, and delivery.
4. Make focused edits that match the current project conventions.
5. Run the cheapest meaningful verification.
6. Use `.agents/skills/ai-documentation-policy/SKILL.md` for meaningful
   AI-assisted sessions, then summarize changed files, verification, and
   remaining risk.
