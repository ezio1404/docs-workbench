# Closeout — BE/DB Phase 1.3 Health/Readiness + Preview API Routing

Date: 2026-06-19
Workstream: `ai_docs/_ONGOING/upgrade-plan` — BE/DB foundation track, Phase 1.3.
This closes **Phase 1** (1.1 + 1.2 + 1.3) and unblocks FE Phase 7.

## Goal

Confirm stable health/readiness probes, name them in the API smoke, and close the
adversarial-review gap: `docs-workbench-preview` must serve `/api/*` from the
FastAPI backend so smoke scan/read/search work against the preview origin with no
manual API startup.

## What changed

- **Health/readiness:** `GET /api/health` and `GET /api/ready` already existed and
  are vault-independent (`/api/ready` → `{"status":"ready"}`; per-vault index
  readiness lives in `/api/indexing`, Phase 1.2). No endpoint change needed.
- **`apps/api/package.json`** — `smoke` now asserts both `/api/health` and
  `/api/ready` are registered (route-set check; no httpx, works on the default
  install), so the API smoke "names both endpoints".
- **`apps/web/vite.config.ts`** — added a `preview.proxy` block. `vite preview`
  ignores `server.proxy`, so without this `/api/*` on the preview origin 404s.
  Both dev and preview now share one `apiProxy` target, env-overridable via
  `VITE_API_PROXY_TARGET` / `API_HOST` / `API_PORT`.
- **`docs-workbench-preview`** — now co-starts uvicorn, polls `/api/health` before
  building/serving, exports `API_HOST`/`API_PORT` (so the proxy targets it), and
  kills the API on every exit path (trap on EXIT/INT/TERM). Runs `vite preview` in
  the foreground (not `exec`) so the trap actually fires. ⚠️ Traps don't run on
  SIGKILL — an abrupt kill of the launcher can orphan the API; interactive Ctrl-C
  cleans up.
- **`tools/preview-api-smoke.py`** (stdlib) + **`just preview-smoke`** — drives
  health/ready + scan → read → search → indexing against a base URL (default the
  preview origin). Exits non-zero on the first failure.

## Verification

- Cheap: `bash -n` launcher clean; smoke script compiles; API smoke prints both
  probes registered.
- **Live end-to-end:** launched `./docs-workbench-preview` (web build + co-started
  health-gated API + preview `/api` proxy), then ran `preview-api-smoke.py` against
  `http://127.0.0.1:4173`:
  ```
  [ok] GET /api/health -> 200
  [ok] GET /api/ready  -> 200
  [ok] POST /api/scan  -> 200
  [ok] GET /api/read (README.md) -> 200
  [ok] GET /api/search -> 200
  [ok] GET /api/indexing -> 200   index: durable=True indexed=252 stale=False
  ```
  Proves the preview origin routes `/api/*` to FastAPI with no manual API startup.
- API suite unchanged by 1.3 (no Python app code touched): 461 passing.

## Notes / follow-ups

- The preview smoke is **on-demand** (needs a running origin); it is intentionally
  not in the offline `pnpm smoke` (which must stay fast/dependency-free). Run it via
  `just preview-smoke` after `./docs-workbench-preview`.
- `setup-guide.md` mentions the run/preview launchers; the preview now also needs
  `uv` (it co-starts the API). Worth a one-line doc note if the guide enumerates
  per-launcher prerequisites.

## Handoff

**Phase 1 complete → FE Phase 7 unblocked.** The read models it needs now exist:
`/documents/$id` (1.1), `/indexing` (1.2), stable health/readiness + a working
preview origin (1.3). Per the foundation plan's execution order, the next move is
reopening FE Phase 7 to build `/indexing` and `/documents/$id` against these.
