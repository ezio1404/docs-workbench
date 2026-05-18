# docs-workbench

File reader for folders, similar to documentation website for docs and api

**Primary user:** local user
**Platform:** web
**Stack:** Python + FastAPI + uv / React + shadcn-ready UI + pnpm + Turborepo
**AI tools:** all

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

Shared AI-agent guidance lives in `.agent/`. Tool entrypoints are available in
`AGENTS.md`, `CLAUDE.md`, `CODEX.md`, and `GEMINI.md`.
