# Centralized Agent Setup

A portable recipe for sharing **one** set of rules, skills, commands, and
workflows across Claude Code, Codex, and Gemini CLI. One source of truth; each
CLI sees it through its own native path. Copy this file into any project and
follow the steps.

## The idea

`.agents/` holds the only copy of everything. `AGENTS.md` at the repo root
lists what's in it, so any agent that reads `AGENTS.md` can discover every
skill and command. Each CLI loads the same files through its native mechanism:

| CLI | Sees the shared skills/commands via |
|---|---|
| **Codex** | reads `AGENTS.md` natively |
| **Gemini CLI** | reads `GEMINI.md` → `@AGENTS.md` import |
| **Claude Code** | `CLAUDE.md` → `@AGENTS.md` import **plus** native discovery — `.claude/skills` and `.claude/commands` symlink to `.agents/` |

Only Claude Code has native *folder* discovery for skills/commands, so it's the
only CLI that needs symlinks. Codex and Gemini just read `AGENTS.md`, so they
need no folder of their own.

## Layout

```
<repo>/
├── AGENTS.md      # single source: lists every rule, skill, command, workflow
├── CLAUDE.md      # one line: @AGENTS.md
├── GEMINI.md      # one line: @AGENTS.md
├── .agents/
│   ├── commands/<name>.md            # slash-command source
│   ├── rules/<name>/RULE.md          # project rules
│   ├── skills/<name>/SKILL.md        # agent skills
│   ├── specs/                        # spec / index docs
│   └── workflows/<name>/WORKFLOW.md  # repeatable workflows
└── .claude/
    ├── skills    -> ../.agents/skills     # symlink (Claude native discovery)
    ├── commands  -> ../.agents/commands   # symlink (Claude native discovery)
    └── settings*.json                     # Claude-only config (not shared)
```

No `.codex/`, `.cursor/`, or `.gemini/` folders — those CLIs read `AGENTS.md` /
`GEMINI.md` directly.

## Bootstrap (run once in a new project)

```bash
# 1. shared source tree
mkdir -p .agents/{commands,rules,skills,specs,workflows} .claude

# 2. root entrypoints — Claude and Gemini just import AGENTS.md
printf '@AGENTS.md\n' > CLAUDE.md
printf '@AGENTS.md\n' > GEMINI.md
# (write AGENTS.md from the skeleton below)

# 3. Claude native discovery — the only symlinks in the whole setup
ln -s ../.agents/skills   .claude/skills
ln -s ../.agents/commands .claude/commands

git add .agents .claude/skills .claude/commands AGENTS.md CLAUDE.md GEMINI.md
```

> Windows note: `git` stores these as symlinks only if `git config core.symlinks true`
> (default on macOS/Linux/WSL). On a checkout without symlink support, replace the
> two `.claude/` symlinks with real copies or a junction.

## `AGENTS.md` skeleton

```markdown
# AGENTS.md

Shared guidance for AI agents in this repo. The single source of truth is
`.agents/`; this file lists what's there so every CLI can find it.

## Shared Agent System

`.agents/` is the only copy of every command, rule, skill, and workflow. Each
CLI loads it natively: Codex reads this file, Gemini imports it via `GEMINI.md`,
and Claude Code adds native discovery through `.claude/skills` and
`.claude/commands` (symlinks to `.agents/`).

## Read First
- `@.agents/rules/<name>/RULE.md`
- `@.agents/specs/SPEC.md`

## Commands
| Command | Purpose |
|---|---|
| `<name>` | <what it does> |

## Skills
| Skill | Trigger |
|---|---|
| `<name>` | <when an agent should use it> |
```

## Adding a skill (works for every CLI)

1. Create `.agents/skills/<name>/SKILL.md` with YAML frontmatter — the
   `description:` line is the only signal agents use to decide when to fire it:

   ```markdown
   ---
   name: <name>
   description: one line on when to use it
   ---

   <the procedure>
   ```

2. Add a row under `## Skills` in `AGENTS.md`.

That's it. Claude Code picks it up natively through the symlink (next session);
Codex and Gemini see it immediately because they read `AGENTS.md`. Commands work
the same way: `.agents/commands/<name>.md` + a row under `## Commands`.

## Adding or changing a rule

1. Edit/create `.agents/rules/<name>/RULE.md`.
2. List it under `## Read First` in `AGENTS.md` so Claude imports it.

Never edit `CLAUDE.md` / `GEMINI.md` beyond the `@AGENTS.md` line — they are
fixed shims.

## Why this shape

- **One source.** Editing `.agents/...` updates every CLI at once; nothing is
  duplicated.
- **Native per CLI.** Claude gets real `/slash` commands and auto-firing skills;
  Codex and Gemini get the same content by reading `AGENTS.md`. Each uses its own
  recommended mechanism instead of a forced common denominator.
- **Minimal symlinks.** Only the two `.claude/` links exist, and only because
  Claude is the one CLI with folder-based discovery.

## Gemini fallback

If a Gemini version ignores the `@AGENTS.md` import, add `.gemini/settings.json`
with `{"contextFileName": "AGENTS.md"}` and delete `GEMINI.md`. Not needed unless
imports misbehave.
