# Docs Workbench — CTO / CPO / CFO Review

**Date:** 2026-05-14
**Reviewer:** Claude (Opus 4.7), grounded in repo state at this date
**Scope:** End-to-end read of API (`apps/api/docs_workbench_api/**`), web shell (`apps/web/src/**`), top-level docs, justfile/turbo/pnpm/uv config, and tests.

---

## 1. Executive Summary

**What it is.** A local-first documentation workbench: scan a folder, read Markdown/text/PDF/DOCX/XLSX/CSV, search, compare same-named files across sibling folders, and chat against the open file(s) by piping a packaged context to local CLI agents (`claude`, `codex`, `gemini`), with `.airead/` sidecar memory and JSON chat sessions.

**Direction.** The *technical* direction is clear and unusually disciplined for a personal tool. The *product* direction is not — `docs/1-product/prd.md` is still the empty template, and `NOW.md` literally says "Fill in `prd.md`." The code is ahead of the product spec.

**Overall rating: 6.5/10**
**Stage: Working prototype / internal tool** (runnable, tested on the API side, not yet a product).
**Verdict: Continue, but pause feature work until the PRD is written and the frontend is decomposed.**

---

## 2. Product Review — CPO

| Dimension | Score |
|---|---|
| User value | 6/10 |
| User experience | 5/10 |
| Visual clarity | 6/10 |
| Feature usefulness | 6/10 |
| Market / internal usefulness | 4/10 |

**Problem solved.** Browsing and diffing a folder tree of docs (especially `ai_docs/`) without spinning up Docusaurus, and asking a local CLI agent about it without leaving the reader. Genuinely useful niche.

**Who is it for.** Per README: "local user." Realistically: *you* and people who keep `ai_docs/` folders next to projects. Not defined anywhere.

**Strong features.**
- `compare_siblings` / `compare_selected` with diff/headings/tables modes — the differentiated feature.
- `ai_docs/` auto-detection from a project root.
- Sidecar `.airead/memory/<doc>.chat.md` — human-readable memory, scan-excluded. Smart design.
- View-only renderers for PDF/DOCX/XLSX/CSV that don't pretend to parse them.

**Confusing or unnecessary.**
- Three identical AI agent backends (`cc`, `codex`, `gemini`) with the same UX — one with a dropdown would do.
- The path picker has 4 native-dialog backends (PowerShell, osascript, zenity, kdialog). Useful but heavy.
- Compare modes "headings" and "tables" feel like demos rather than user-validated.

**Missing for users.**
- No keyboard navigation worth speaking of (one Esc/+/- handler for the lightbox).
- No persistence of "what was I reading" across sessions beyond the path registry.
- No way to edit, only read — a "docs workbench" that can't fix a typo is awkward.
- No global search ranking; it returns every line containing the substring.

**Improve first.** Write the PRD, then prune to one or two scenarios you'll actually defend.

---

## 3. Technical Review — CTO

| Dimension | Score |
|---|---|
| Architecture | 7/10 |
| Frontend quality | 4/10 |
| Backend quality | 7.5/10 |
| Storage design | 7/10 |
| Security | 6/10 |
| Scalability | 6/10 (N/A for a local tool, but fine) |
| Maintainability | 5/10 |

**What's clean.**
- `apps/api/docs_workbench_api/vault_tokens.py:vault_id_for` — HMAC-signed vault tokens with version + secret-file lifecycle and POSIX permission checks. Above expected quality for a personal project.
- `apps/api/docs_workbench_api/vault.py:safe_path` — resolves and re-checks `relative_to(root)`; rejects `.airead` paths from reader endpoints. Path-traversal hygiene is solid.
- Scan cache keyed on `(path, mtime_ns, size)` fingerprint with `lru_cache` — cheap, correct invalidation.
- `ai_agents.stream_agent` — threaded stdout/stderr drain with timeout, output-cap accumulator, heartbeat events bridged to SSE in `main.stream_agent_async`. Non-trivial code, written carefully.
- Pydantic models centralized; OpenAPI → `openapi-typescript` generated frontend types. Good contract discipline.
- API tests are real (`test_vault.py` 423 lines, `test_ai_workflow.py` 373 lines).

