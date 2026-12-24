# Specification Index

Use this index when the user asks for specs, docs, documentation, roadmap,
plans, architecture, or project references.

## Root

| Topic | Document |
|---|---|
| Project overview | `README.md` |
| Shared agent guidance | `AGENTS.md` |
| Claude entrypoint | `CLAUDE.md` |
| Gemini entrypoint | `GEMINI.md` |
| Shared agent source folders | `.agents/README.md` |
| Python manifest | `pyproject.toml` |
| Node manifest | `package.json` |
| Task runner | `justfile` |
| License placeholder | `LICENSE` |
| Goals and guard rails | `GOALS.md` |
| Track status and what shipped | `ROADMAP.md` |
| Ordered queue of what to build next | `NEXT.md` |
| Current focus and session handoff | `NOW.md` |
| Lightweight decisions | `DECISIONS.md` |
| Changelog | `CHANGELOG.md` |
| Retired files (read-only) | `ai_docs/_ARCHIVE/README.md` |

## Rules

| Rule | Document |
|---|---|
| CPO/CTO workflow | `.agents/rules/cpo-cto/RULE.md` |
| Coding rules | `.agents/rules/coding/RULE.md` |
| Overall architecture | `.agents/rules/overall-architecture/RULE.md` |
| Repo hygiene | `.agents/rules/repo-hygiene/RULE.md` |

## Skills

| Skill | Document |
|---|---|
| AI documentation policy | `.agents/skills/ai-documentation-policy/SKILL.md` |
| Awesome DESIGN.md | `.agents/skills/awesome-design-md/SKILL.md` |
| Docs grounded Markdown | `.agents/skills/docs-grounded-markdown/SKILL.md` |
| Karpathy guidelines | `.agents/skills/karpathy-guidelines/SKILL.md` |
| Local browser verification | `.agents/skills/local-browser-verification/SKILL.md` |
| UX function designer | `.agents/skills/ux-function-designer/SKILL.md` |

## Product

| Topic | Document |
|---|---|
| Product requirements | `docs/1-product/prd.md` |
| AI Docs Reader Docusaurus-style PRD | `docs/1-product/ai-docs-reader-docusaurus-prd.md` |
| Acceptance criteria | `docs/1-product/acceptance-criteria.md` |
| Ask UI flow spec | `docs/1-product/refactor-ask-ui-flow.md` |
| Roadmap | `ROADMAP.md` |

## Architecture And Development

| Topic | Document |
|---|---|
| System design | `docs/2-architecture/system-design.md` |
| API contracts | `docs/2-architecture/api-contracts.md` |
| Data models | `docs/2-architecture/data-models.md` |
| Headless AI CLI and memory plan | `docs/2-architecture/headless-ai-cli-memory-plan.md` |
| ADR index | `docs/2-architecture/adr/README.md` |
| AI documentation policy | `docs/3-dev/ai-documentation-policy.md` |
| Setup guide | `docs/3-dev/setup-guide.md` |
| Coding standards | `.agents/rules/coding/RULE.md` |
| Git workflow | `docs/3-dev/git-workflow.md` |
| Theme generation | `docs/3-dev/theme-generation.md` |
| Centralized agent setup | `docs/3-dev/centralized-agent-setup.md` |

## AI Documentation

| Topic | Document |
|---|---|
| AI documentation skill | `.agents/skills/ai-documentation-policy/SKILL.md` |
| AI documentation policy | `docs/3-dev/ai-documentation-policy.md` |
| AI docs map | `ai_docs/README.md` |
| Plans for tracks with open phases | `ai_docs/_ONGOING/` |
| Plans for closed tracks | `ai_docs/_DONE/` |
| Default AI/dev session closeouts | `ai_docs/closeouts/` |
| Durable discussion guidance | `ai_docs/discussions/` |
| Durable bugs | `ai_docs/bugs/` |
| Durable concerns | `ai_docs/concerns/` |
| Multi-session handoffs | `ai_docs/handoffs/` |
| Major refactors | `ai_docs/refactors/` |
| Performance tracks | `ai_docs/performance/` |
| AI opinions and critiques | `ai_docs/reviews/` |
| Subagent validation packs | `ai_docs/validation/` |
| Case studies | `ai_docs/case-studies/` |
| Workstream status | `ROADMAP.md` §3 |
| Retired files | `ai_docs/_ARCHIVE/` |

## QA

| Topic | Document |
|---|---|
| Test plan | `docs/4-qa/test-plan.md` |
| Frontend regression happy paths | `docs/4-qa/frontend-regression-happy-paths.md` |

## Lookup Rules

- If the user asks for "the spec" without a keyword, show this index and ask which document they want.
- If the user names a feature, open the closest matching product and architecture docs before answering.
- If a document is stale, say what is stale and update it only if the user asked for docs work.
