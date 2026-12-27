# Built-app launcher and Docker image closeout

Date: 2026-12-27 (Asia/Manila)
Status: Complete, not committed. Both modes verified on WSL2 with Docker Desktop.

## Scope

The owner asked for docs-workbench to run the way `myharness` does: one launcher
with a `lite` mode (app on the machine) and a `full` mode (app in Docker), plus
`stop`, `restart`, `status` and `logs`.

Two things differ from `myharness`, so they were not copied:

- There is no database service. The app keeps its data in files, and Postgres
  stays gated in `NEXT.md`.
- Nothing served `apps/web/dist` outside Vite. The API now can, through a
  separate entry module, so the built app needs one process and one port.

The same session also merged the two May stashes into `main` (commits `accd9e0`
and `bbdcac7`); that work is described in those commit messages.

## Changed files

| File | What |
|---|---|
| `docs-workbench.sh` | The launcher: `lite`, `full`, `stop`, `restart`, `status`, `logs`. Port `8788` (`DW_PORT`); reads an optional `.env`. Pid and log files in the ignored `.docs-workbench/` |
| `Dockerfile` | Stage 1 builds the web app with pnpm. Stage 2 is Ubuntu 24.04 with the API's locked dependencies (`uv sync --frozen`), `git`, `ripgrep`, the OpenCV system libraries and the OCR models |
| `docker-compose.yml` | One `app` service: runs as the host user, mounts the home folder and `/mnt/c` at the same paths, publishes on `127.0.0.1` only |
| `.dockerignore` | Keeps `envs/`, `.git`, virtual environments, `ai_docs` and screenshots out of the build context |
| `apps/api/docs_workbench_api/web_dist.py` | Serves a built web app next to the API: unknown page paths return `index.html`, unknown `/api/*` paths stay 404 |
| `apps/api/docs_workbench_api/web_app.py` | ASGI entry for the built app. `main:app` is unchanged and stays API-only |
| `apps/api/tests/test_web_dist.py` | Three tests for the module above |
| `README.md`, `CHANGELOG.md`, `DECISIONS.md` | Usage, the lite and full comparison, the changelog entry and the decision row |

## Verification

- API tests: 516 passed (513 before, plus the three new ones). Web lint and the
  prefetch policy checks pass.
- `lite`: `/api/health`, `/`, `/reader` and a script file return 200; `/api/nope`
  returns a JSON 404. Scan and read of this repo work. `restart`, `stop` and the
  already-running guard behave as described.
- `full`: the same checks through the container, plus search. The container
  runs as uid 1000 and finds `rg`, `git`, `claude` and `codex`. The page renders
  the workspace in headless Chromium against the container.
- `full`, features that need the desktop: the folder dialog returns "No
  supported folder picker found on this system", open in editor returns "No
  supported file opener found on this system", and Board PDF export returns 503
  (the client falls back to browser print).
- `full`, `/mnt/c`: from inside the container, a OneDrive vault folder lists and
  reads, and a temporary file writes and deletes.
- `full`, Docling: on a freshly built default image, a normal PDF and a scanned
  PDF from the test fixtures extract through `POST /api/extract` and show up in
  search (the scan with OCR confidence 0.99). The first build failed on both;
  the fixes are in the `Dockerfile`: `libgl1` and `libglib` for OpenCV, and the
  OCR models downloaded at build time, because the app's user cannot write into
  the package folder.
- Images: about 6 GB with Docling (the default, CPU only), 298 MB without
  (`DW_API_EXTRAS=`).

Not verified: Ask with a real agent run inside the container (the three agents
are listed as available, and `claude --version` and `codex --version` run
there), native Linux or macOS hosts.

Test scans rewrote two tracked files under `ai_docs/.airead/` and the recent
folders list in `~/.local/share/docs-workbench/valid-paths.json`. The tracked
files were restored. The recent folders list keeps its five entries; the
docs-workbench entry was touched by the first scan before a backup existed.

## Source of truth

- Usage: `README.md`, section "Daily Use: The Built App".
- Decision: `DECISIONS.md`, row 2026-12-27.

## Remaining risk

- `NEXT.md` N2 (daily launchers use the built app) is not struck. `lite` gives
  that result in the browser, but `docs-workbench-run` and the desktop launchers
  still start the Vite dev build. The owner decides whether `lite` closes N2.
- `full` mounts the whole home folder into the container, the same trade-off as
  in `myharness`. The port is published on loopback only.
- `full` reads only folders under the home folder or `/mnt/c`. A vault on
  another drive needs one more line under `volumes`.
- `/mnt/c` is mounted unconditionally. On a host without it, Docker creates an
  empty `/mnt/c`.