**What's fragile.**
- **`apps/web/src/App.tsx` is 1167 lines.** Plus `AIChatProvider.tsx` 548, `markdown/index.ts` 576, `index.css` 531. This is the single biggest debt in the repo. It will resist every future change.
- **CORS.** `apps/api/docs_workbench_api/main.py:73` allows `methods=["*"]`, `headers=["*"]`. Fine for localhost, but combined with no auth on the API it means any process on the box that can guess a vault id (or call `/api/scan` with an arbitrary path) can read files. The HMAC token protects *forging* a vault id but `/api/scan` itself takes a raw path with no token.
- **AI runner blocks the event loop indirectly** — `run_agent` is sync inside an async route (`@app.post("/api/ai/run")`). Long agent runs will tie up a worker thread; uvicorn's default thread pool will save you, but it's a gotcha.
- **`should_save_memory` only saves on `exit_code == 0`** — many CLI agents print to stdout fine but exit non-zero on warnings. Memory will silently not persist.
- **`finalize_run` mutates the SSE branch** by re-running it after the stream — fine, but `request.session_id` is read both before and after stream; race-y if the client sends concurrent calls.
- **No tests for the web app.** `test:integration` and `test:e2e` are stubs; root `tests/` is empty.
- Dependency surface is wide for a single-user reader: pdf.js + docx-preview + xlsx + markdown-it + Tailwind + shadcn + Turborepo + pnpm + uv. Each is justified individually; together they're a maintenance footprint.

**Risks blocking future work.**
1. The web monolith — any new view will keep growing `App.tsx`.
2. The "AI agent" abstraction is hard-wired to local CLIs. Swapping in HTTP APIs (Anthropic/OpenAI) would require a parallel code path.
3. Empty PRD means feature scope is unbounded.
4. No CI workflow visible (`.github/` exists, contents not inspected) — verify before claiming gates.

---

## 4. Business / Feasibility Review — CFO

| Dimension | Score |
|---|---|
| Cost-effectiveness | 7/10 |
| Monetization potential | 3/10 |
| Operational cost risk | 8/10 (low cost — local) |
| Build-vs-value ratio | 5/10 |
| Long-term feasibility | 6/10 |

**Worth the time?** As a personal productivity tool and as a portfolio piece demonstrating end-to-end design discipline (signed tokens, sidecar memory, OpenAPI-typed frontend), yes. As a product, not yet — there's no defined buyer.

**What gets expensive.** Maintaining the web monolith and keeping pdf.js/docx-preview/xlsx current. None costs money; all cost attention.

**Product / SaaS potential.** Slim as-is. The category is crowded (Obsidian, Logseq, Cursor, Continue, Zed, VS Code preview). Plausible wedges: (a) "browse and diff `ai_docs/` across many repos at once," (b) a hosted version for teams sharing prompt/context libraries — but the local-CLI agent model is the opposite of SaaS.

**Biggest business risks.**
1. No defined user → no validation loop.
2. Local-CLI dependency makes packaging for non-technical users hard.
3. The "AI" surface duplicates what every IDE plugin now does.

**Cut, simplify, delay.**
- Cut: 2 of the 3 agents until one is loved; tables/headings compare modes; PowerShell+osascript+zenity+kdialog redundancy.
- Simplify: collapse `App.tsx` into `<Reader>`, `<Compare>`, `<Sidebar>`, `<TopBar>`.
- Delay: monetization, multi-vault, anything not on the daily path.

---

## 5. Missing Features

### Critical
- A real PRD (`docs/1-product/prd.md` is the empty template).
- Web tests / one Playwright smoke (`test:e2e` and root `tests/` are placeholders).
- Auth or local-only bind enforcement on `/api/scan` (today: CORS limits browsers, not other processes).
- Health check on whether configured CLI agent actually responds (not just `which`).

### Important
- Editing (or at least an "open in editor" handoff that already exists for folders, applied to files).
- Persistent open-tab/scroll state across reload.
- Streaming AI output rendered incrementally in the UI (the SSE plumbing exists; verify the client uses it).
- Search ranking + match highlighting.

