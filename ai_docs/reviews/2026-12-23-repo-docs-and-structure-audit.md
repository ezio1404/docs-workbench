# Repo docs and structure audit

Date: 2026-12-23 (Asia/Manila)
Status: Findings recorded. §1 to §3 acted on the same day; §4 and §5 list what is still open.
Reviewer: Claude Code (Fable 5.2)
Applied changes: [`../closeouts/2026-12-23-repo-docs-audit-and-reorg.md`](../closeouts/2026-12-23-repo-docs-audit-and-reorg.md)

Paths in the "Finding" columns are the paths at the time of the audit. Most of
those files have since moved; [`../_ARCHIVE/README.md`](../_ARCHIVE/README.md)
maps old paths to new ones.

## Scope and method

All 840 tracked files were mapped, and the 394 Markdown files were read or
sampled. A script checked 4,315 path references (Markdown links and backticked
repo paths) against the disk. Nothing in `apps/` was reviewed as code.

## Summary

The product docs that matter are sound: the PRD, ADRs 002 to 011, the API
contracts, `ROADMAP.md`, `GOALS.md`, `DECISIONS.md` and 103 closeouts tell one
consistent story. Three things were wrong:

1. Files in the wrong place.
2. Status written in nine files, of which one and a half were current.
3. About 45 project-template files that were never adapted or removed.

The owner's decision (2026-12-23): archive rather than delete, into
`ai_docs/_ARCHIVE/`; keep `GOALS.md`, `ROADMAP.md`, `NEXT.md` and `NOW.md` as
the living set; keep the `.airead` app data tracked.

## 1. Files in the wrong place

| Finding | Outcome |
|---|---|
| 9 working docs in the repo root (6 dated decisions and spikes, 2 how-tos, `RULES.md`) | Moved to `ai_docs/discussions/`, `docs/3-dev/`, `.agents/rules/coding/` |
| `ai_docs/_ONGOING/` held 8 tracks, 5 closed since June | Closed tracks moved to `ai_docs/_DONE/` |
| 4 refactor and session notes in `docs/3-dev/` | Moved to `ai_docs/refactors/` and `ai_docs/handoffs/` |
| `ai_docs/code-editors/`, a bucket no policy mentions | Moved under `ai_docs/discussions/` |
| `ai_docs/__test/`, render fixtures inside the docs vault | Moved to `tests/fixtures/markdown-vault/` |
| Policy named `ai_docs/validation-YYYY-MM-DD/`; the folder is `ai_docs/validation/` | Policy, skill and indexes corrected |
| `SPEC.md` and `docs/README.md` listed files that do not exist (`CODEX.md`, `docs/4-qa/e2e-checklist.md`) | Both indexes rewritten against the real tree |

## 2. Status files

| Finding | Outcome |
|---|---|
| `NOW.md`: 273 lines, of which 247 were May to June history | Trimmed to 29 lines; history archived |
| `NEXT.md`: accurate only to 2026-07-10, a hand-kept copy of the roadmap's queue | Snapshot archived. `NEXT.md` is now the queue itself, moved out of `ROADMAP.md` §4 and §5 |
| `BACKLOG.md`: scaffold items, shipped tracks unchecked | Archived. No open item was lost |
| `TODO.md`: one open item | Archived. The open item (real-vault metrics rerun) is in `NEXT.md` |
| `docs/context/current.md`: 285 lines, last updated 2026-06-25 | Archived. `NOW.md` is the handoff |
| `ai_docs/____Tracking/`: two ledgers, last maintained in June | Archived. Track status is `ROADMAP.md` §3 |
| `docs/1-product/roadmap.md`: template milestones | Archived |
| ADR-007, 008 and 009 still `Proposed` after shipping and owner ratification | Set to `Accepted`, with the basis written in each status line |
| `ai_docs/_ONGOING/upgrade-plan/README.md` says BE and DB are planning artifacts | **Open.** Stale; see `ROADMAP.md` §6 |

Each remaining file now answers one question and nothing else repeats it:
`GOALS.md` why, `ROADMAP.md` status, `NEXT.md` order, `NOW.md` in flight.

