# Overall Architecture Rule

## Scope

Apply this rule before architecture, directory layout, dependency, or workflow
changes.

## Repository Shape

This repo is CPO-first, CTO-second. Keep this top-level map. Add a top-level
folder only with a reason recorded in `DECISIONS.md`.

- `apps/`: the product. `api` (FastAPI), `web` (React), `cli`, `desktop` (Electron).
  Each app keeps its own tests (`apps/api/tests`, `apps/cli/tests`).
- `packages/`: code that runs without the app. `doc-view` is the `<doc-view>` element.
- `tools/`: verification and measurement scripts, indexed in `tools/README.md`.
- `tests/fixtures/`: fixtures shared across apps.
- `docs/`: product, architecture, development, and QA docs.
- `ai_docs/`: records of AI-assisted work. `ai_docs/_ARCHIVE/` holds retired files.
- `.agents/`: shared AI-agent context (single source for all CLIs).
- `.claude/`: Claude-only config (`settings*.json`) plus `skills`/`commands`
  symlinks into `.agents/` so Claude Code discovers them natively.
- Repo root: the living-state files (`GOALS.md`, `ROADMAP.md`, `NEXT.md`,
  `NOW.md`, `DECISIONS.md`, `CHANGELOG.md`), the launchers, and the manifests.

## Design Principles

- The CPO decision comes before the CTO decision.
- Define the product decision before making the technical decision.
- Architecture decisions with lasting consequences need an ADR.
- A file exists only when it has real content. No placeholders, no example files.
- Prefer explicit contracts over implicit behavior.
- Do not add dependencies without documenting why they are needed.
