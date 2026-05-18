# System Design

**Project:** docs-workbench  
**Last Updated:** 2026-05-18

## Overview

docs-workbench is a local documentation reader. A React + shadcn-ready frontend
runs through Vite and talks to a Python FastAPI backend. The backend scans the
selected docs vault, preferring `ai_docs/` when a project folder contains one,
reads supported text-capable and view-only files, detects Obsidian-style
Markdown, searches local text content, and compares same-named text-capable
files across sibling source folders. It can also ask the local operating system
to reveal an existing docs folder in the host file browser.

## Architecture Diagram

```
[React + Vite frontend]
   |
   | HTTP /api/*
   v
[FastAPI backend]
   |
   | safe local filesystem access
   v
[selected docs root/** or project_folder/ai_docs/**]
```

## Components

| Component | Technology | Responsibility |
|-----------|------------|----------------|
| Frontend | React, Vite, TypeScript, shadcn-style components, Tailwind | Header scan controls, three-column reader, search UI, sibling compare panes with synchronized scroll |
| Backend | Python, FastAPI, uv, Uvicorn | `ai_docs` detection, safe file scanning, read/search/compare APIs, folder reveal command, renderer metadata |
| Monorepo runner | pnpm workspace, Turborepo | Runs frontend and backend tasks from the root |
| Local JSON registry | User data dir, overrideable with `DOCS_WORKBENCH_REGISTRY_PATH` | Stores successful scan paths for autocomplete |
| Vault token secret | User data dir, overrideable with `DOCS_WORKBENCH_VAULT_TOKEN_SECRET_FILE` or `DOCS_WORKBENCH_VAULT_TOKEN_SECRET` | Signs local vault capability tokens |
| Database | None for MVP | File system is the source of truth |
| Auth | None for MVP | Local-only tool |

Supported document types are parsed through per-extension backend parsers under
`apps/api/docs_workbench_api/file_parsers/`. Markdown parsing owns frontmatter
separation, heading extraction, and renderer detection; plain text parsing stays
minimal. PDF, DOCX, XLSX, CSV, HTML, and HTM use metadata-only backend parsers
and are served through `/api/files` for browser-side view-only rendering. For
HTML and HTM, the frontend fetches the source, rewrites
vault-local image and stylesheet references, and renders the result in a
sandboxed iframe with scripts disabled. Standalone CSS files are vault assets
for HTML preview support, not reader documents. Legacy Office formats (`.doc`,
`.xls`) and PowerPoint files (`.ppt`, `.pptx`) remain unsupported.

Reader pagination follows the Docusaurus pattern: the frontend derives the
default previous/next links from the visible document tree order, while Markdown
frontmatter can override that flow with `pagination_prev` and `pagination_next`
or disable a side with `null`. The backend exposes a nested `pagination` object
in scan/read responses so the UI can render curated "Previous" and "Next"
buttons without rereading every target file.

## Key Design Decisions

### Decision 1: FastAPI Backend

**Decision:** Use FastAPI for the productized backend.  
**Reason:** The React frontend needs typed HTTP endpoints, clear error handling,
OpenAPI docs, and testable route boundaries.  
**Trade-offs:** More dependencies than the working `http.server` POC, but much
cleaner API structure for a frontend app.

### Decision 2: pnpm + Turborepo

**Decision:** Use pnpm workspaces and Turborepo for frontend/backend task
orchestration.  
**Reason:** The product now has separate web and API apps that should still run
from one root command.  
**Trade-offs:** Adds Node workspace config, but keeps startup and build commands
consistent.

### Decision 3: Prefer `ai_docs`, Allow Explicit Docs Folders

**Decision:** Project folders with `ai_docs/` scan that `ai_docs/` folder by
default. The user can disable the per-path `Prefer ai_docs` setting when the
selected folder itself should be the primary docs root. If the selected folder
contains supported documents and no top-level `ai_docs/`, that folder becomes
the scan root.  
**Reason:** The product remains a focused docs reader while allowing Windows and
WSL users to open an existing docs folder that was not named `ai_docs`.  
**Trade-offs:** Explicit folder scans can read more than an `ai_docs` vault, so
the UI shows the resolved root and all safe-path checks stay rooted there.
Developer and generated folders such as `node_modules`, virtualenv folders,
VCS folders, caches, and build outputs are pruned from traversal.

### Decision 4: Compare Selection Reducer

**Decision:** Keep Compare folder/file/base selection invariants inside
`apps/web/src/features/compare/CompareProvider.tsx` through intent-level reducer
actions.  
**Reason:** Compare selection is derived from scan results, restored URL/storage
state, active reader documents, folder toggles, file picks, and compare results.
Centralizing those writes avoids effect cascades where one render briefly owns
an invalid base, stale filename, or stale file map.  
**Trade-offs:** Compare UI callers must dispatch explicit actions such as source
toggle, base choice, file choice, scan refresh, and compare success instead of
mutating individual state fields directly.

## Data Flow

1. User enters a project folder or an `ai_docs` folder path in the header.
2. Frontend sends `POST /api/scan`.
3. Backend resolves the active `ai_docs` root and scans supported files.
4. Frontend renders sources and nested folders in the left column.
5. User selects a file.
6. Frontend calls `GET /api/read`.
7. Backend returns content plus renderer metadata: `markdown`, `obsidian`,
   `text`, `pdf`, `docx`, `spreadsheet`, or `html`.
8. Frontend renders text-capable files directly. For view-only files, the
   frontend fetches source bytes through `GET /api/files` and renders with
   PDF.js, docx-preview, SheetJS, or a sandboxed HTML iframe.
9. Search, compare, and AI context continue to use text-capable files only.

## External Dependencies

| Service | Purpose | Notes |
|---------|---------|-------|
| Local filesystem | Reads the selected docs root | No remote storage in MVP |
| PDF.js / docx-preview / SheetJS | Browser-side view-only file rendering | No backend conversion or preview cache |
| Native CSS loading states | In-place reader switch feedback | Keeps the current reader content mounted and shows a small spinner while the next file loads |
| Host file browser | Reveals selected folders from the local app | Uses Windows Explorer on WSL/Windows when available |
| Local CLI agents | Future ask/prompt workflows | Must stay optional and local-only |