## 3. Project-template leftovers

All archived under `ai_docs/_ARCHIVE/scaffold/`.

| Finding | Evidence that it was dead |
|---|---|
| `docs/5-deployment/`, `docs/6-maintenance/`, `docs/7-agile/` (12 files) | Generic text; one commit each, never edited |
| `docs/1-product/requirements.md`, `user-stories.md`; `docs/4-qa/uat-template.md`, `performance-checklist.md`, `security-checklist.md` | Unfilled placeholders |
| `docs/2-architecture/adr/001-example.md` | The template's example, dated 2025 |
| `infra/` | The Dockerfile copies `requirements.txt` and runs `src.main:app`; neither exists. Terraform targets AWS for a local-first app |
| `envs/.env.example` | No variable in it is read anywhere in `apps/`, `tools/` or the launchers |
| `src/`, `tests/unit/`, `tests/integration/`, `tests/security/` | Tests of the template. `just smoke` passed only if `status == "template"` |
| `design/` | Storybook is not a dependency; token tables are empty |
| `.devcontainer/` | Named "project-template"; its only command prints a reminder |
| `docs/3-dev/coding-standards.md` duplicated `.agents/rules/coding/RULE.md` | Project-specific parts merged into the rule file; the rest archived |

Also fixed: `justfile` no longer runs the scaffold; `lint`, `unit` and `smoke`
call the real app scripts through turbo. `pyproject.toml` no longer describes
itself as a generated scaffold.

## 4. Still missing

| Gap | Evidence |
|---|---|
| No CI | `.github/` has templates but no `workflows/` |
| No end-to-end tests | `package.json` has `test:e2e`; there is no `tests/e2e/` and Playwright is not installed. The CDP scripts in `tools/` are run by hand |
| No web unit tests | The web `test` script is `tsc --noEmit` |
| No licence | `LICENSE` says "TBD". Blocks distribution |
| Versions are `0.0.0` | `package.json`, `pyproject.toml` |

## 5. Still open

- **Policy checks fail on a Windows checkout.**
  `tools/reader-prefetch-policy-check.cjs` matches source text with `\n`, and
  `core.autocrlf=true` checks files out with CRLF. `.gitattributes` now forces
  LF, which fixes new checkouts. This working copy keeps CRLF until its files
  are checked out again.
- **Repo skills are not discovered on Windows.** `.claude/skills` and
  `.claude/commands` are symlinks in git. With `core.symlinks=false` they check
  out as text files, so Claude Code does not load the six shared skills or six
  commands. Fix: Windows Developer Mode, `git config core.symlinks true`, check
  the two paths out again.
- **19 of the 25 scripts in `tools/` are wired into no script or recipe.** They
  are flat files with long prefixes (13 `reader-*`, 6 `board-*`).
- **The archive is inside the docs vault.** Scaffold text will appear in the
  app's tree and search results when `ai_docs/` is the open folder.
- **Orphaned sidecars.** Two from earlier moves
  (`ai_docs/.airead/bookmarks/validation-2026-05-17/…`,
  `ai_docs/.airead/annotations/document-type-support/…`) and one from this
  pass (`docs/.airead/bookmarks/1-product/requirements.md.bookmarks.json`).
  Kept, as the app data is to be preserved.
- **Bare mentions of retired names in dated notes** (`BACKLOG.md`, `TODO.md`,
  `docs/context/current.md`, `RULES.md`) were left as written. Every Markdown
  link was rewritten; no link broke.
- **11 buckets under `ai_docs/`**, several with one to three files, and 104
  closeouts that nothing reads back. Not changed.
- **Six launcher scripts in the repo root.** Left for `NEXT.md` N2, which
  changes them.

## 6. Recommended order

1. Add one CI workflow: API tests, web `lint` and `build`.
2. Check this working copy out again so the LF rule and the symlinks take effect.
3. Choose a licence.
4. Group `tools/` by area and give each script a `just` recipe, or archive the
   ones that only proved a finished phase.
5. Refresh the documents still marked Stale in `ROADMAP.md` §6.
