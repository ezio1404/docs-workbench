# Validation — Performance / Tests / Docs Cluster

Date: 2026-05-17
Validates: Performance, Test coverage, Documentation & process
Companion to: `2026-05-17-project-rating-and-suggested-topics.md`,
`2026-05-17-path-to-4-and-5-per-dimension.md`

Scope: cross-check the rating + roadmap claims for these three dimensions
against repo state. Every claim quoted is anchored to a file path and line
number. Numbers come from the handoff docs themselves, not memory.

---

## Performance — phase claims and numbers

### Phase 1–9 shipped, bundle endpoint deliberately not built — CONFIRMED

The rating doc claims "Phase 1–9 measurement-driven; cold p95 < 250 ms gate
held" (`ai_docs/discussions/2026-05-17-project-rating-and-suggested-topics.md:36`) and
the closeout note explicitly says
"Phases 1/9 through 9/9 are shipped"
(`ai_docs/performance/2026-05-17-reader-performance-track-closeout.md:3`)
plus "Do not implement `/api/read-bundle` now"
(`ai_docs/performance/2026-05-17-reader-performance-track-closeout.md:12`).

The directory listing matches the X/9 sequence — every phase has a handoff
file, plus the integrated strategy, closeout, and a compact summary folder:

```
ai_docs/performance/
  2026-05-16-reader-performance-integrated-strategy.md
  2026-05-16-reader-performance-phase-1-handoff.md
  2026-05-16-reader-performance-phase-2-handoff.md
  2026-05-16-reader-performance-phase-3-handoff.md
  2026-05-16-reader-performance-phase-4-handoff.md
  2026-05-16-reader-performance-phase-5-handoff.md
  2026-05-16-reader-performance-phase-6-measurement-handoff.md
  2026-05-16-reader-performance-phase-7-live-measurement.md
  2026-05-16-reader-tab-switch-cache-latest-wins.md
  2026-05-16-reader-tab-switch-followups.md
  2026-05-17-reader-performance-phase-8-prefetch-tuning.md
  2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md
  2026-05-17-reader-performance-track-closeout.md
  reader-performance-track/{README.md, phase-results.md}
  reader-prefetch-cache-stable-layout.md
```

The bundle decision is anchored across three docs:

- closeout doc:12 — "Do not implement `/api/read-bundle` now."
- phase-8 doc:78 — "Do not implement `/api/read-bundle`."
- phase-9 doc:84 — "Do not implement `/api/read-bundle`."
- phase-results.md:43 — "Do not implement `/api/read-bundle` now."

Verdict: claim accurate.

### "Cold p95 < 250 ms" — CONFIRMED, but two distinct numbers

The rating doc cites one number ("cold p95 < 250 ms gate held",
`2026-05-17-project-rating-and-suggested-topics.md:36`). The repo actually
has two measured numbers, both under the gate:

| Source | Sample shape | Cold p95 |
|---|---|---:|
| Phase 8 shuffled gate (`2026-05-17-reader-performance-phase-8-prefetch-tuning.md:69`) | `--sample 50 --shuffle --seed 20260517` | **227.7 ms** |
| Phase 9 sequential (`2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md:64`) | `--offset 0 --sample 20 --wait-ms 750` | **201.1 ms** |
| Closeout doc (`2026-05-17-reader-performance-track-closeout.md:33`) | restates Phase 8 | 227.7 ms |
| `docs/context/current.md:21` | restates Phase 8 | 227.7 ms |

The 250 ms threshold is the gate for re-opening the `/api/read-bundle`
question:
"Revisit only if reason-attributed cold p95 exceeds `250 ms`"
(`2026-05-17-reader-performance-track-closeout.md:37`).

Verdict: claim accurate.

### "Prefetch waste cut from 5–6× to 0–1.24×" — APPROXIMATELY ACCURATE

The "5–6×" upper bound is a rounding. Exact pre-tuning numbers from
Phase 7, table at `2026-05-17-reader-performance-phase-8-prefetch-tuning.md:42–45`:

