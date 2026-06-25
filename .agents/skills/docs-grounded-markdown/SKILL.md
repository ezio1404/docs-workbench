---
name: docs-grounded-markdown
description: Create or update project documentation using current repository files as evidence before writing Markdown.
metadata:
  short-description: Repo-grounded docs
---

# Docs Grounded Markdown Skill

## When To Use

Use this skill when the user asks for docs, a plan, a roadmap, a checklist, a
spec, or a Markdown artifact.

## Procedure

1. Read `AGENTS.md` and `.agents/specs/SPEC.md`.
2. Open the closest existing document before creating a new one.
3. Inspect relevant code, config, or tests so the doc reflects current facts.
4. Write the Markdown file in the appropriate docs folder.
5. Keep historical docs intact unless the user asks for replacement.

## Output Standard

- Concrete file paths and commands.
- Clear current state versus planned work.
- No generic boilerplate that is not grounded in the project.

