# Setup Guide

## Prerequisites

- Python 3.12+ through `uv`
- Node 20+
- pnpm 10+
- `uv`

## 1. Clone the Repo

```bash
git clone <repo-url>
cd <project-name>
```

## 2. Environment Variables

None. The app reads no `.env` file. Launcher options are plain environment
variables, for example `WEB_HTTPS=1` (see below).

## 3. Install Dependencies

```bash
just setup
```

This runs `uv sync` for Python and `pnpm install` for the pnpm workspace.

## 4. Run Locally

```bash
./docs-workbench-run
```

Optional first run with dependency install:

```bash
./docs-workbench-run --install
```

Local URLs:

- React app: `http://127.0.0.1:5173`
- FastAPI backend: `http://127.0.0.1:8787`
- API docs: `http://127.0.0.1:8787/docs`

Optional trusted local HTTPS for the React dev server:

```bash
WEB_HTTPS=1 ./docs-workbench-run
```

This keeps the FastAPI backend on `http://127.0.0.1:8787` and continues to
reach it through the frontend `/api` proxy. The first HTTPS run may install or
trust a local mkcert certificate authority on the machine.

Optional local HTTP/2 frontend dev server:

```bash
./docs-workbench-http2-run
```

This enables Vite HTTPS, disables the Vite `/api` proxy, sets
`VITE_API_BASE_URL` to the FastAPI backend, and opens backend CORS for the
HTTPS frontend origin. HTTP/2 applies to the Vite frontend server; FastAPI stays
on local HTTP.

Production-like web preview:

```bash
./docs-workbench-preview
```

This co-starts the FastAPI backend (so it now needs `uv` as well as `pnpm`),
health-gates it on `/api/health`, builds `apps/web`, and then runs:

```bash
pnpm --dir apps/web exec vite preview --host 127.0.0.1 --port 4173
```

Vite's `preview.proxy` forwards `/api/*` on the preview origin to that backend,
so scan/read/search work without starting the API separately. The API is killed
when the launcher exits. The preview host and port can be overridden with
`WEB_HOST` and `WEB_PREVIEW_PORT` (API with `API_HOST` / `API_PORT`).

To smoke the preview origin end-to-end (in a second shell, while the launcher
runs): `just preview-smoke` (drives health/ready + scan/read/search/indexing).

Optional local AI CLI command overrides:

```bash
DOCS_WORKBENCH_AGENT_CC_COMMAND="claude"
DOCS_WORKBENCH_AGENT_CODEX_COMMAND="codex exec -"
DOCS_WORKBENCH_AGENT_GEMINI_COMMAND="gemini"
DOCS_WORKBENCH_AI_TIMEOUT_SECONDS=120
DOCS_WORKBENCH_AI_OUTPUT_LIMIT_CHARS=200000
DOCS_WORKBENCH_REGISTRY_PATH="/custom/path/valid-paths.json"
DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE="/custom/path/vault-token-secret"
```

Codex must run through its non-interactive `exec` command here. The trailing
`-` tells Codex to read the generated Docs Workbench context from stdin instead
of starting the interactive terminal UI.

If `DOCS_WORKBENCH_VAULT_TOKEN_SECRET` is unset, the backend creates a random
local token-signing secret on first run in the docs-workbench user data
directory. On POSIX systems the secret file must be private to the current user.

### Desktop shell (Electron — Phase 5, Stage A)

The desktop shell is an optional native window around the existing web + API
pair. It is additive: the browser flow above stays first-class and unchanged.

```bash
./docs-workbench-desktop          # the built page, for daily use
./docs-workbench-desktop --dev    # live reload, for working on the page (also: just desktop)
```

The default builds the page when its source changed, then launches Electron. The
shell runs one `uvicorn` that serves the API and the page on port `8790`
(`DW_DESKTOP_PORT`), waits for `/api/health` before showing the window, and stops
it on quit. The port is fixed because the page's settings (theme, last folder)
are stored per address; if it is taken, the shell uses a free one and settings
start fresh for that run.

With `--dev` the page comes from the Vite dev server (`http://127.0.0.1:5173`)
and talks to the shell's API on a random free port, so it does not collide with a
separately running backend on `8787`.