| Phase 7 run | Cold p95 | Waste / opened |
|---|---:|---:|
| Offset 80 | 330.2 ms | **5.30** |
| Offset 40 | 251.7 ms | **6.85** |

Post-tuning Phase 8 results, same doc:62–69:

| Post-tuning run | Cold p95 | Waste / opened |
|---|---:|---:|
| Offset 40 sequential | 44.1 ms | **0.00** |
| Offset 80 sequential | 48.3 ms | **0.00** |
| Shuffle gate | 227.7 ms | **1.24** |

Phase 9 sequential confirmed 0 waste again
(`2026-05-17-reader-performance-phase-9-prefetch-reason-attribution.md:65`):
"Prefetch waste | 0".

So the rating-doc summary "5–6× to 0–1.24×" is a fair compression of 5.30 /
6.85 (pre) and 0.00 / 1.24 (post). The 5.30 figure rounds *down* to "5×",
the 6.85 rounds *up* to "7×"; "5–6×" is slightly low at the top end but
not misleading. Worth pinning the exact numbers in the rating doc.

Verdict: accurate within reasonable rounding; recommend pinning exact
values.

---

## Performance — instrumentation

### `readerPerfCollector.ts` — EXISTS, well-defined

`apps/web/src/features/reader-cache/readerPerfCollector.ts` (221 lines).
What it actually exposes:

- Storage: `localStorage` key `"docs-workbench.reader-perf.v1"`, capped at
  `MAX_EVENTS = 1000` (lines 3–4).
- Public global: `window.docsWorkbenchReaderPerf` with `clear`,
  `exportJson`, `snapshot`, `summary` (lines 60–65, 206–211).
- Summary surface (`ReaderPerfSummary`, lines 27–51):
  - `measurements.clickToDocumentPaint` (all paints)
  - `measurements.coldDocumentFirstPaint` (reason=`read`)
  - `measurements.warmCacheDocumentPaint` (reason=`cache`)
  - `measurements.swrDocumentRepaint` (reason=`swr`)
  - `measurements.marksHydration`
  - Each as a NumericSummary with `count`, `max`, `p50`, `p95`
    (lines 12–17, 112–120).
  - `prefetch.hits`, `prefetch.waste`, `prefetch.cancelled`,
    `prefetch.completed`, `prefetch.wasteRate`
  - `prefetch.byReason` — reason-keyed map with same shape (lines 136–163).
  - `swr.notModified`, `swr.revalidated`, `sidecarHydrationErrors`.
- Event kinds (`apps/web/src/features/reader-cache/readerPerf.ts:1–12`):
  `aborted_request`, `cache_hit`, `click_to_document_paint_ms`,
  `marks_hydration_ms`, `prefetch_cancelled`, `prefetch_hit`,
  `prefetch_waste`, `sidecar_hydration_error`, `stale_response_ignored`,
  `swr_not_modified`, `swr_revalidated`.

### `tools/reader-perf-cdp-measure.cjs` — EXISTS

173 lines. Flags supported (lines 8–21):

| Flag | Env var | Default |
|---|---|---|
| `--url` | `APP_URL` | `http://127.0.0.1:5173` |
| `--cdp` | `CDP_URL` | `http://127.0.0.1:9333` |
| `--sample` | `SAMPLE_SIZE` | `15` |
| `--offset` | `SAMPLE_OFFSET` | `0` |
| `--wait-ms` | `WAIT_MS` | `650` |
| `--summary-only` | `SUMMARY_ONLY=1` | off |
| `--shuffle` | `SHUFFLE=1` | off |
| `--seed` | `SHUFFLE_SEED` | `1337` |

It walks the live DOM by filtering buttons whose text contains a known
type token (`MD|TXT|HTML|PDF|DOCX|XLSX|CSV`, line 85), clicks them, and
reads back `window.docsWorkbenchReaderPerf.summary()` (line 133).