### Nice to have
- Watcher to auto-refresh on file change.
- Per-folder bookmarks, recent files in the sidebar.
- Multi-vault tabs (currently one active vault at a time).
- Export a compare view to Markdown.

---

## 6. Strengths and Weaknesses

| Area | Strength | Weakness | Recommendation |
|---|---|---|---|
| Backend | Signed vault tokens, safe path resolution, scan caching, real tests | Sync agent calls in async routes; `should_save_memory` over-strict | Wrap `run_agent` in `run_in_threadpool`; soften memory save criteria |
| Frontend | Generated API types, shadcn primitives, dark mode, lightbox | 1167-line `App.tsx`; no tests; large CSS file | Decompose into 3–4 page components; add one Playwright smoke |
| AI bridge | Clean CLI abstraction with streaming, heartbeat, output cap | Three near-identical agents; only saves memory on exit 0 | Collapse to one agent + dropdown; record outputs even on non-zero exit with a flag |
| Storage | `.airead/` sidecar idea is excellent | Path registry stored in `~/.local/share` with no migration story | Add a schema version check on read |
| Security | HMAC signing with secret file permissions; path-traversal guard | `/api/scan` accepts any path with no auth; `allow_methods=*` | Bind to 127.0.0.1 only (already default); add a per-process token header for state-changing endpoints |
| Product | Differentiated compare-siblings flow | No PRD, no defined user | Write a 1-page PRD before next feature |
| Repo / process | `.agent/` rules, ADR scaffolding, `justfile`, `mise.toml`, `pre-commit` | The discipline outweighs the actual product surface — overbuilt scaffolding for a 1-user tool | Keep it; just don't add more meta until product is proven |

---

## 7. Final Recommendation

**Refactor first, then continue.**

The backend is good. The product story and the frontend structure are not. Rebuilding would throw away real value (signed tokens, sidecar memory, scan cache, compare modes). Continuing as-is will calcify the 1167-line `App.tsx` and leave the PRD permanently empty.

---

## 8. Next Action Plan

### Phase 1 — Fix the foundation (1–2 days)
- Write `docs/1-product/prd.md`: one user, one daily scenario, three success criteria, three non-goals.
- Split `apps/web/src/App.tsx` into `pages/Reader.tsx`, `pages/Compare.tsx`, `layout/Sidebar.tsx`, `layout/TopBar.tsx`. Pure mechanical extraction, no behavior change.
- Add one Playwright smoke: scan a fixture folder → open a file → run search → expect a hit.

### Phase 2 — Improve core experience (3–5 days)
- Wire the SSE stream in the web client so AI output renders incrementally (verify it's actually used).
- Drop the 3-agent dropdown to one default + an "advanced" picker.
- Add open-tab + scroll-position persistence keyed on vault id.
- Add match highlighting and rank-by-frequency to `/api/search`.

### Phase 3 — Reliability and scale (2–3 days)
- `run_agent` → `await run_in_threadpool(...)` in the async routes.
- Loosen `should_save_memory`: save on any non-empty stdout; flag `exit_code != 0` in metadata rather than silently dropping.
- Add a per-process token header for `/api/scan`, `/api/folders/open`, `/api/folders/pick`, `/api/ai/run*`. Issue it once at launcher startup.
- Verify `.github/workflows` actually runs `just test` and `just lint`; if not, add it.

### Phase 4 — Prepare for real users (only after Phase 1 PRD is real)
- Decide: stays single-user, or tries the "browse `ai_docs/` across many repos" wedge.
- If it stays single-user: package as a `pipx`-installable launcher with bundled web build.
- If it grows: design a multi-vault session model and a real auth story before adding any UI.

---

## Honest bottom line

This is a thoughtful piece of engineering attached to an undefined product. Spend the next week writing the PRD and breaking up `App.tsx` — not adding features. The unique thing here (compare-siblings + sidecar memory + local CLI bridge) is worth defending; the duplicated agent surface and the empty product spec are not.
