# Docs Workbench - CTO / CPO / CFO Review

**Date:** 2026-05-14  
**Reviewer:** Codex  
**Scope:** Current repository state in `/home/ejanton/personal/projects/docs-workbench`.

## Verification

- `uv run pytest apps/api/tests` - passed, 71 tests.
- `pnpm --dir apps/web test` - passed, TypeScript check.
- `pnpm run build` - passed.
- Build warning: Turbo could not read Git status because this checkout has empty/broken `.git` metadata.
- Browser/E2E verification was not run.

## 1. Executive Summary

This project is a local-first documentation workbench. It scans a local docs
folder, prefers `ai_docs/`, renders Markdown/text/PDF/DOCX/XLSX/CSV, compares
same-named sibling files, and lets the user ask local CLI agents about the
opened file or compared files through explicit prompt packing.

The technical direction is clear. The product direction is weaker because the
detailed Docusaurus-style PRD exists, but the canonical `docs/1-product/prd.md`
is still a template.

**Overall rating:** 6.7/10  
**Current stage:** Internal tool / working prototype  
**Main verdict:** Refactor first, then continue.

## 2. Product Review - CPO

| Dimension | Rating |
|---|---:|
| User value | 7/10 |
| User experience | 5.5/10 |
| Visual clarity | 6/10 |
| Feature usefulness | 7/10 |
| Market or internal usefulness | 5/10 |

### What Problem It Solves

It gives a local developer a focused way to browse, search, compare, and discuss
repo documentation without publishing a docs site or opening a heavier knowledge
base tool.

### Who It Is For

Known from the repo: a local user reviewing docs folders, especially `ai_docs/`.
Realistically, the first user is the project owner or local AI-assisted developer
who wants to compare generated notes from multiple sources.

### Strong Features

- Local folder scanning with `ai_docs/` preference.
- Three-column reader direction based on a Docusaurus-style documentation layout.
- Same-name sibling comparison across source folders.
- View-only handling for PDF, DOCX, XLSX, and CSV rather than pretending all
  formats are Markdown.
- AI context packing that explicitly limits context to the opened file or
  compared files.
- `.airead/` sidecar memory that keeps normal docs clean.

### Confusing Or Unnecessary

- The product has several sources of truth: README, detailed PRD, template PRD,
  current context, backlog, and review docs. The canonical product state is not
  obvious.
- Three local agent aliases are useful for experimentation but overbuilt for a
  first product path.
- Headings/tables compare modes may be useful later, but side-by-side and diff
  are the defensible core.
- Native folder picker support across platforms is nice, but not the critical
  product value.

### Missing For Users

- A filled canonical PRD with one primary user, one daily workflow, success
  criteria, and non-goals.
- Persistent open tabs and scroll position.
- One browser smoke test for the real user flow.
- Better search result highlighting and ranking.
- A file-level "open in editor" or handoff action.

### Improve First

Write the real PRD, then simplify the UI around the most valuable loop:

1. Scan docs.
2. Read one file.
3. Compare sibling versions.
4. Ask local agent with visible context.

## 3. Technical Review - CTO

| Dimension | Rating |
|---|---:|
| Architecture | 7/10 |
| Frontend quality | 5/10 |
| Backend quality | 8/10 |
| Database/storage design | 7/10 |
| Security | 6/10 |
| Scalability | 5.5/10 |
| Maintainability | 5.5/10 |

### Implementation Summary

Frontend:

- React 19, Vite, TypeScript, Tailwind, shadcn-style primitives.
- App shell, reader, compare workspace, AI chat drawer, Markdown renderer, and
  view-only document renderers.
- Generated API types from OpenAPI are wired through `apps/web/src/lib/api.ts`.

Backend:

- FastAPI app under `apps/api/docs_workbench_api/`.
- Vault scanning, safe path resolution, file parser modules, search, compare,
  assets/files endpoints, path registry, signed vault IDs, AI context packing,
  local CLI execution, sessions, and Markdown sidecar memory.