There is also `tools/reader-prefetch-policy-check.cjs` (the smoke guard
referenced in Phase 9): it greps `apps/web/src/app/AppShell.tsx` for
forbidden tokens (`VISIBLE_TREE_PREFETCH_LIMIT`,
`collectExpandedDocumentPaths`, etc.) and required prefetch reason
strings (`reader-pagination`, `adjacent-reader-tab`,
`document-tree-intent`, …) — `tools/reader-prefetch-policy-check.cjs:10–26`.
Wired into `pnpm run smoke` via `package.json:15–16`:

```
"smoke": "pnpm run smoke:prefetch && turbo run smoke",
"smoke:prefetch": "node tools/reader-prefetch-policy-check.cjs"
```

### Gap the rating doc did not flag

The CDP measurement script requires a **running Chromium with CDP open**
(`docs/context/current.md:41–42`: "requires a running Chromium CDP
endpoint, defaulting to `http://127.0.0.1:9333`"). It is not a
self-contained binary the way Playwright is. That matters for Reach 4
"Keep the measurement script in CI" (see pressure-test below).

Verdict: instrumentation claims accurate; CI-readiness is a separate
question the docs do not address.

---

## Tests — what's actually there (inventory)

### Root `tests/` — three directories, three files, three test functions total

`ls tests/`: `integration  security  unit`. **`tests/e2e/` does not
exist.** This contradicts the rating doc (line 231–232: "`tests/unit`,
`tests/integration`, `tests/e2e`, `tests/security` directories exist;
coverage is light"). It also breaks two Reach-4 acceptance signals in
the roadmap doc:

- `2026-05-17-path-to-4-and-5-per-dimension.md:303` — "Playwright e2e ...
  `tests/e2e/`"
- `2026-05-17-path-to-4-and-5-per-dimension.md:314` — "Accessibility
  tests in Playwright (axe-core). `tests/e2e/`"

The three test files present:

| File | Lines | Test fns | What it does |
|---|---:|---:|---|
| `tests/unit/test_template_contract.py` | 16 | 1 | Asserts `project_contract()` returns `status="template"` and lists `docs/1-product/prd.md`. **Template scaffold test, not product test.** |
| `tests/integration/test_project_scaffold_contract.py` | 18 | 1 | Asserts `AGENTS.md`, `.agent/specs/SPEC.md`, `CLAUDE.md`, `CODEX.md`, `GEMINI.md` exist. **Template scaffold test.** |
| `tests/security/test_env_contract.py` | 24 | 1 | Asserts `envs/.env.example` does not contain hard-coded secrets like `SECRET_KEY=changeme`. **Template scaffold test.** |

All three are leftover **template scaffold** tests — none exercises any
docs-workbench API endpoint or React component. The rating doc's "light
coverage" is generous: the root `tests/` tree has *no* product test code.

### `apps/api/tests/` — real backend tests, ~105 tests across 7 files

| File | Lines | Test fns |
|---|---:|---:|
| `apps/api/tests/conftest.py` | 17 | 0 |
| `apps/api/tests/test_ai_workflow.py` | 573 | 23 |
| `apps/api/tests/test_annotations.py` | 176 | 5 |
| `apps/api/tests/test_assets_api.py` | 109 | 3 |
| `apps/api/tests/test_bookmarks.py` | 196 | 6 |
| `apps/api/tests/test_path_registry.py` | 498 | 24 |
| `apps/api/tests/test_vault.py` | 585 | 38 |
| `apps/api/tests/test_vault_tokens.py` | 98 | 6 |
| **Total** | **2,252** | **~105** |

So the API side is well-tested. The rating-doc score (2.5) lumps the
healthy `apps/api/tests/` with the empty root `tests/` and the missing
`tests/e2e`, which mathematically averages out but obscures the picture:
**API tests are at ~3.5, root tests are at ~1, frontend has nothing.**

### Frontend tests — NONE

`apps/web/package.json:10` defines `"test": "tsc --noEmit"`. That is
type-checking, not testing. There is no Vitest/Jest harness, no
Playwright. The roadmap doc's Reach-4 item §10.3 (e2e for "pick folder →
open doc → annotate → bookmark → compare → search → ask") starts from
zero.

---

## Tests — CI gates today

**There is no CI.** `.github/` contains only:

```
.github/
  ISSUE_TEMPLATE/
  PULL_REQUEST_TEMPLATE.md
```

`.github/workflows/` **does not exist**. No workflow files. No
GitHub Actions. No perf regression gate. No coverage gate. No e2e gate.

The `justfile` has `unit`, `integration`, `e2e`, `security`, `smoke`
targets (lines 15–34), but every one of them is opportunistic — it falls
back to "No Python X tests found." or skips the step when a stack is
missing. `pnpm run test:e2e` (`package.json:14`) bails out if Playwright
isn't installed and prints "Run pnpm run e2e:install."

`.pre-commit-config.yaml` is bare:

- `check-yaml`
- `end-of-file-fixer`
- `trailing-whitespace`
- `check-added-large-files`
- `gitleaks`

No lint, no test, no typecheck gate at commit time either.

### Implication for Reach-4 / Reach-5 acceptance signals

Roadmap §6 "Defend" expects "the measurement script ... in CI on a fixture
vault. Regressions should fail the build"
(`2026-05-17-path-to-4-and-5-per-dimension.md:191–192`). Roadmap §10.5
expects "`just test` and `just e2e` run on PRs ... `.github/workflows/`"
(line 305). Roadmap §10.7 names `.github/workflows/perf.yml` (line 312).
**None of these can extend an existing workflow because there are none.**
Reach 4 for tests, and the "defend" half of Reach 4 for perf, require
creating the CI surface from scratch — a workflow-bootstrap topic the
rating docs treat as a one-line bullet.

---

## Docs / process — what's actually there

### Files the roadmap doc relies on — most present, a few stale

| Roadmap item | Path | Present? | Notes |
|---|---|---|---|
| §8.1 `NOW.md` reset | `NOW.md` | Present | Confirmed stale: lines 8–11 still say "Fill in `docs/1-product/prd.md`. Confirm the first milestone in `BACKLOG.md`. Replace template examples with project-specific source and tests." — pure template language. |
| §8.2 `CHANGELOG.md` backfill | `CHANGELOG.md` | Present | Confirmed empty: only the Keep-a-Changelog scaffold with `<!-- new features not yet released -->` placeholders (lines 11–19). |
| §8.3 ADR index page | `docs/2-architecture/adr/README.md` | Present | Has index table listing 001 and 002 (lines 19–23). |
| §8.4 promote `.airead/` to ADR | new ADR | Not present | The `.airead/` decision lives in `DECISIONS.md:9`. |
| §8.6 system-design page | `docs/2-architecture/system-design.md` | Present | 117 lines, Last Updated 2026-05-14 (lines 1–4); content is reasonable but predates phases 8–9. |
| `docs/context/current.md` | Present | Yes | Up to date — references Phase 9 (lines 5, 36). |

### `.agent/` rules tree — all three rules present

- `.agent/rules/overall-architecture/RULE.md`
- `.agent/rules/cpo-cto/RULE.md`
- `.agent/rules/repo-hygiene/RULE.md`

Plus `.agent/{commands,skills,specs,workflows}/` are all populated
(commands: `ship`, `prd`, `plan`, `adr`, `new-project`, `review`;
skills: `local-browser-verification`, `docs-grounded-markdown`;
workflows: `project-change`, `ai-assisted-change`).

### ADRs

`docs/2-architecture/adr/` has:

- `README.md` (index)
- `template.md`
- `001-example.md`
- `002-reader-resource-etag-swr.md` (real, dated 2026-05-16,
  `docs/2-architecture/adr/002-reader-resource-etag-swr.md:1–4`)

So the rating doc's "ADR folder reserved for long-lived decisions" is
slightly *under*-stating; one real ADR is already there.

### Living state — split is honest but contents are uneven

- `NOW.md` — stale template (above).
- `BACKLOG.md` — still scaffolded ("Fill in `docs/1-product/prd.md`",
  `BACKLOG.md:7`).
- `TODO.md` — two unchecked FE bullets, typos
  ("compoentns", "high order components", `TODO.md:9–10`). No BE
  bullets. Neither rating doc flagged the typos.
- `DECISIONS.md` — two rows, one with placeholder date
  `<!-- YYYY-MM-DD -->` (`DECISIONS.md:10`).
- `CHANGELOG.md` — empty (above).

---

## Pressure-test of Reach 4 / Reach 5

### §6 Performance — Reach 4 (defend) & Reach 5

| Roadmap item | Named path / signal | Reality | Verdict |
|---|---|---|---|
| §6 defend: "Keep measurement script in CI on a fixture vault" | `tools/reader-perf-cdp-measure.cjs` | Script exists, but needs a running Chromium CDP endpoint at port 9333. **No CI exists.** | **Blocked**: needs (a) `.github/workflows/` from scratch, (b) headless-Chromium harness, (c) a checked-in fixture vault. |
| §6 defend: "Keep `readerPerfCollector.ts` collecting prefetch-reason attribution" | `readerPerfCollector.ts` | `prefetch.byReason` is implemented (lines 136–163). Reason strings guarded by `tools/reader-prefetch-policy-check.cjs:18–26`. | **Defensible today** — `smoke:prefetch` covers this. |
| §6.1 Perceptual perf budget (TTFRP / outline-render) | `readerPerfCollector.ts` | Existing event kinds (`readerPerf.ts:1–12`) cover `click_to_document_paint_ms` and `marks_hydration_ms` but not first-paint or outline-render. | **Needs new event kinds.** Path is right; instrumentation is not in place. |
| §6.2 Adaptive prefetch, cap waste at 1× | `ReaderResourceCacheProvider.tsx` | File exists (901 lines). The shuffled gate is at 1.24× today (phase-8 doc:69). | Measurable, but acceptance signal "fail CI on regression" needs CI. |
| §6.3 Vault-scale benchmark at 1k/10k/50k | new `tools/vault-scale-bench.cjs` | No file. | New tool needed. Path is reasonable. |
| §6.5 Memory ceiling with documented eviction | `ReaderResourceCacheProvider.tsx` | Phase-2 handoff (per `phase-results.md:20`) references "bounded entries". Explicit ceiling + eviction policy not measured. | Needs both code surface and measurement. |

### §10 Tests — Reach 4 & Reach 5

| Roadmap item | Named path | Reality | Verdict |
|---|---|---|---|
| §10.1 API endpoint coverage | `apps/api/tests/` | 7 files, ~105 tests, 2,252 lines — covers vault, annotations, bookmarks, assets, ai workflow, path registry, vault tokens. **Does not** test `main.py` routes for `/api/scan`, `/api/tree`, `/api/read`, `/api/compare`, `/api/search`, `/api/files`, `/api/folders/*` directly. | Partially there; needs a `test_main_routes.py` style top-level coverage pass. |
| §10.2 Path-traversal + symlink tests | `tests/security/` | The directory exists but has one template test (`test_env_contract.py`). `test_vault.py` (apps/api side, 585 lines, 38 tests) does test vault paths — should be cross-linked or re-homed. | Path is right; current `tests/security/` is the wrong home — security tests for `vault.py` already live in `apps/api/tests/test_vault.py`. Roadmap should reconcile. |
| §10.3 Playwright e2e in `tests/e2e/` | `tests/e2e/` | **Directory does not exist.** No Playwright dependency in `apps/web/package.json` (lines 14–38). | Net new: create directory, install Playwright, write the flow. |
| §10.4 Parser snapshot tests | `apps/api/tests/parsers/` | Directory does not exist. | New. |
| §10.5 CI gate (`just test`, `just e2e` on PRs) | `.github/workflows/` | **Directory does not exist.** | Net new. |
| §10.7 Perf regression workflow | `.github/workflows/perf.yml` | **No `.github/workflows/`.** Plus the CDP script needs a Chromium driver to be CI-runnable. | Two blockers: bootstrap workflows dir + headless-Chromium harness. |
| §10.10 Coverage floor (70% API / 60% web) | "CI config" | No `pytest-cov` in `pyproject.toml` (lines 14–18 list only `httpx`, `pytest`). No web coverage tool. No CI. | Triple blocker. |

### §8 Docs & process — Reach 5

| Roadmap item | Named path | Reality | Verdict |
|---|---|---|---|
| §8.1 `NOW.md` reset | `NOW.md` | Stale template (above). | Cheap, accurate. |
| §8.2 `CHANGELOG.md` backfill | `CHANGELOG.md` | Empty. | Cheap, accurate. |
| §8.3 ADR index page | `docs/2-architecture/adr/README.md` | Already exists with table. | Already done — roadmap can mark this complete. |
| §8.4 Promote `.airead/` `DECISIONS.md` entry to ADR | new ADR | Decision is at `DECISIONS.md:9`. | Accurate. |
| §8.5 Session-end hook to write `docs/context/current.md` | `tools/handoff.sh` | No such file. | New tool. |
| §8.6 Public architecture page with diagrams | `docs/2-architecture/system-design.md` | Exists (117 lines), ASCII-art only, no folder-structure or request-flow diagram. | Accurate — needs expansion. |

---

## Gaps the rating docs missed

Listed by severity, all observed not speculated:

1. **No CI at all.** `.github/workflows/` does not exist
   (`ls .github/` returns only `ISSUE_TEMPLATE/` and
   `PULL_REQUEST_TEMPLATE.md`). Both rating docs assume CI exists or is
   one step away. Multiple Reach-4 acceptance signals depend on it.

2. **`tests/e2e/` does not exist.** `ls tests/` returns
   `integration  security  unit`. The rating doc states all four exist
   (`2026-05-17-project-rating-and-suggested-topics.md:231–232`); the
   roadmap doc references the missing dir twice (`§10.3`, `§10.9`).

3. **No release versioning.** All four manifests show `0.0.0`:
   - `package.json:3` — `"version": "0.0.0"`
   - `apps/web/package.json:3` — `"version": "0.0.0"`
   - `apps/api/package.json:3` — `"version": "0.0.0"`
   - `pyproject.toml:3` — `version = "0.0.0"`

   Phases 1–9 shipped without ever cutting a release. No tag, no semver
   bump strategy in the docs.

4. **No license.** `LICENSE` says "License TBD. No license grant is made
   by this template file." There is no contributor policy, no
   CONTRIBUTING file, no SECURITY.md. Neither rating doc mentions this.

5. **`.pre-commit-config.yaml` has no quality gates.** Only basic
   hygiene + `gitleaks`. No `ruff` / `mypy` / `tsc` / `eslint` step. So
   commit-time quality is weaker than the rating doc's "implementation
   quality" score suggests.

6. **Frontend telemetry privacy not documented.**
   `readerPerfCollector.ts:3` writes to `localStorage` under
   `"docs-workbench.reader-perf.v1"`. Since this is a local-first app,
   the privacy story is fine, but it should be stated somewhere — there
   is no "no remote telemetry" claim in `system-design.md` or any docs
   file.

7. **No backend logging / structured-error story.** Nothing under
   `docs/` describes how the API logs or surfaces errors. No mention of
   structured logging libraries in `pyproject.toml`. For a local tool
   this matters less, but it is absent from the rating-doc roadmap.

8. **`DECISIONS.md` placeholder.** `DECISIONS.md:10` still has a
   `<!-- YYYY-MM-DD -->` row for the `.agent/` decision. Cosmetic, but
   the rating doc said "DECISIONS.md follows the right shape."

9. **`TODO.md` has typos and only 2 lines.** `TODO.md:9–10` —
   "compoentns", "high order components". Not flagged as cleanup in
   either doc.

10. **No baseline git commit.** Closeout doc:55–59:
    "`fatal: your current branch 'main' does not have any commits yet`".
    The whole project is untracked. This is mentioned in the closeout but
    not surfaced in either rating doc as a risk for the test/CI plan
    (you can't gate PRs against `main` if `main` has no commits).

11. **CDP measurement tool is not CI-shaped.**
    `tools/reader-perf-cdp-measure.cjs:5` defaults to
    `http://127.0.0.1:9333`. Confirmed in `docs/context/current.md:41–42`.
    The Reach-4 "Keep in CI" item assumes a CI-callable script; it needs
    a headless-Chromium-with-CDP wrapper before it can run unattended.

---

## Suggested follow-up topics

Concrete file names, grounded in repo observations above. Aligned with
the rating-doc convention of `ai_docs/2026-05-XX-<slug>.md`.

### Performance

- `2026-05-XX-perf-ci-headless-chromium-harness.md` — Design the CI
  wrapper for `tools/reader-perf-cdp-measure.cjs`: launch headless
  Chromium with `--remote-debugging-port=9333`, boot the dev server, run
  the script with `--summary-only`, parse the JSON, fail the job if
  `coldDocumentFirstPaint.p95` > 250 ms or
  `prefetch.byReason.reader-pagination.wasteRate` > 0.1. (Anchored to
  `tools/reader-perf-cdp-measure.cjs:5` and the 250 ms gate in
  `2026-05-17-reader-performance-track-closeout.md:37`.)
- `2026-05-XX-readerperfcollector-dev-panel.md` — Surface the counters
  in a developer-only UI panel. The collector already returns
  `summary()` (`readerPerfCollector.ts:206–211`); there is no UI on top.
  (Re-states item §6.1 of the roadmap doc with concrete file paths.)
- `2026-05-XX-perceptual-perf-budget-ttfrp.md` — Add
  `time_to_first_readable_paint` and `time_to_outline_render` event kinds
  to `readerPerf.ts` (currently 11 kinds, lines 1–12). Wire them through
  `summarizeReaderPerf` and the CDP script.

### Tests

- `2026-05-XX-ci-workflows-bootstrap.md` — Create the first GitHub Actions
  workflows: `lint.yml` (pnpm lint, py compile), `test.yml` (`just unit`,
  `just integration`, `apps/api pytest`), `smoke.yml`
  (`pnpm run smoke:prefetch`, `pnpm run smoke`). Predecessor to every
  other Reach-4 acceptance signal.
- `2026-05-XX-tests-e2e-bootstrap.md` — Create `tests/e2e/`, add
  Playwright to `apps/web/package.json` (the `e2e:install` script
  exists, line 13, but the dependency does not), write the
  pick-folder → open → annotate → search → ask flow. Anchors to the
  missing `tests/e2e/` directory.
- `2026-05-XX-api-test-coverage-baseline.md` — Add `pytest-cov` to
  `pyproject.toml` dev deps, gate at 70% on the API. Today there is no
  coverage measurement at all despite 105 API tests.
- `2026-05-XX-frontend-test-harness-vitest.md` — Add Vitest +
  React Testing Library, target component contracts for
  `ReaderWorkspace.tsx`, `CompareWorkspace.tsx`. Today
  `apps/web/package.json:10` says `"test": "tsc --noEmit"` — type-check
  is not a test.

### Docs / process

- `2026-05-XX-changelog-backfill-phases-1-9.md` — Keep the rating-doc
  proposal; anchor explicitly to the empty `CHANGELOG.md:11–19`.
- `2026-05-XX-release-versioning-plan.md` — Decide on SemVer 0.x for the
  whole monorepo or per-package versioning. All four manifests sit at
  `0.0.0`; phases 1–9 shipped without a tag.
- `2026-05-XX-license-and-contributor-policy.md` — Replace
  `LICENSE` (currently "License TBD"), add `CONTRIBUTING.md`,
  `SECURITY.md`, decide on AGPL vs MIT vs source-available.
- `2026-05-XX-now-md-reset-post-phase-9.md` — Already in the rating doc.
  Worth keeping; `NOW.md:8–11` is still template language.
- `2026-05-XX-frontend-telemetry-privacy-note.md` — One-page note
  describing that `readerPerfCollector.ts` writes only to `localStorage`
  with key `docs-workbench.reader-perf.v1`, no remote telemetry, capped
  at 1000 events. Plant it in `docs/2-architecture/`.

---

## Net verdict on cluster scores

### Performance — 4 / 5 holds

Evidence in the repo backs the score:

- Phases 1–9 shipped (handoffs + closeout + phase-results ledger).
- Cold p95 measured at 227.7 ms (shuffled) / 201.1 ms (sequential),
  both under the 250 ms gate.
- Prefetch waste went from 5.30–6.85 / opened to 0.00–1.24 / opened.
- Reason-attribution instrumented in `readerPerfCollector.ts` and
  guarded by a smoke script (`tools/reader-prefetch-policy-check.cjs`).
- The decision *not* to build `/api/read-bundle` is documented across
  three files.

The gap is **CI-side defense, not perf work itself.** Reach-5
acceptance signal "a CI regression on prefetch waste fails the PR"
is currently impossible because there is no CI. That's a tests-cluster
gap, not a perf-cluster gap. **Keep Performance at 4 / 5.**

### Test coverage — 2.5 / 5 is generous; 2 / 5 is more honest

Reasoning:

- API side is solid (~105 tests, 7 files, 2,252 lines).
- Root `tests/{unit,integration,security}` directories contain only
  three template-scaffold tests that test the repo template, not the
  product.
- **`tests/e2e/` does not exist at all.**
- **No CI.** No PR gate, no coverage gate, no perf gate.
- Frontend has zero real tests; `pnpm run test` is `tsc --noEmit`.
- `.pre-commit-config.yaml` has no quality gate.

A "2.5" usually means "happy paths covered, gaps acknowledged." Here
the happy path is covered *only on the API*, and there is no automation
to enforce any of it. **Lower to 2 / 5.** The roadmap to 4 is also more
expensive than the rating doc implies because §10.5 and §10.7 require
inventing the CI surface from scratch, not extending an existing one.

### Documentation & process — 4.5 / 5 holds, with one caveat

Strong evidence:

- `.agent/{rules,commands,skills,specs,workflows}` is fully populated.
- All three rules (overall-architecture, cpo-cto, repo-hygiene) are
  present and used.
- `ai_docs/performance/` is exemplary — case studies, refactors,
  handoffs, performance phases, strategies, reviews, and a compact
  summary.
- ADR 002 exists and is real; index page exists.
- Living state files split (NOW / BACKLOG / TODO / DECISIONS /
  CHANGELOG / context/current.md) and the *structure* is right.

The caveats the rating doc already named (stale `NOW.md`, empty
`CHANGELOG.md`) are accurate. But the doc missed:

- No LICENSE, no CONTRIBUTING, no SECURITY.md.
- No release versioning (all manifests `0.0.0`).
- Pre-commit has only gitleaks + hygiene; no lint/format gate.
- No backend logging or frontend-telemetry-privacy doc.

These are content gaps, not process gaps. The *process* really is 4.5.
The *content coverage* is closer to 4. Net: **keep at 4.5 / 5** but
add a sentence acknowledging that the gap from 4.5 to 5 is larger than
"NOW reset + CHANGELOG backfill" — it also includes licensing, release
versioning, and a contributor/security policy.

---

## Summary table

| Dimension | Rating-doc score | Validation verdict | Why the change (if any) |
|---|---:|---:|---|
| Performance | 4 / 5 | **4 / 5** | Numbers and phase claims hold. Reach-5 gate depends on CI, but that's a different cluster. |
| Test coverage | 2.5 / 5 | **2 / 5** | `tests/e2e/` missing; no CI; root `tests/` is template-only; FE has no harness. 2.5 overstates the breadth. |
| Documentation & process | 4.5 / 5 | **4.5 / 5** | Process is exemplary. Content gaps (LICENSE, versioning, contributor policy, pre-commit gates) widen the path to 5 but do not lower today's score. |
