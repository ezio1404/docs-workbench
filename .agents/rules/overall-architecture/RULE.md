# Overall Architecture Rule

## Scope

Apply this rule before architecture, directory layout, dependency, or workflow
changes.

## Repository Shape

This template is CPO-first, CTO-second, and stack-neutral. A generated project should
keep the same top-level map unless the chosen stack makes a narrower structure
clearly better:

- `docs/`: product, architecture, development, QA, deployment, maintenance, and agile docs.
- `src/`: application source.
- `tests/`: unit, integration, e2e, and security test examples.
- `infra/`: Docker and Terraform starting points.
- `design/`: design tokens, Storybook config, and wireframe notes.
- `.agents/`: shared AI-agent context (single source for all CLIs).
- `.claude/`: Claude-only config (`settings*.json`) plus `skills`/`commands`
  symlinks into `.agents/` so Claude Code discovers them natively.

## Design Principles

- The CPO decision comes before the CTO decision.
- Define the product decision before making the technical decision.
- Architecture decisions with lasting consequences need an ADR.
- Keep generated examples small, runnable, and easy to replace.
- Prefer explicit contracts over implicit behavior.
- Do not add dependencies without documenting why they are needed.
