# Archive

Retired files, moved here on 2026-12-23 instead of being deleted. Nothing in
this folder is current. Read it for history; do not update it, and do not copy
anything back without a decision in `DECISIONS.md`.

Why these were retired:
[`../reviews/2026-12-23-repo-docs-and-structure-audit.md`](../reviews/2026-12-23-repo-docs-and-structure-audit.md).

## `living-state/`: status files that went stale

Replaced by four root files: `GOALS.md` (why), `ROADMAP.md` (status),
`NEXT.md` (ordered queue), `NOW.md` (in flight, and the session handoff).

| File here | Came from | State when archived |
|---|---|---|
| `BACKLOG.md` | `BACKLOG.md` | Scaffold "Now / Next" items; shipped tracks still unchecked |
| `TODO.md` | `TODO.md` | All items done except the real-vault metrics rerun, which is now in `NEXT.md` Housekeeping |
| `NEXT-2026-06-28.md` | `NEXT.md` | The feature flow as written 2026-06-28, rows updated to 2026-07-10. Holds a "you'll see / done when" line per task |
| `NOW-history-2026-05-to-2026-06.md` | `NOW.md` (below its header) | May to June focus history, 247 lines |
| `docs-context-current.md` | `docs/context/current.md` | Session handoff, last updated 2026-06-25 |

## `tracking/`: the old ledgers (was `ai_docs/____Tracking/`)

| File | State when archived |
|---|---|
| `implementation-ledger.md` | Last maintained 2026-06-13. Track status is now `ROADMAP.md` §3 |
| `upgrade-plan-phase-ledger.md` | No progress recorded after 2026-06-19 |
| `2026-06-18-roadmap-status-snapshot.md`, `2026-06-21-roadmap-snapshot.md` | Dated snapshots of earlier roadmaps |

## `scaffold/`: project-template files that were never adapted

Paths under `scaffold/` mirror the original paths from the repo root.

| Here | Came from | Why it was dead |
|---|---|---|
| `scaffold/docs/5-deployment/`, `6-maintenance/`, `7-agile/` | `docs/…` | Generic deploy, incident, sprint and standup text; never edited |
| `scaffold/docs/1-product/requirements.md`, `user-stories.md` | `docs/1-product/` | Unfilled placeholders |
| `scaffold/docs/1-product/roadmap.md` | `docs/1-product/` | Template milestones plus two tracks shown as not started; `ROADMAP.md` is the roadmap |
| `scaffold/docs/2-architecture/adr/001-example.md` | `docs/2-architecture/adr/` | The template's example ADR |
| `scaffold/docs/3-dev/coding-standards.md` | `docs/3-dev/` | Its project-specific parts were merged into `.agents/rules/coding/RULE.md`. The generic rest stays here: the naming table, the 20-line and 3-parameter limits, PEP 8, and the `ruff` and ESLint + Prettier lines (none of the three tools is configured in this repo) |
| `scaffold/docs/4-qa/uat-template.md`, `performance-checklist.md`, `security-checklist.md` | `docs/4-qa/` | Generic checklists |
| `scaffold/infra/` | `infra/` | A Dockerfile that copies `requirements.txt` and `src/main.py`, which do not exist; AWS Terraform for a local-first app |
| `scaffold/envs/.env.example` | `envs/` | No variable in it is read by the app |
| `scaffold/src/`, `scaffold/tests/unit/`, `integration/`, `security/` | `src/`, `tests/` | Tests of the template itself. They no longer run from here: their imports and paths assume the repo root |
| `scaffold/design/` | `design/` | Storybook config without Storybook, empty token tables. Also holds `wireframes/compare-same-filename-reference.png`, an early Compare screenshot |
| `scaffold/devcontainer/` | `.devcontainer/` | Named "project-template"; its only command prints a reminder |

## To restore a file

`git mv` it back to the path in the "Came from" column. The moves were made
with `git mv`, so `git log --follow` shows each file's full history.
