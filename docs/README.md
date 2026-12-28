# Documentation Index

Use this file as the human-readable map of project documentation. Agents should
also read `.agents/specs/SPEC.md`.

Project state lives at the repo root, one question per file:

| Question | File |
|---|---|
| Why, and which guard rails apply | `../GOALS.md` |
| Where every track stands, and what shipped | `../ROADMAP.md` |
| What to build next, in order | `../NEXT.md` |
| What is in flight right now (also the session handoff) | `../NOW.md` |
| Small accepted decisions | `../DECISIONS.md` |
| User-visible changes | `../CHANGELOG.md` |

## Product

- `1-product/prd.md`
- `1-product/acceptance-criteria.md`
- `1-product/ai-docs-reader-docusaurus-prd.md` (original 2026-05-13 draft PRD)
- `1-product/refactor-ask-ui-flow.md` (Ask UI spec, implemented 2026-05-18)

## Architecture

- `2-architecture/system-design.md`
- `2-architecture/api-contracts.md`
- `2-architecture/data-models.md`
- `2-architecture/rendering-methods.html` (rendering, parsing, highlighting and annotation methods, for refactoring and porting)
- `2-architecture/headless-ai-cli-memory-plan.md`
- `2-architecture/adr/README.md` (ADR index, 002 to 011)

## Development

- `3-dev/setup-guide.md`
- `3-dev/git-workflow.md`
- `3-dev/ai-documentation-policy.md`
- `3-dev/theme-generation.md` (how to add a theme)
- `3-dev/centralized-agent-setup.md` (how the shared `.agents/` setup works)
- `../.agents/rules/coding/RULE.md` (coding rules; the only copy)

## QA

- `4-qa/test-plan.md`
- `4-qa/frontend-regression-happy-paths.md`

## AI Documentation

Routing rules: `3-dev/ai-documentation-policy.md`. Map: `../ai_docs/README.md`.

- `../ai_docs/_ONGOING/` (plans for tracks with open phases)
- `../ai_docs/_DONE/` (plans for closed tracks)
- `../ai_docs/closeouts/`
- `../ai_docs/discussions/`
- `../ai_docs/bugs/`
- `../ai_docs/concerns/`
- `../ai_docs/handoffs/`
- `../ai_docs/refactors/`
- `../ai_docs/performance/`
- `../ai_docs/reviews/`
- `../ai_docs/validation/`
- `../ai_docs/case-studies/`

## Archive

`../ai_docs/_ARCHIVE/README.md` lists every retired file and where it came from:
the old backlog, todo list, context handoff and ledgers, and the unused project
scaffold (deployment, maintenance and agile docs, `infra/`, `envs/`, `src/`,
`design/`, scaffold tests). Nothing there is current.