Storage:

- No database for MVP.
- Filesystem is the source of truth.
- User data directory stores path registry and vault-token secret.
- `.airead/` stores memory and AI sessions inside the active docs root.

### Clean Parts

- `Vault.safe_path` resolves paths under the active root and rejects traversal.
- `vault_tokens.py` signs vault IDs and validates secret-file permissions.
- Parser boundaries are clear: Markdown, text, and view-only files are separate.
- Scan caching uses file path, mtime, and size fingerprints.
- API tests cover vault safety, view-only formats, compare behavior, AI context,
  sessions, streaming, and signed vault IDs.
- The local CLI runner avoids shell-string execution and streams stdout/stderr
  with timeout and output limits.

### Fragile Parts

- `apps/web/src/App.tsx` is still 1,167 lines. It owns too many concerns:
  scanning, active docs, tabs, tree state, search, compare, headings, lightbox,
  dark mode, AI workspace derivation, and event handling.
- `AIChatProvider.tsx`, `ViewOnlyReaders.tsx`, `CompareWorkspace.tsx`, and
  `markdown/index.ts` are also large enough to slow future edits.
- No real frontend unit tests or Playwright smoke test exist.
- `/api/scan` accepts a raw local path with no auth. CORS reduces browser risk
  for normal use, but it is not a local security boundary.
- The sync `/api/ai/run` route executes a potentially long local process in the
  request path. The streaming route is better structured.
- `should_save_memory` saves only when exit code is exactly zero, so useful
  stdout from a non-zero CLI run is not saved to memory.

### Technical Debt

- Canonical product docs still contain template placeholders.
- Root tests still include template contract tests.
- Git metadata is not usable in this checkout, so status/hash-based tooling
  cannot work correctly.
- E2E scripts are optional/stub-like rather than a normal verification path.
- Bundle size is large due to document-rendering dependencies; this is acceptable
  for local use but should be managed with code splitting later.

### Risks That Could Block Future Development

1. Frontend state remains centralized and expensive to change.
2. Product scope continues to expand without a filled PRD.
3. Local file access API gets reused beyond localhost without hardening.
4. AI agent integrations multiply before one workflow is proven.
5. Browser behavior regresses because there is no automated UI smoke test.

## 4. Business / Feasibility Review - CFO

| Dimension | Rating |
|---|---:|
| Cost-effectiveness | 7/10 |
| Monetization potential | 3/10 |
| Operational cost risk | 8/10 |
| Build-vs-value ratio | 6/10 |
| Long-term feasibility | 6/10 |

### Is It Worth The Time And Cost?

As an internal productivity tool, yes. It already has enough functionality to
justify continued work if it saves time reviewing local project docs.

As a SaaS or commercial product, not yet. The buyer and wedge are unclear, and
the current local-CLI model is intentionally not SaaS-shaped.

### What May Become Expensive

- Maintaining PDF/DOCX/XLSX rendering dependencies.
- Supporting platform-specific folder picking.
- Adding features into a monolithic frontend state structure.
- Keeping multiple local AI CLI integrations working across machines.

### Can It Become A Product?

It can become a strong internal/local developer tool. SaaS potential is weak
unless the direction changes to a team or multi-repo documentation review
workflow with clear collaboration value.

### Biggest Business Risks

- No sharply defined target user.
- The market has strong substitutes: Obsidian, VS Code, Cursor, static docs
  sites, and AI IDE assistants.
- AI chat in a reader is not differentiated by itself.
- Local-first packaging may be hard for non-technical users.

### Cut, Simplify, Or Delay

Cut or delay:

- Multi-agent UX polish.
- Advanced compare modes beyond side-by-side and diff.
- SaaS planning.
- Multi-vault until one-vault workflow is excellent.

Simplify:

- Product docs into one canonical PRD plus one current-state handoff.
- Frontend state into page/layout-level modules.
- AI defaults to one agent, with advanced selection secondary.

