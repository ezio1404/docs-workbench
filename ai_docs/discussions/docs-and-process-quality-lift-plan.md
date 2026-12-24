# Docs And Process Quality Lift Plan

Date: 2026-05-18 (Asia/Manila)
Status: Discussion — accepted in principle, awaiting per-session execution

## Purpose

This note captures a six-session plan to lift the documentation and process
quality of docs-workbench from its current rating of 3.4 / 5 (non-code
artifacts) to ~4.3 / 5, without touching application code.

It is written as discussion material so each session can be refined into a
focused plan before execution. The plan only addresses non-coding artifacts:
product/architecture docs, rules, living-state files, and the cross-tool agent
system. Code-level work (component decomposition, FTS5 search, etc.) is
already covered by
[`ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md`](./2026-05-17-project-rating-and-suggested-topics.md)
and
[`ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`](./2026-05-17-path-to-4-and-5-per-dimension.md)
and is out of scope here.

## Source Of Critique

This plan is the actionable response to a documentation critique performed on
2026-05-18 against:

- `AGENTS.md`, `RULES.md`, `README.md`, `NOW.md`, `BACKLOG.md`, `TODO.md`,
  `DECISIONS.md`, `CHANGELOG.md`
- `.agent/{commands,rules,skills,specs,workflows}/`
- `docs/{1-product,2-architecture,3-dev,4-qa,5-deployment,6-maintenance,7-agile}/`
- `docs/context/current.md`
- `.gitignore`, `mise.toml`, `justfile`
- Cross-references against `apps/api/tests/`, `envs/`, `.github/`, and
  `docs/2-architecture/adr/`

The critique found the architecture docs, PRD, AI documentation policy, and
`.agent/` shared system to be strong, and identified seven concrete classes of
issue: living-state drift, generic enterprise-template boilerplate, three
overlapping rules documents, small spec drift, overstated cross-tool agent
claims, missing artifacts referenced by indexes, and a PRD that is not
validated by `acceptance-criteria.md`.

## Core Principle

```text
Lift each dimension by one focused session.
One closeout per session, per the AI documentation policy.
No application code changes in this track.
Preserve historical docs — move, status-tag, or consolidate, do not delete
content that has independent value.
```

This protects the lift from becoming a sprawling refactor and keeps each
session reviewable in isolation.

## Current Repo Grounding

