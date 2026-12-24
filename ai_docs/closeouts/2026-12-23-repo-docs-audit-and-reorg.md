# Repo docs audit, reorganization and archive closeout

Date: 2026-12-23 (Asia/Manila)
Status: Complete (uncommitted; moves are staged as renames)

## Scope

Two passes in one session. Findings:
[`../reviews/2026-12-23-repo-docs-and-structure-audit.md`](../reviews/2026-12-23-repo-docs-and-structure-audit.md).

1. **Reorganize.** Misplaced files moved to where the routing policy puts them.
2. **Archive.** The owner chose to archive, not delete: stale status files and
   the unused project scaffold moved into `ai_docs/_ARCHIVE/`, and the living
   set reduced to `GOALS.md`, `ROADMAP.md`, `NEXT.md`, `NOW.md`.

Nothing was deleted. The `.airead` app data stays tracked. Out of scope:
launcher scripts, `tools/` layout, CI, licence, the `ai_docs` bucket list.

## Pass 1: moves

| From | To |
|---|---|
| Six dated root docs (`CITATION-SCHEMA-DECISION-…`, `GROUNDED-ASK-INTEGRATION-…`, `PAGE-VALUE-DISCUSSION-…`, three `COMPARE-…`) | `ai_docs/discussions/`, renamed `YYYY-MM-DD-slug.md` |
| `THEME-GENERATION.md`, `CENTRALIZED-AGENT-SETUP.md` | `docs/3-dev/` |
| `RULES.md` | `.agents/rules/coding/RULE.md`, listed in `AGENTS.md` "Read First" |
| Four refactor and session notes in `docs/3-dev/` | `ai_docs/refactors/`, `ai_docs/handoffs/` |
| `ai_docs/code-editors/` | `ai_docs/discussions/code-editors/` |
| `ai_docs/__test/` | `tests/fixtures/markdown-vault/` |
| Five closed tracks in `ai_docs/_ONGOING/` | `ai_docs/_DONE/` |

## Pass 2: archive

Full old-path to new-path table: [`../_ARCHIVE/README.md`](../_ARCHIVE/README.md).

| Group | What |
|---|---|
| `_ARCHIVE/living-state/` | `BACKLOG.md`, `TODO.md`, the 2026-06-28 `NEXT.md`, 247 lines of `NOW.md` history, `docs/context/current.md` |
| `_ARCHIVE/tracking/` | The whole `ai_docs/____Tracking/` folder (two ledgers, two roadmap snapshots) |
| `_ARCHIVE/scaffold/` | `infra/`, `envs/`, `src/`, `design/`, `.devcontainer/`, `tests/unit/`, `tests/integration/`, `tests/security/`, `docs/5-deployment/`, `docs/6-maintenance/`, `docs/7-agile/`, eight placeholder docs, `docs/3-dev/coding-standards.md` |

## Living docs after this session

| File | Change |
|---|---|
| `NEXT.md` | Rewritten. It is now the ordered queue, moved unchanged out of `ROADMAP.md` §4 and §5 (item numbers N1 to N3, X1 to X6 kept), plus a table of where each item is defined |
| `ROADMAP.md` | §4 and §5 are two-line pointers to `NEXT.md`. §6 verdicts updated for the archived files. §1 to §3 untouched |
| `NOW.md` | 273 lines to 29. Points at `NEXT.md` |
| `GOALS.md` | Pointers only, and guard rail 3 now carries both measurements (October WSL2, and 2026-12-23 native Windows from the latency audit). Guard rail numbers unchanged |

## Other changed files

- `AGENTS.md`, `.agents/rules/cpo-cto/RULE.md`, `.agents/rules/overall-architecture/RULE.md`,
  `.agents/specs/SPEC.md`, `.agents/skills/ai-documentation-policy/SKILL.md`,
  `docs/3-dev/ai-documentation-policy.md`, `docs/README.md`, `ai_docs/README.md`:
  describe the new layout; no reference to a retired file remains in them.
- `.agents/rules/coding/RULE.md`: the project-specific parts of
  `coding-standards.md` appended. Another session's "No god files" section,
  added the same day, is kept.
- ADR-007, 008, 009: `Proposed` to `Accepted`, with the basis in each status line.
  `docs/2-architecture/adr/README.md` updated; row 001 marked unused.
- `justfile`: `lint`, `unit`, `integration`, `smoke` call the package scripts
  directly; the scaffold branches are gone.
- `pyproject.toml`: real description; `norecursedirs` keeps pytest out of `ai_docs/`.
- `.gitattributes` (new): LF everywhere, CRLF for `.cmd` and `.ps1`.
- `.gitignore`: exception for the archived `.env.example`.
- `docs/3-dev/setup-guide.md`, `docs/4-qa/test-plan.md`,
  `docs/1-product/acceptance-criteria.md`, `.github/PULL_REQUEST_TEMPLATE.md`:
  lines that pointed at archived files now state what is true.
- Path references rewritten in dated notes (229 lines across the two passes).
  Only path text changed.
- `ai_docs/.airead/` (pass 1 only): vault paths for the five closed tracks
  rewritten from `_ONGOING/` to `_DONE/`.
- Comment lines only in `apps/api/docs_workbench_api/models.py`,
  `apps/web/src/lib/generated/api-types.ts`,
  `apps/web/src/components/AskSourcesPanel.tsx`,
  `apps/web/src/features/compare/useComparePaneMarks.ts`.

## Verification

- Reference check over every Markdown file, before and after each pass: no
  Markdown link stopped resolving, and the two links that were already broken
  (a `.agent/` typo in `discussions/UPGRADE/cgp_7.md`) were fixed. Bare mentions of retired names in dated
  notes (`BACKLOG.md`, `TODO.md`, `docs/context/current.md`, `RULES.md`) were
  left as written.
- `pnpm --filter @docs-workbench/web lint` (line caps and `tsc --noEmit`): passed.
- `py_compile` on `models.py` and a `tomllib` parse of `pyproject.toml`: passed.
- `pnpm run smoke:prefetch`: **fails**, and did before this session. The check
  matches source with `\n` and this checkout has CRLF. The file it reads is
  identical to `HEAD`, and the check passes once line endings are normalized.
- Not run: the API tests (no `uv` or pytest on this machine), `vite build`,
  `just` (not installed).
- `git status`: 96 renames, 69 modified, 6 added, nothing deleted.

## Source Of Truth

- Queue: `NEXT.md`. Status: `ROADMAP.md`. Focus: `NOW.md`. Why: `GOALS.md`.
- Routing: `docs/3-dev/ai-documentation-policy.md`. Archive map: `ai_docs/_ARCHIVE/README.md`.

## Remaining Risk

- `justfile` and the `norecursedirs` setting are untested here.
- This working copy keeps CRLF until its files are checked out again; until
  then the policy checks fail and the bash launchers hold CRLF.
- The archive sits inside the docs vault, so scaffold text shows up in the
  app's tree and search when `ai_docs/` is open.
- `ai_docs/.airead/index/search.sqlite3` still indexes the old paths until the
  next scan.
- The render fixtures are no longer in the `ai_docs` vault; scan
  `tests/fixtures/markdown-vault/` to use them.
- One bookmark on `docs/1-product/acceptance-criteria.md` quotes a line that
  changed, and the bookmark sidecar for `docs/1-product/requirements.md` is
  orphaned.
- The `Citation` docstring change alters one `description` string in the
  OpenAPI schema.
