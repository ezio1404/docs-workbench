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
- `.agent/`: shared AI-agent context.
- `.claude/`, `.codex/`, `.cursor/`, `.gemini/`: linked tool-specific views.

## Design Principles

- The CPO decision comes before the CTO decision.
- Define the product decision before making the technical decision.
- Architecture decisions with lasting consequences need an ADR.
- Keep generated examples small, runnable, and easy to replace.
- Prefer explicit contracts over implicit behavior.
- Do not add dependencies without documenting why they are needed.