| File or Folder | Current State | Why It Matters |
|---|---|---|
| `BACKLOG.md` | Top "Now" section still reads "Fill in `prd.md`" though `prd.md` is filled (Draft 2026-05-16). | First file every agent reads at session start. |
| `TODO.md` | Both priorities `[x]`; references `./RULES.MD` (wrong case). | Second file every agent reads at session start. |
| `CHANGELOG.md` | Unreleased is empty despite Phase 1–9 reader perf, Compare Phase 1+2, Ask UI refactor, AI docs policy adoption shipping. | Public history of the project. |
| `DECISIONS.md` | Row 3 has placeholder date `<!-- YYYY-MM-DD -->`. | Indexed by `.agent/specs/SPEC.md`. |
| `docs/2-architecture/adr/README.md` | Index lists ADR-001 and ADR-002; ADR-003 exists on disk. | Drives architecture lookups. |
| `RULES.md` (root) | Personal-preference style; overlaps and conflicts with `docs/3-dev/coding-standards.md` and `.agent/rules/*/RULE.md`. | No precedence declared. |
| `docs/3-dev/coding-standards.md` | Generic absolutes ("Max 20 lines per function") not enforced; `apps/web/src/components/ReaderWorkspace.tsx` is 1,841 lines (verified by `wc -l` on 2026-05-18; companion rating doc records 1,766 as a stale figure). | Cited by `acceptance-criteria.md`. |
| `docs/1-product/{requirements,user-stories,roadmap}.md` | All template placeholders. | Listed in `docs/README.md` and `.agent/specs/SPEC.md` as if peers of the real `prd.md`. |
| `ai_docs/_ARCHIVE/scaffold/docs/4-qa/security-checklist.md` | OWASP A07 auth/session checks; the app is `Auth: None` per `api-contracts.md`. | Misleads any security pass. |
| `ai_docs/_ARCHIVE/scaffold/docs/5-deployment/deployment-strategy.md` | Blue-green prod, GitHub Actions, Terraform, dev→stg→main. None of these exist in the repo. | Misleads any deployment pass. |
| `ai_docs/_ARCHIVE/scaffold/docs/6-maintenance/incident-response.md` | P1 "App is down" for a localhost reader. | Tonal mismatch with product. |
| `ai_docs/_ARCHIVE/scaffold/docs/7-agile/*` | Sprint planning, standup, retro templates with no owner. | Carrying weight without value. |
| `docs/1-product/acceptance-criteria.md` | Generic CI/CD, staging, PR-review gates. `prd.md` §4 lists 12 `[x]` shipped requirements (9 Must + 3 Should, verified via `rg -c '^- \[x\]' docs/1-product/prd.md` on 2026-05-18) that this file does not validate. | `.agent/rules/cpo-cto/RULE.md:14` requires this check. |
| `docs/2-architecture/data-models.md` | Renderer values omit `html` that `system-design.md` and `api-contracts.md` both ship. | Spec drift. |
| `_template/` | Referenced by `.agent/commands/new-project.md` but does not exist. | Broken command. |
| `docs/4-qa/e2e-checklist.md` | Referenced by `.agent/specs/SPEC.md` and `docs/README.md` but does not exist. | Broken indexes. |
| `envs/.env.example` | Exists with generic template content (`APP_NAME`, `DB_HOST`, `JWT_*` etc.); its variables do not match the `DOCS_WORKBENCH_*` set documented in `setup-guide.md:53–60`. | Setup step copies the wrong example. |
| `.github/workflows/` | `.github/` exists with `ISSUE_TEMPLATE/` and `PULL_REQUEST_TEMPLATE.md`, but the `workflows/` subdirectory referenced by `deployment-strategy.md:40` does not exist. | Broken CI claim. |
| `apps/api/tests/` | 7 backend test modules (`test_*.py`) plus `conftest.py`; `justfile` and `test-plan.md` only know about top-level `tests/`. | Hidden test suite. |
| `AGENTS.md:28–32`, `.agent/README.md:14–17` | Claim that `.claude/`, `.codex/`, `.cursor/`, `.gemini/` auto-pick-up the symlinked subfolders. | Claude does; Codex/Cursor/Gemini have native rule formats that don't match this scheme. |

## Why This Belongs As One Track

These items are individually small but share a single cause: the project grew
into a real product on top of a stack-neutral template, and the template
scaffolding was never separated from the live product docs. Treating each
fix as a one-off closeout would spread the work over weeks and lose the
chance to make one structural decision (template vs. product) that unblocks
several files at once.

Doing it as one track also lets the closeouts cross-reference each other, so
the next agent reading `ai_docs/closeouts/` sees one coherent lift, not six
unrelated tidy-ups.

## Session-By-Session Plan

Each session is a single sitting (~30 min to half a day). Each produces one
closeout under `ai_docs/closeouts/YYYY-MM-DD-<slug>.md` per the AI
documentation policy.

### Session 1 — Living-State Reconciliation

| Item | Detail |
|---|---|
| Scope | Bring `BACKLOG.md`, `NOW.md`, `TODO.md`, `CHANGELOG.md`, `DECISIONS.md`, and the ADR index back in line with shipped work. |
| Files touched | `BACKLOG.md`, `TODO.md`, `CHANGELOG.md`, `DECISIONS.md`, `docs/2-architecture/adr/README.md`. |
| Exit criteria | `BACKLOG.md` "Now" reflects real next work (this lift plan; component decomposition; FTS5 design). `CHANGELOG.md` Unreleased lists the four shipped tracks. `DECISIONS.md` has no placeholder dates. ADR index lists ADR-003. `TODO.md` either has real open work or is empty with a note. |
| Verification | Run from repo root: `rg -n -e 'YYYY-MM-DD' -e 'Fill in' BACKLOG.md TODO.md DECISIONS.md` returns no template placeholders. `ls docs/2-architecture/adr/[0-9]*.md \| wc -l` matches the count of ADR rows in `docs/2-architecture/adr/README.md`. |
| Score lift | Living state 2 / 5 → 4 / 5. |
| Risk | None — no executable artifacts touched. |
| Reach 4.5 | Add `just docs:adr-index` target or pre-commit hook to regenerate the ADR index from the directory listing. |

