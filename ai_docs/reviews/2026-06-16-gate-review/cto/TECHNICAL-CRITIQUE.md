# CTO Standpoint — Technical Critique

Date: 2026-06-16 · Stance: gate to real-world users · Scope: architecture, perf, tests, maintainability

> The CTO question: if this got 1,000 users tomorrow, what breaks, what can't you
> change safely, and what can't you prove works?

---

## 1. Architecture — sound and appropriately boring

The shape is correct for the job:

- **`apps/api`** — FastAPI + uv, ~20 focused modules (`vault.py`, `search_index.py`,
  `annotations.py`, `metadata.py`, `rg_search.py`, `git_history.py`, …). Clean
  separation; no framework abuse. This is the strongest part of the codebase.
- **`apps/web`** — React + Vite + Turborepo, organized by *feature* (`features/ai`,
  `features/search`, `features/reader-cache`, `features/metadata`-adjacent, …)
  rather than by type. Good instinct.
- **`apps/cli`** — stdlib-only `dw` CLI, API-only. Right dependency posture.
- **`apps/desktop`** — Electron shell that owns the backend lifecycle (free port →
  uvicorn → health-gate → kill on quit). Additive, browser stays first-class.

Four surfaces (web, CLI, desktop, API) over **one** backend contract is the right
factoring and is genuinely more disciplined than most solo projects.

**Verdict: architecture 4.5/5.** The seams are in the right places.

---

## 2. The real implementation debt: React god-files

Biggest web modules (excluding generated `api-types.ts` at 4,015 lines, which is
fine — it's generated):

| File | Lines | Concern |
|---|---:|---|
| `lib/markdown/index.ts` | 951 | Renderer + cache + highlight + diagram wiring in one module. |
| `features/reader-cache/readerResourceCacheStore.ts` | 899 | Scheduler/referrer/ETag owner. Complex but central; high blast radius. |
| `features/workspace/useAppShellController.ts` | 898 | The "App.tsx decomposition" debt the PRD itself flags. |
| `features/ai/AIChatProvider.tsx` | 599 | Provider doing fetch + state + personalization. |
| `features/settings/SettingsDialog.tsx` | 580 | Appearance + editor + everything settings. |
| `features/compare/CompareProvider.tsx` | 551 | |

None are catastrophic, but `useAppShellController` (898) and
`readerResourceCacheStore` (899) are the two files where a future change is most
likely to introduce a subtle regression — and the cache store is exactly where
the **L1–L2–L3 invalidation seam** discussion and the **markdown render cache key
ignores link-resolution registry** finding already live (see NOW.md). That is a
known-sharp edge with an open correctness note. **Prioritize that one.**

**Verdict: implementation quality 3.5/5.** Backend clean; frontend carries 3–4
modules that are past the size where one person can hold them in their head.

---

## 3. Performance — measurement-driven, with one real-world landmine

Strengths (from the ledger / performance closeouts):
- Reader prefetch waste cut from 5–6×/doc to ~0 on sequential, ~1.24× shuffled.
- SQLite FTS5 keyed by vault fingerprint, warmed during scan.
- Tiered reader resource cache (L1/L2/L3) with scheduler + ETag revalidation.
- Sidecar-deferred guards keep annotations/bookmarks off the document-open path.

The landmine is documented in memory and must not be lost: **the real vault lives
on a slow WSL2 `/mnt/c` OneDrive mount where per-file `stat` dominates**, so
`scan_fingerprint` is the read-path bottleneck (mitigated with `scandir` +
short-TTL cache). This is *the* performance story that matters for real users,
because real users will point this at large, synced, network-ish folders. The
synthetic local-SSD benchmarks are reassuring but not representative.

**Open question for QA:** what does cold scan + first read look like on a
10k-file vault on a slow mount, today, after the metadata/facets work added
per-doc metadata extraction? Faceting over "any key" is a potential new per-file
cost. **This needs a real measurement, not a closeout citation.**

**Verdict: performance 4.0/5** with an explicit asterisk on large/slow vaults.

---

## 4. Tests — strong on one side, absent on the other

- **API: 437 pytest, all passing** (`uv run pytest -q` → `437 passed in 18.29s`,
  verified by QA subagent from a clean tree). The metadata track alone walked
  411→426; it has grown since. That is a serious suite for a solo project and is
  the main reason the backend earns trust.
- **CLI:** covered in the `dw` test suite.
- **Web E2E: this is the hole.** Phases are "browser-verified" via Playwright
  *screenshots* saved under `apps/web/playwright/...`, but a screenshot is a
  human-in-the-loop artifact, **not an asserted, CI-enforced test.** The PRD's
  own "browser smoke test" Must-Have is unchecked. There is no automated gate
  that says "scan → open → search → compare → Ask still works" after a refactor.

For a frontend with 898-line controllers and a multi-tier cache, **the absence of
an asserted E2E gate is the single largest technical risk to velocity.** Every
refactor is currently validated by eyeball.

**Verdict: test coverage 3.0/5.** Backend 4.5, web E2E 1.5, averaged and weighted
toward where the risk is.

---

## 5. Operational / distribution readiness

- No installers for non-developers (Electron Stage B + PyInstaller sidecar
  parked). Today's install is `git clone` + `just setup` + run two dev servers.
- Requires `uv` on PATH for desktop; WSLg needs `--no-sandbox`. Fine for the
  author, a wall for anyone else.
- Security posture for the local-only model is reasonable (localhost bind, no
  cloud, no browser-side provider keys), but there is **no auth/token on the
  local API** the way ZenNotes' self-hosted server has a bootstrap token — for
  pure-localhost single-user that's acceptable; the moment a "share my vault on
  the LAN" request appears, it's a gap.

**Verdict: distribution readiness 1.5/5.**

---

## 6. CTO verdict and priority order

The engineering is the strongest dimension of this project — the backend, the
docs/ADR discipline, and the measurement culture are above the bar for most
funded teams, let alone a solo build. The risks are concentrated and nameable:

1. **Add one asserted web E2E smoke gate** (scan/open/search/compare/Ask) and put
   it in CI. This buys back refactor safety and closes a PRD Must-Have. *Highest
   ROI technical task in the repo.*
2. **Resolve the markdown-render-cache / link-registry correctness finding** in
   `readerResourceCacheStore` / `lib/markdown` before it bites a real vault.
3. **Re-measure cold scan + first read on a large vault on a slow mount** after
   the metadata/facets additions. Don't trust old closeouts for new code paths.
4. **Decompose `useAppShellController` (898) and the cache store (899)** — not for
   aesthetics, but because they're the highest-blast-radius files and the test
   net under them is thin.
5. **Ship one real installer** (or formally accept "personal tool" status and
   stop scoring against shipped products).
