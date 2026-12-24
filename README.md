# docs-workbench

A fast, local workbench for reading and working with project docs. Point it at
a folder (Markdown, PDF, Office files, scans) and get a Reader/Editor, Search,
Compare, Notebooks, grounded Ask with citations, and a visual Board. The files
on disk stay the source of truth.

**Primary user:** local user
**Platform:** web
**Stack:** Python + FastAPI + uv / React + shadcn-ready UI + pnpm + Turborepo
**AI tools:** all

**Project docs:** [goals](GOALS.md) · [current focus](NOW.md) ·
[what is next](NEXT.md) · [roadmap](ROADMAP.md) · [decisions](DECISIONS.md) ·
[changelog](CHANGELOG.md)

## Start Here

1. Install dependencies: `just setup`
2. Run both apps: `./docs-workbench-run`
3. Open `http://127.0.0.1:5173`
4. Use `Select folder`, or enter a docs folder, an `ai_docs` folder, or a
   project folder containing `ai_docs` and press `Scan`
   - Linux/WSL paths: `/home/user/project`
   - Windows paths: `C:/Users/Ezio/Documents/project`
   - Windows file URLs: `file:///C:/Users/Ezio/Documents/project`

The launcher starts:

- FastAPI backend: `http://127.0.0.1:8787`
- React frontend: `http://127.0.0.1:5173`
- FastAPI docs: `http://127.0.0.1:8787/docs`

Optional trusted local HTTPS for the React dev server:

```bash
WEB_HTTPS=1 ./docs-workbench-run
```

This uses `vite-plugin-mkcert` for the frontend dev server only. The backend
stays on local HTTP and continues to be reached through Vite's `/api` proxy.

Optional local HTTP/2 frontend dev server:

```bash
./docs-workbench-http2-run
```

This runs Vite over HTTPS without the Vite `/api` proxy so frontend assets can
use HTTP/2. The React app calls the FastAPI backend directly through
`VITE_API_BASE_URL`.

Production-like web preview:

```bash
./docs-workbench-preview
```

This builds `apps/web` and then runs Vite preview at
`http://127.0.0.1:4173`.

Optional native desktop shell (Electron, additive — the browser flow stays
first-class):

```bash
./docs-workbench-desktop
```

This starts the Vite dev server, then launches Electron. The shell spawns its
own `uvicorn` on a random free port, waits for `/api/health`, and kills that
backend on quit — so it does not collide with a separate `./docs-workbench-run`
on `8787`. Under WSLg, pass `--no-sandbox` if the renderer fails to start.
Requires `uv` on `PATH`. (`just desktop` runs the same flow.)

Shared AI-agent guidance lives in `.agents/`, with `AGENTS.md` as the single
source that lists every skill and command. Codex reads `AGENTS.md` natively,
`GEMINI.md` imports it, and Claude Code also discovers skills/commands natively
via `.claude/skills` and `.claude/commands` symlinks into `.agents/`.