### Session 2 — Rules Consolidation

| Item | Detail |
|---|---|
| Scope | Collapse three overlapping rules documents to one canonical source. |
| Files touched | New `.agent/rules/coding/RULE.md`; archive or delete `RULES.md`; trim `docs/3-dev/coding-standards.md` to language-specific notes only; update `AGENTS.md:50–57` "Read First" list; update `TODO.md:6`. |
| Exit criteria | One canonical rules doc named in `AGENTS.md` "Read First". `RULES.md` either moved to `archive/RULES-legacy.md` or removed. The 20-line function rule either removed, rephrased as guidance, or paired with an exemption list. |
| Verification | Run from repo root: `rg -n -e 'RULES\.MD' -e 'RULES\.md' --type md` shows zero references outside `archive/` or historical closeouts. `AGENTS.md` "Read First" section lists exactly one rules document (named in the closeout). |
| Score lift | Rules clarity 2 / 5 → 4 / 5. |
| Risk | Loss of personal-preference content from `RULES.md` if not carefully merged. Mitigated by moving rather than deleting. |
| Reach 5 | Defer lint enforcement of the function-length rule to the component-decomposition track per Open Question #8; touching `apps/web` or `apps/api` lint config is application-code change and out of scope for this lift. |

### Session 3 — Template-vs-Product Separation

This is the structural session that unlocks the others.

| Item | Detail |
|---|---|
| Scope | Move stack-neutral scaffolding into `_template/`, leaving `docs/` product-specific. |
| Files touched | Create `_template/docs/{1-product,4-qa,5-deployment,6-maintenance,7-agile}/`. Move template-only files (`requirements.md`, `user-stories.md`, `roadmap.md`, generic `deployment-*.md`, `incident-response.md`, agile templates) into the new tree. Update `docs/README.md`, `.agent/specs/SPEC.md`, and `.agent/commands/new-project.md` to point at the new layout. Fix the broken `_template/` reference in `new-project.md`. |
| Exit criteria | `docs/1-product/` contains only `prd.md`, `acceptance-criteria.md`, `ai-docs-reader-docusaurus-prd.md`, and `refactor-ask-ui-flow.md` (the live product files). `docs/{4-qa,5-deployment,6-maintenance,7-agile}/` contents are moved into `_template/docs/`. `.agent/commands/new-project.md` references a real path that resolves to the new `_template/` tree. |
| Verification | Run from repo root: `rg -n -e 'docs/4-qa' -e 'ai_docs/_ARCHIVE/scaffold/docs/5-deployment' -e 'ai_docs/_ARCHIVE/scaffold/docs/6-maintenance' -e 'ai_docs/_ARCHIVE/scaffold/docs/7-agile' --type md` returns only updated paths or intentional `_template/`-prefixed references. `rg -n '_template' --type md` finds only intentional references. `test -d _template/docs` succeeds. |
| Score lift | QA/Deploy/Maint/Agile scaffolding 2 / 5 → 4 / 5. Other product docs 1.5 / 5 → 4 / 5. |
| Risk | Breaking links from `docs/README.md`, `SPEC.md`, or existing `ai_docs/` references. Mitigated by running `rg` for all affected paths before and after the move. |
| Reach 5 | Add a `Status:` header convention to each template file (`Status: Template — kept for future projects`) so the role is self-documenting. |

### Session 4 — Index Integrity