## 5. Missing Features

### Critical

- Filled canonical `docs/1-product/prd.md`.
- One Playwright smoke test for scan, open, search, and compare.
- Frontend decomposition from `App.tsx`.
- Local API hardening for path-scanning and process-running endpoints.
- Fixed Git metadata or normal repository status support.

### Important

- Persistent reader tabs and scroll position.
- Search result highlighting.
- File-level open/reveal action.
- Agent availability check that does more than `which`.
- CI workflow that runs API tests, TypeScript check, and build.

### Nice To Have

- File watcher for auto-refresh.
- Compare export to Markdown.
- Recent files and bookmarks.
- Multi-vault sessions.
- Code splitting for heavy document renderer dependencies.

## 6. Strengths And Weaknesses

| Area | Strength | Weakness | Recommendation |
|---|---|---|---|
| Product | Useful local docs reading and comparison loop | Primary user and success criteria are not canonical | Fill `docs/1-product/prd.md` before feature work |
| UX | Docusaurus-style reader direction is sensible | State persistence and keyboard workflow are weak | Prioritize daily-use reading ergonomics |
| Frontend | Typed API usage and working React surfaces | `App.tsx` is too large | Split into top bar, sidebar, reader, compare, and app state modules |
| Backend | Safe path handling, signed vault IDs, parser boundaries, real tests | `/api/scan` and process endpoints rely on local trust | Add per-process local token for sensitive endpoints |
| AI | Explicit prompt context and sidecar memory are strong | Multiple agents are overbuilt before one workflow is proven | Keep one default agent, move others behind advanced settings |
| Storage | Filesystem-first design fits the tool | No schema/migration story for sidecars and registry | Add schema versions and migration guardrails |
| Testing | API coverage is strong | No real browser smoke path | Add one E2E test before more UI changes |
| Business | Low operating cost | Weak monetization case | Treat as internal tool until a team/multi-repo wedge is proven |

## 7. Final Recommendation

**Decision:** Refactor first.

Do not rebuild from scratch. The backend primitives are useful and tested:
vault safety, file parsing, signed vault IDs, scan caching, comparison, prompt
packing, and sidecar memory.

Do not continue adding features immediately. The frontend and product source of
truth need cleanup first. Otherwise, the project will accumulate more behavior
inside an already-large app shell.

## 8. Next Action Plan

### Phase 1 - Fix The Foundation

- Fill `docs/1-product/prd.md` with the actual user, problem, scope, success
  criteria, and non-goals.
- Fix or recreate usable Git metadata for the checkout.
- Add one Playwright smoke test with a fixture vault:
  scan folder, open file, search, compare same-name sibling files.
- Split `apps/web/src/App.tsx` without changing behavior.

### Phase 2 - Improve Core Experience

- Persist open tabs and scroll position per vault.
- Add search highlighting and ranked results.
- Improve compare controls around the core side-by-side and diff workflows.
- Add file-level open/reveal action.

### Phase 3 - Improve Reliability And Scale

- Harden sensitive endpoints with a local per-process token.
- Make `/api/ai/run` use the same safer execution path as streaming or move
  long-running work fully behind the streaming route.
- Save useful AI stdout even when the CLI exits non-zero, but mark the run as
  failed or warning.
- Add CI for API tests, TypeScript checks, and build.

### Phase 4 - Prepare For Real Users Or Production

- Decide whether this remains a single-user local tool or becomes a multi-repo
  documentation review product.
- If local-only, package a simple launcher with a built frontend.
- If productized, define auth, multi-vault, collaboration, and deployment before
  adding more AI features.

## Bottom Line

The project is useful and worth continuing as an internal local tool. The unique
value is not "AI chat for docs"; it is local docs reading plus sibling comparison
plus explicit context packing. Protect that core, remove product ambiguity, and
reduce frontend complexity before adding more surface area.
