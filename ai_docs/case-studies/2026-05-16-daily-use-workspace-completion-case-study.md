---
title: Daily Use Workspace Completion Case Study
date: 2026-05-16
status: implemented
tags:
  - docs-workbench
  - case-study
  - workspace
  - obsidian
  - local-first
related:
  - "[[2026-05-15-workspace-qol-search-ask-case-study]]"
  - "[[workspace-tabs-strategy]]"
  - "[[session-summary-recall-retrieval-strategy]]"
  - "[[2026-05-14-codex-cto-cpo-cfo-review]]"
---

# Daily Use Workspace Completion Case Study

## Summary

The remaining daily-use checklist is now implemented in docs-workbench. The app
can reopen the last workspace, restore reader and compare state, search as a
real tab, open or reveal files from working surfaces, export compare results to
Markdown, show an opt-in refresh indicator, and start from a clearer first-run
state.

This note continues [[2026-05-15-workspace-qol-search-ask-case-study]] and
documents the completion pass that closed the remaining product gaps from
[[2026-05-14-codex-cto-cpo-cfo-review]].

## Completed Checklist

| Item | Status | Main Implementation |
|---|---|---|
| Restore workspace state | Done | `apps/web/src/App.tsx` |
| Dedicated Search tab | Done | `apps/web/src/components/SearchWorkspace.tsx` |
| Open in editor / reveal file | Done | `apps/api/docs_workbench_api/file_opener.py`, `apps/web/src/App.tsx` |
| Command palette | Done | `apps/web/src/App.tsx` |
| Recent files and pinned docs | Done | `apps/web/src/App.tsx` |
| Search highlighting and ranking | Done | `apps/api/docs_workbench_api/vault.py`, `SearchWorkspace.tsx` |
| Compare export to Markdown | Done | `apps/web/src/components/CompareWorkspace.tsx` |
| File watcher / refresh indicator | Done | `GET /api/fingerprint`, `apps/web/src/App.tsx` |
| Ask workspace tab | Done | `apps/web/src/components/AskWorkspace.tsx` |
| First-run polish | Done | `apps/web/src/App.tsx`, `docs/1-product/prd.md` |

## What Changed

### Workspace Restore

The app stores two layers of browser-local state:

- `docs-workbench.workspace.v1:<vault_id>` for per-vault UI state.
- `docs-workbench.last-workspace.v1` for the last opened scan target.

The restored state includes:

- active workspace tab
- active reader file
- open reader tabs
- reader scroll by path
- compare limit, mode, base source, selected sources, and selected files
- sync scroll
- recent files
- pinned docs
- dark mode

The selected AI session remains keyed separately by vault through
`docs-workbench.ai-session.v1:<vault_id>`.

### File Handoff

File-level handoff now has two forms:

- Reveal file or folder in the host file browser.
- Open a supported vault-relative document in the host editor or OS handler.

The backend resolves editor opens through the active vault before launching any
process. This keeps browser input scoped to known vault files.

The editor command can be overridden with:

```bash
DOCS_WORKBENCH_FILE_EDITOR="code --goto {path}"
```

Without that override, the opener falls back to common local handlers such as
`code`, `codium`, Windows Explorer, macOS `open`, or `xdg-open`.

### Command Palette

The command palette is opened with `Ctrl+K` or `Cmd+K`.

Current commands include:

- scan selected folder
- search vault or open Search
- compare current file
- open Ask
- open current file in editor
- reveal active folder
- toggle theme
- open pinned files
- open recent files
- jump to headings in the active document

The palette reuses existing app actions instead of adding a separate command
backend.

### Compare Markdown Export

Compare results can be exported as a Markdown file from the Compare page and
Compare side panel.

The export includes:

- compare mode
- base folder
- base file
- compared folders
- missing files
- changed section count
- selected file table
- frontmatter metadata
- changed section list
- diff content when the current compare mode is `diff`
- source paths

This is intended for review notes and generated-doc comparison workflows.

### Refresh Indicator

The refresh watcher is opt-in. When enabled, the frontend polls
`GET /api/fingerprint?vault_id=...` and compares the returned fingerprint
against the last scan baseline.

The fingerprint tracks supported document and image asset paths, mtimes, and
sizes. When files change, the header shows a changed-file count and a refresh
button. Large vaults are not polled unless Watch is enabled.

### First-Run State And PRD

The reader now shows a first-run panel when no vault is loaded. It names the
selected folder, scan status, and the next available actions.

The canonical PRD at [[prd]] was replaced with a project-specific draft that
describes the local-first daily workflow, completed requirements, success
metrics, assumptions, and open questions.

## Repo Evidence

Backend:

- `apps/api/docs_workbench_api/file_opener.py`
- `apps/api/docs_workbench_api/main.py`
- `apps/api/docs_workbench_api/models.py`
- `apps/api/docs_workbench_api/vault.py`
- `apps/api/tests/test_path_registry.py`

Frontend:

- `apps/web/src/App.tsx`
- `apps/web/src/components/CompareWorkspace.tsx`
- `apps/web/src/components/SearchWorkspace.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/lib/api.ts`

Docs:

- `docs/1-product/prd.md`
- `docs/2-architecture/api-contracts.md`
- `docs/2-architecture/data-models.md`

## Verification

The completion pass was verified with:

```bash
uv run pytest apps/api/tests/test_path_registry.py
uv run pytest apps/api/tests
pnpm --dir apps/web test
pnpm --dir apps/web build
```

All checks passed. The web build still reports the existing Vite large chunk
warning.

## Notes For Future Work

- Add one browser smoke test for scan, open, search, compare, and Ask surface
  availability.
- Consider persisting compare Markdown exports under `.airead/exports/` in
  addition to browser download.
- Consider promoting the refresh indicator from polling to a backend watcher for
  small vaults only.
- Decompose `App.tsx` once the daily-use workflow stabilizes.

## Obsidian Links

- [[2026-05-15-workspace-qol-search-ask-case-study]]
- [[workspace-tabs-strategy]]
- [[session-summary-recall-retrieval-strategy]]
- [[2026-05-14-codex-cto-cpo-cfo-review]]
- [[prd]]