| Item | Detail |
|---|---|
| Scope | Resolve every dangling reference to files that do not exist. |
| Files touched | Create `docs/4-qa/e2e-checklist.md` (real or stub) OR remove references from `SPEC.md` and `docs/README.md`. Replace the generic `envs/.env.example` content with the `DOCS_WORKBENCH_*` variables documented in `setup-guide.md:53–60` OR remove the `cp` line from setup. Document `apps/api/tests/` in `setup-guide.md` and `test-plan.md`, and confirm the actual test command (see Open Question #3). Remove `.github/workflows/` reference from `deployment-strategy.md` if Session 3 hasn't already moved that file. |
| Exit criteria | Every `*.md` path mentioned in `SPEC.md`, `docs/README.md`, `AGENTS.md`, and `setup-guide.md` resolves on disk. The hidden `apps/api/tests/` suite is documented and runnable from a documented command. `envs/.env.example` contains the project's actual variables. |
| Verification | Two checks, both verified working on 2026-05-18: (1) From repo root — `rg -INo '[\w./-]+/[\w./-]+\.md' .agent/specs/SPEC.md AGENTS.md \| sort -u \| while read -r p; do case "$p" in ../*) ;; *) [ -e "$p" ] \|\| echo "MISSING: $p" ;; esac; done` returns no MISSING lines. (2) From `docs/` — `cd docs && rg -INo '[\w./-]+/[\w./-]+\.md' README.md \| sort -u \| while read -r p; do case "$p" in ../*) ;; *) [ -e "$p" ] \|\| echo "MISSING: $p" ;; esac; done` returns no MISSING lines (paths in `docs/README.md` are relative to `docs/`). The `-I` flag suppresses ripgrep's filename prefix; the `/`-anchor in the regex skips bare filenames; the `../*` case-branch skips relative parent paths reviewed manually. (3) `test -s envs/.env.example && rg -q 'DOCS_WORKBENCH' envs/.env.example` passes. |
| Score lift | Index integrity 2.5 / 5 → 4.5 / 5. |
| Risk | None — additive fixes. |
| Reach 5 | Add a `just docs:check` target that runs the verification script in CI or as a pre-commit hook. |

### Session 5 — Acceptance Criteria Rewrite

| Item | Detail |
|---|---|
| Scope | Replace generic `docs/1-product/acceptance-criteria.md` with criteria that validate the real PRD. |
| Files touched | `docs/1-product/acceptance-criteria.md`. |
| Exit criteria | Each PRD §4 "Must Have" `[x]` line has a matching acceptance row that names a verification command (`pnpm --dir apps/web run lint`, `pnpm run smoke`, a Playwright test path, or a manual smoke step). Each `[ ]` "Should Have" line has an open acceptance row gated on the same shape of evidence. |
| Verification | Enumerate every `[x]` line under PRD §4 "Must Have" / "Should Have" and confirm `acceptance-criteria.md` has a matching row for each, with either a runnable command or a closeout pointer. Count check: `rg -c '^- \[x\]' docs/1-product/prd.md` equals the number of `[x]` rows in `acceptance-criteria.md`. |
| Score lift | PRD 4 / 5 → 4.5 / 5. |
| Risk | Bigger than it looks — forces honesty about which "shipped" `[x]` items have real test coverage and which were verified by inspection only. |
| Reach 5 | After Session 1's CHANGELOG backfill, add a `Verified:` column to acceptance-criteria.md citing the closeout that proved each row. |

### Session 6 — Cross-Tool Agent Scope Honesty

| Item | Detail |
|---|---|
| Scope | Rewrite overstated cross-tool claims in `AGENTS.md` and `.agent/README.md`. |
| Files touched | `AGENTS.md:14–35`, `.agent/README.md:14–25`. |
| Exit criteria | Both files state that `.agent/` is the canonical text and that auto-load behavior is tool-dependent; Claude is confirmed; Codex/Cursor/Gemini may need adapters. Both files include the word "tool-dependent" (or equivalent qualifier) within ten lines of the cross-tool claim. |
| Verification | Run from repo root: `rg -n -e 'should read the same source' -e 'read the same durable context' AGENTS.md .agent/README.md DECISIONS.md` returns no matches, OR each match is within ten lines of a "tool-dependent" qualifier. |
| Score lift | `.agent/` cross-tool claims 3 / 5 → 4 / 5. |
| Risk | None — only changes phrasing. |
| Reach 5 | Add `.cursor/rules/00-pointer.mdc` so Cursor's native MDC reader discovers `.agent/rules/`; confirm Codex and Gemini discovery paths against their current vendor docs; record the verified discovery mechanism for each tool in `DECISIONS.md`. |

## Combined Order And Time Estimate

| # | Session | Time | Depends On |
|---|---|---|---|
| 1 | Living-state reconciliation | ~1 h | — |
| 2 | Rules consolidation | ~45 min | Benefits from 1 (both edit `TODO.md`; pick a merge order) |
| 3 | Template-vs-product separation | ~4 h | Benefits from 1 (so BACKLOG/CHANGELOG references move correctly); not strictly blocked |
| 4 | Index integrity | ~30 min | Open Questions #3 and #4 answered; benefits from 3 (paths stabilize) but can run with a careful `rg` sweep if 3 is deferred |
| 5 | Acceptance criteria rewrite | ~1 h | Independent — `acceptance-criteria.md` is not touched by 3; benefits from 1 for the `Verified:` column |
| 6 | Cross-tool agent scope honesty | ~15 min | — |

Total: roughly one focused day spread across 4–6 sittings. Only the
`TODO.md` merge order between Sessions 1 and 2 is a hard ordering
constraint; every other pair can run in any order or in parallel given a
careful pre/post-edit `rg` sweep. 3 remains the keystone because it
removes the largest structural ambiguity, but it is not a strict
prerequisite for 4 or 5.

## Pros And Cons

### Pros

- Each session is a single closeout in scope — fits the AI documentation
  policy without invention.
- The template-vs-product separation (Session 3) is the keystone; it fixes
  three categories of issue at once: dangling `_template/` reference,
  scaffolding contradicting PRD, and the "is `docs/` live or template?"
  ambiguity that confuses every agent that reads it.
- No application code is touched — zero regression risk to runtime.
- The per-session score lifts are measurable against the prior rating
  table, so the work has a verifiable end state.
- Closeouts and exit criteria are named per session — easy to verify and
  hard to fake.

### Cons

- Session 5 (acceptance criteria) may surface uncomfortable truths: some
  `[x]` items in the PRD may not have automated verification, only
  inspection.
- Session 3 (template split) touches paths referenced from many places —
  a missed `rg` could leave broken links until the next sweep.
- The lift improves docs hygiene, not user-visible product features.
  Treat as a foundation pass, not a feature.
- If Session 3 is skipped, Sessions 4 and 5 become messier — Path 1
  (status-tagging in place) would have to be chosen instead.

## Open Questions For Refinement

These should be answered before the first session starts, not deferred:

1. **Template path choice.** Path 1 (status-tag each scaffolding file in place,
   keep them in `docs/`) or Path 2 (move into `_template/`)? Path 2 is
   recommended above; Path 1 is a fallback if `_template/` is deferred.
2. **`RULES.md` disposition.** Delete, archive under `archive/`, or keep with
   a redirect note? Default recommendation: archive under
   `archive/RULES-legacy.md` so historical context is preserved.
3. **`apps/api/tests/` runner.** What is the documented command to run those
   eight backend test files today? `pnpm --filter @docs-workbench/api`?
   A direct `uv run pytest apps/api/tests`? Confirm before Session 4
   updates `setup-guide.md` and `test-plan.md`.
4. **`envs/.env.example` content.** Should the example include AI agent
   command overrides (`DOCS_WORKBENCH_AGENT_CC_COMMAND`, etc.), or only
   variables the user normally edits? Recommend: include all variables
   from `setup-guide.md:53–60`, with comments marking optional ones.
5. **Acceptance verification depth.** For each PRD `[x]` row, is a
   pointer to a closeout sufficient, or does each need a runnable command?
   Recommend: command if one exists, closeout link otherwise, and an
   open `[ ]` marker for any `[x]` row that has neither.
6. **ADR-003 in scope for the index fix?** Yes — Session 1 adds it. Should
   ADR-004 also be reserved now for the Planning Workspace direction
   discussed in `fluid-planning-board-ai-agent-workflow.md`? Recommend:
   no — reserve only when the Planning Workspace direction is accepted.
7. **CI workflow.** Session 4 currently removes the `.github/workflows/`
   reference because no workflows exist. Should the same session add a
   minimal smoke workflow instead? Recommend: out of scope here; track
   as a separate `ai_docs/closeouts/`-led item if desired.
8. **Lint enforcement for function length.** Session 2 stops at rephrasing.
   Should the lift commit to actually enforcing it (Session 2 "Reach 5")
   in this track or defer to the component-decomposition track that
   `2026-05-17-project-rating-and-suggested-topics.md` already names?
   Recommend: defer to the decomposition track to avoid mixing concerns.

## Risks And Guardrails

| Risk | Guardrail |
|---|---|
| Session 3 (template move) breaks references in `ai_docs/`, `BACKLOG.md`, or generated `_template/` script paths. | Run `rg -nF 'docs/4-qa' . && rg -nF 'ai_docs/_ARCHIVE/scaffold/docs/5-deployment' . && rg -nF 'ai_docs/_ARCHIVE/scaffold/docs/6-maintenance' . && rg -nF 'ai_docs/_ARCHIVE/scaffold/docs/7-agile' .` before and after; diff the lists. |
| Closeouts accumulate without updating `docs/context/current.md`. | Per the AI documentation policy, update `current.md` only when current focus/source-of-truth changes. Sessions 1, 3, and 5 are candidates; Sessions 2, 4, 6 likely are not. Decide per session and state the choice in the closeout. |
| Session 5 reveals `[x]` PRD items lack evidence and the section becomes a punch list. | Acceptable outcome — that is the truth. Concrete mitigation: mark such rows `[~]` (partial) or `[?]` (unverified) in both `prd.md` and `acceptance-criteria.md`; for each, append a new bullet to `BACKLOG.md` "Now" with the missing verification work named. The Session 5 closeout enumerates the resulting list. |
| The lift gets paused mid-track and leaves partial structure. | Each closeout MUST end with a "Safe Re-Entry" line naming (a) which files are now consistent, (b) which other files reference the changes, and (c) the next session's blocking inputs. After 1+2+3+4 the repo is at ~4.0 / 5 even without Sessions 5 and 6, because Acceptance Signal bullets 1, 2, 4, 5, and 7 are already satisfied. |
| Scope creep into application code. | Out of scope by design. Component decomposition, FTS5, Compare v2 belong to the rating doc's roadmap, not here. Any code change requires a separate closeout and a new track. |

## Acceptance Signal For The Whole Track

The lift is done when all of the following are true:

- A cold reviewer opens `AGENTS.md`, follows its "Read First" links, and is
  not steered toward stale or contradictory rules.
- `BACKLOG.md`, `NOW.md`, `TODO.md`, `CHANGELOG.md`, `DECISIONS.md`, and the
  ADR index read as consistent and current.
- `docs/1-product/acceptance-criteria.md` validates the PRD's `[x]` rows.
- Every `*.md` referenced by `SPEC.md`, `docs/README.md`, `AGENTS.md`, and
  `setup-guide.md` exists on disk.
- `docs/4-qa,5-deployment,6-maintenance,7-agile/` either describe the live
  local-only product, or have been moved to `_template/`.
- Cross-tool agent claims in `AGENTS.md` and `.agent/README.md` are accurate.
- Each session has one closeout under `ai_docs/closeouts/` linked from its
  successor's closeout.

When all seven hold, the prior rating moves from 3.4 / 5 to ~4.3 / 5 on the
documentation/process dimensions without any application code change.

## Current Recommendation

Run the six sessions in the order given. Start with Session 1 (lowest
dependency, highest signal-to-noise) and Session 6 (smallest scope), which
can also share a single sitting. Then schedule Session 3 (keystone). Sessions
4 and 5 fall out of Session 3 naturally.

If only one session is run, it should be **Session 1** — it touches the files
every agent reads at session start, and a one-hour pass eliminates the most
common drift confusion.

If two sessions are run, add **Session 3** — it removes the largest
structural ambiguity in the repo (template vs. product).

## Source Of Truth

- `docs/3-dev/ai-documentation-policy.md`
- `.agent/skills/ai-documentation-policy/SKILL.md`
- `.agent/specs/SPEC.md`
- `ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md`
- `ai_docs/discussions/2026-05-17-path-to-4-and-5-per-dimension.md`
- `docs/1-product/prd.md`
- `docs/2-architecture/system-design.md`, `api-contracts.md`, `data-models.md`
- `AGENTS.md`, `RULES.md`, `BACKLOG.md`, `NOW.md`, `TODO.md`,
  `CHANGELOG.md`, `DECISIONS.md`
- `docs/context/current.md`
- Critique session transcript on 2026-05-18 (this discussion's parent
  conversation).