A `docs-workbench-desktop.exe` compiled before 2026-12-30 has the old script
inside and still starts the dev build. Use `docs-workbench-desktop.cmd`, or
compile the `.ps1` again.

Notes:

- Requires `uv` on `PATH` and the API deps synced (`uv sync` in `apps/api`), plus
  `just setup` (the Electron binary is fetched via the `onlyBuiltDependencies`
  allowlist in `pnpm-workspace.yaml`).
- Dev environment is WSL2; the shell renders under WSLg. If the renderer fails
  to start, pass `--no-sandbox` (e.g. `./docs-workbench-desktop --no-sandbox`).
  Override the renderer origin with `DW_DEV_SERVER_URL` if you run Vite elsewhere.
- Inside the shell the folder picker is the native OS dialog; in the browser it
  stays the server-side picker. The menu's shortcut accelerators are generated
  from the in-app keyboard registry.
- `just desktop-build` builds the renderer bundle the shell will package.
  electron-builder packaging and the PyInstaller backend sidecar are Stage B.

## 5. Run Tests

```bash
just test

# E2E (Playwright)
just e2e
```

Regenerate frontend API schema types after backend response-model changes:

```bash
# Backend must be running on http://127.0.0.1:8787
pnpm --dir apps/web run typegen:api
```

## 6. Access the App

- Header input accepts a docs folder, a project folder containing `ai_docs/`,
  or an `ai_docs/` folder directly. If a selected folder contains `ai_docs/`,
  that folder is preferred as the scan root.
- The `Prefer ai_docs` checkbox controls that preference for the next scan.
  Saved path tabs also expose an `ai_docs` toggle, and each path remembers its
  own preference.
- Windows WSL UNC paths such as
  `\\wsl.localhost\Ubuntu\home\ejanton\personal\projects\finance-suite` are
  supported. Under WSL/Linux they normalize to `/home/...`; under Windows they
  remain UNC paths.
- Windows drive paths and file URLs such as
  `C:/Users/Ezio/Documents/project` and `file:///C:/Users/Ezio/Documents/project`
  are supported. Under WSL/Linux they normalize to `/mnt/c/...`; under Windows
  they remain `C:/...`.
- Successful scan paths are stored locally in the docs-workbench user data
  directory and used for header autocomplete.
- Saved scan paths also appear as quick-access tabs in the header, using the
  final folder name as the tab label.
- Reader and Compare are separate workspace pages in the header. Reader keeps
  the selected document and outline view; Compare runs sibling-file comparison
  with sync scroll controls, selected folder chips, one file selector per
  selected folder, and a selected-folder limit.
- AI Chat opens as a right-side drawer. Reader mode sends only the opened file.
  Compare mode sends only the current compared files after a comparison exists.
- Reader AI Chat stores successful turns in Markdown sidecar memory under
  `.airead/memory/<source-path>.chat.md`; `.airead/**` is excluded from normal
  reader, search, and compare results.
- Compare only opens exact same-filename files from sibling folders, such as
  `reads/example.md`, `codex_reads/example.md`, and
  `claude_reads/example.md`.
- View-only files (`.pdf`, `.docx`, `.xlsx`, `.csv`, `.html`, `.htm`) open in
  Reader but are excluded from search, compare, and AI Chat context.
- The scanner reads the selected docs root. Project folders with `ai_docs/`
  still scan only `ai_docs/**` to avoid noisy full-project reads.
- Developer/generated folders are skipped during scanning, including
  `node_modules`, `.venv`, `venv`, `.git`, cache folders, and build outputs.
- Supported reader files are `.md`, `.txt`, `.pdf`, `.docx`, `.xlsx`, `.csv`,
  `.html`, and `.htm`. CSS is supported only as a local asset for HTML previews.
  Legacy Office (`.doc`, `.xls`) and PowerPoint (`.ppt`, `.pptx`) are
  unsupported.

## Common Issues

| Issue | Fix |
|-------|-----|
| `pnpm exec turbo` cannot find packages | Run `pnpm install` from the repo root |
| Backend import errors | Run `uv sync` from the repo root |
| Scan fails for a folder | Confirm it contains supported reader files, or a top-level `ai_docs/` folder |
