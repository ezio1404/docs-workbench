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

## Daily Use: The Built App

`./docs-workbench-run` above is the development setup. For everyday reading, run
the built app. It serves the API and the page on one port and stays running in
the background:

```bash
./docs-workbench.sh lite     # recommended: the app on your machine
./docs-workbench.sh full     # the app in Docker (builds the image)
./docs-workbench.sh restart  # load your latest code
./docs-workbench.sh logs     # also: stop, status
```

Both open http://localhost:8788 and share the same data. Run one at a time; the
script checks. The port is separate from development (`5173`, `8787`), so
`./docs-workbench-run` can run next to it.

Two settings, read from the environment or from a `.env` file at the repo root:
`DW_PORT` (default `8788`) and `DW_API_EXTRAS` (default `docling`; full mode only).

| | lite | full |
|---|---|---|
| App runs | On your machine (`apps/api/.venv`, installed on first run) | In a container, as your user, with your home folder and `/mnt/c` mounted at the same paths |
| After code changes | `restart` rebuilds the page only if it changed | `restart` rebuilds the image |
| Folders you can scan | Any | Under your home folder or `/mnt/c` |
| PDF, Office and scanned files | If your venv has the `docling` extra | Yes, on CPU; the image is about 6 GB. With `DW_API_EXTRAS=` it is about 300 MB and reads Markdown only |
| Select folder dialog, open in editor, Board PDF export | Yes | No: type the folder path; Board export falls back to browser print |
| Ask agents (`claude`, `codex`) | Run natively | Use your host binaries through the mount; can break after a host CLI or OS upgrade |

### On a phone or tablet

The built app can be opened from a phone or tablet on the same Wi-Fi. Open
**Settings → Devices** (http://localhost:8788/devices), tick the folder to
share, press **Turn on and show a code**, and scan the code with the device's
camera.

A device reads only the folders you tick, and can read only: asking the AI and
editing are separate switches, both off at first. The app itself keeps listening
on your machine only; a relay on port `8789` (`DW_LAN_PORT`) checks each request
before passing it on, and closes when the code and every device have expired.
The pages travel over the network without encryption, so use it on a network you
trust. Lite mode only. Details and limits: `docs/3-dev/phone-access.md`.

Optional native desktop shell (Electron, additive — the browser flow stays
first-class):

```bash
./docs-workbench-desktop
```

This builds the page when its source changed, then launches Electron. The shell
runs its own API and page on port `8790` (`DW_DESKTOP_PORT`), waits for
`/api/health`, and stops that backend on quit. Add `--dev` to load the page from
a Vite dev server with live reload instead (`just desktop` does the same). Under
WSLg, pass `--no-sandbox` if the renderer fails to start. Requires `uv` on `PATH`.

Shared AI-agent guidance lives in `.agents/`, with `AGENTS.md` as the single
source that lists every skill and command. Codex reads `AGENTS.md` natively,
`GEMINI.md` imports it, and Claude Code also discovers skills/commands natively
via `.claude/skills` and `.claude/commands` symlinks into `.agents/`.
