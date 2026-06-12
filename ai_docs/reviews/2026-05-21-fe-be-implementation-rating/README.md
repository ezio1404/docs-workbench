# FE + BE Implementation Rating — 2026-05-21

**Reviewer:** Claude (Opus 4.7), grounded in repo state at this date.
**Scope:** `apps/api/docs_workbench_api/**` (1.7k Python LOC + tests),
`apps/web/src/**` (~19.6k TS/TSX LOC including ~2.3k generated), tooling
(`justfile`, `turbo.json`, `pyproject.toml`, `apps/*/package.json`), CI
config, and tests under `apps/api/tests`.

See [frontend.md](./frontend.md) and [backend.md](./backend.md) for the
per-layer scoring and citations.

## Reading lens (read this first)

This is a **local-first, single-user, single-process desktop-style app**. The
backend pins CORS to `127.0.0.1:5173` / `localhost:5173`
(`apps/api/docs_workbench_api/main.py:65-93`), uses `lru_cache` for the scan
and search index (process-local), stores the path registry under
`~/.local/share/docs-workbench/`
(`apps/api/docs_workbench_api/path_registry.py:12-19`), and signs vault ids
with a local HMAC secret that the doc explicitly calls a "local capability
token, not encrypted"
(`apps/api/docs_workbench_api/vault_tokens.py:1-9`).

Grading this codebase against multi-tenant SaaS expectations would be
misleading. The rubric below is applied **within** the local-first lens; we
note separately where the design would have to change if the app ever shifted
to multi-process or multi-user.

## Uniform rubric

Both layers are scored on the same six dimensions, 1–5 (1 = absent, 3 =
solid, 5 = exemplary), with concrete evidence in the per-layer files.

| Dimension | What it measures |
|---|---|
| **Standards** | Idiomatic use of language/runtime, contracts, error handling, security hygiene |
| **Performance** | Latency, memory, CPU usage on the realistic local workload |
| **Scaling** | Behavior as vault, document, or session count grows — within the local lens |
| **Usability** | API/UI ergonomics for the intended user |
| **Tech utilization** | Whether the chosen stack is used near its sweet spot or partially |
| **Trade-offs** | Explicit, documented, reversible choices vs. hidden coupling |

## Score summary

| Dimension | Backend | Frontend |
|---|---|---|
| Standards | **4 / 5** | **3.5 / 5** |
| Performance | **4 / 5** | **4 / 5** |
| Scaling (local lens) | **3.5 / 5** | **3 / 5** |
| Usability | **4 / 5** | **3.5 / 5** |
| Tech utilization | **4 / 5** | **4 / 5** |
| Trade-offs | **4 / 5** | **3.5 / 5** |
| **Weighted** | **3.9 / 5 (B+)** | **3.6 / 5 (B)** |

**One-line verdicts.**
- Backend: a disciplined, well-tested FastAPI service with thoughtful HTTP
  semantics (ETag/304, Server-Timing, signed vault ids, CSP for view-only
  files) and an appropriately scoped SQLite FTS5 search. The largest weakness
  is that everything is implicitly single-process: caches, in-memory index,
  unlocked path registry writes.
- Frontend: modern stack (React 19, TanStack Router + Query, Vite, typed
  OpenAPI client, Tailwind, code-split routes, conditional ETag flow), but
  carries a self-admitted architectural debt (`readerResourceCacheStore.ts`
  duplicates TanStack Query in 894 lines) and has **zero runtime tests** —
  the FE `test` script is just `tsc --noEmit`
  (`apps/web/package.json:11`).

## Cross-layer strengths

- **Typed end-to-end contract.** OpenAPI emitted by FastAPI is fed into the FE
  via `openapi-typescript`
  (`apps/web/package.json:38`, `src/lib/openapiClient.ts:1-30`). Both sides
  share `paths`/`components` types — refactors break on compile, not at
  runtime.
- **Conditional HTTP caching is honest end-to-end.** BE emits ETag +
  `Cache-Control: private, max-age=0, must-revalidate` and accepts
  `If-None-Match`
  (`apps/api/docs_workbench_api/main.py:96-160`); FE has
  `openApiJsonConditional` that returns a discriminated union
  (`{status:"fresh"|"not_modified"}`)
  (`apps/web/src/lib/openapiClient.ts:98-121`).
- **Security boundary is real, not decorative.** `Vault.safe_path` rejects
  anything outside the resolved root and any `.airead` sidecar
  (`apps/api/docs_workbench_api/vault.py:560-575`); HTML view-only files are
  served with a near-locked-down CSP (`script-src 'none'`, etc.)
  (`apps/api/docs_workbench_api/main.py:199-213`).

## Cross-layer weaknesses

- **No FE tests.** Compare to ~2.3k LOC of Python tests across 7 files
  (`apps/api/tests/*`). The FE’s only static gate is `tsc --noEmit` plus a
  custom line-count script
  (`tools/check-web-file-lines.cjs`). No Vitest, no Playwright config in
  this app, no component tests.
- **No ESLint config visible** in `apps/web/`. Only TypeScript +
  line-count enforcement.
- **Self-admitted FE tech debt.**
  `apps/web/src/features/reader-cache/readerResourceCacheStore.ts` is 894
  lines; the line-limit tool comment explicitly says it
  "duplicates TanStack Query and FE-PLAN Phase 5 will rewrite by wrapping
  around TanStack Query rather than splitting in place"
  (`tools/check-web-file-lines.cjs:8-15`).
- **Single-process assumptions in the BE.** `parse_document_cached`,
  `scan_cached`, `build_search_index` are all `functools.lru_cache`
  (`apps/api/docs_workbench_api/vault.py:376-447`,
  `apps/api/docs_workbench_api/search_index.py:197-272`). The path registry
  writes the file non-atomically and without a lock
  (`apps/api/docs_workbench_api/path_registry.py:98-101`). Fine for one
  uvicorn worker; would race with `--workers > 1`.

## How to use this review

- The two per-layer files cite concrete files and line ranges.
- Strengths and trade-offs are **described**, not turned into a fix list —
  this is a rating, not a plan.
- For roadmap promotion of any concern raised here, follow the
  `ai_docs/discussions → roadmap → NOW.md` flow.
