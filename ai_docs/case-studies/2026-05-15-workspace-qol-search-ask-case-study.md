# Workspace QoL Search And Ask Case Study

## Summary

docs-workbench now has a fuller daily-work workspace:

```text
Reader | Compare | Search | Ask
```

The change focused on the path from "I know this vault has something" to
"open it, search it, compare it, reveal it, and ask about it without rebuilding
context." It shipped as a local-first frontend/backend milestone, with browser
local storage handling workspace restore and the existing FastAPI backend
continuing to own vault-safe file reads, search, compare, and AI session APIs.

## Product Context

docs-workbench is a local documentation reader for Markdown, Obsidian Markdown,
plain text, and view-only business files. The core workflows are:

- reading one active document
- comparing same-named sibling files across sources
- finding relevant text in a vault
- asking a local CLI agent about the bounded current context
- revealing a document in the host file browser

Before this change, Reader and Compare were the only full workspace pages.
Search existed as a small header action and Ask existed as a right-side drawer.
That made the app usable, but it made common daily actions feel secondary.

## Problem

The previous workflow had four practical gaps:

1. Search results were bare line matches, with no ranking, snippet highlights,
   or strong page-level result browsing.
2. Ask had enough backend/session support, but the drawer was cramped for
   prompt preview, session detail, memory, and stdout/stderr.
3. Reader state was too volatile across reloads: tabs, scroll position, active
   page, compare selections, and theme were not restored per vault.
4. File reveal was available at the folder level but not consistently exposed
   where users actually work: reader title, tabs, search results, bookmarks,
   and compare panes.

The product risk was that docs-workbench would remain a file viewer with a few
helper actions instead of becoming a real local workbench for repeated review
sessions.

## What Changed

### 1. Search Became A Workspace Page

`WorkspacePage` now includes:

```ts
export type WorkspacePage = "reader" | "compare" | "search" | "ask";
```

The new Search tab lives in:

- `apps/web/src/components/SearchWorkspace.tsx`
- `apps/web/src/App.tsx`

It provides:

- ranked result list
- source filter
- file-type filter
- match-kind filter
- highlighted snippets
- result open action
- result reveal action
- reader jump to matching heading or approximate matching line

### 2. Search API Became Ranked And Highlightable

The backend search response was upgraded from bare line matches to structured
search results.

Core backend files:

- `apps/api/docs_workbench_api/models.py`
- `apps/api/docs_workbench_api/vault.py`
- `apps/api/docs_workbench_api/main.py`

New search payload fields include:

- `score`
- `match_kind`
- `snippet`
- `highlights`
- `heading_slug`
- `heading_line`

Ranking now prefers:

1. title/frontmatter title matches
2. heading matches
3. body-line matches

View-only files remain excluded from search.

### 3. Per-Vault Workspace Restore Was Added

Workspace state is now stored in browser local storage by `vault_id`.

Implemented in:

- `apps/web/src/App.tsx`

State includes:

- active page
- active reader file
- open reader tabs
- compare limit, mode, base source, selected sources, and selected files
- sync scroll setting
- reader scroll by path
- recent files
- pinned docs
- theme

The selected AI session id is also stored browser-locally by `vault_id`, while
session contents remain in `.airead/sessions/**`.

Implemented in:

- `apps/web/src/components/AIChatProvider.tsx`

### 4. Recent And Pinned Docs Became A Reader-Side Surface

The reader side panel now has a Library tab with per-vault:

- pinned docs
- recent files
- open actions
- reveal actions
- pin/unpin actions

Implemented in:

- `apps/web/src/App.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`

This gives command-palette and source-set features a clean future input list
without inventing a backend data model too early.

### 5. Ask Became A Full Workspace Page

Ask now has a full workspace page over the existing AI provider and backend AI
APIs.

Implemented in:

- `apps/web/src/components/AskWorkspace.tsx`
- `apps/web/src/components/AIChatProvider.tsx`
- `apps/web/src/App.tsx`

The page exposes:

- current Reader or Compare context label
- included paths
- agent selector
- session selector
- new-session action
- tone/detail controls
- memory toggle
- prompt preview
- sidecar memory
- stdout/stderr run log
- chat messages rendered as Markdown

The AI context remains bounded:

- Reader mode includes only the active text-capable reader file.
- Compare mode includes only the compared files.

### 6. Reveal Actions Were Added Where Work Happens

Reveal uses the existing `POST /api/folders/open` endpoint. The backend already
opens a file's parent folder when the supplied path is a file.

Reveal actions now appear in:

- reader title actions
- open document tabs
- search results
- bookmark cards
- compare panes

Core files:

- `apps/web/src/App.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/components/SearchWorkspace.tsx`
- `apps/web/src/components/CompareWorkspace.tsx`

## Architecture Notes

### Browser-Local State

The workspace restore decision is intentionally frontend-only for v1.

Why:

- it avoids adding a database
- it does not pollute source docs
- it does not use `.airead` for UI preferences
- it is naturally scoped to the browser and active vault token

Documented in:

- `docs/2-architecture/data-models.md`

### Search Contract

Search remains backend-owned because ranking, parser behavior, safe path
handling, and view-only exclusion belong near the vault model.

Documented in:

- `docs/2-architecture/api-contracts.md`
- `docs/2-architecture/data-models.md`

### View-Only Boundary

PDF, DOCX, XLSX, and CSV remain view-only in this phase. They are readable in
the reader but excluded from:

- annotations
- bookmarks
- search
- compare
- AI context

This preserves the existing product boundary and avoids implying that binary
documents have reliable text extraction or AI context packing.

## Files Changed

Backend:

- `apps/api/docs_workbench_api/models.py`
  - added `SearchHighlight`
  - expanded `SearchMatch`
- `apps/api/docs_workbench_api/vault.py`
  - added ranked title/heading/body search
  - added snippet and highlight generation
  - preserved view-only exclusion and safe path checks
- `apps/api/tests/test_vault.py`
  - added search ranking, snippet/highlight, blank query, and view-only tests

Frontend:

- `apps/web/src/lib/workbench.ts`
  - expanded `WorkspacePage` to `reader | compare | search | ask`
- `apps/web/src/lib/api.ts`
  - updated search result types
- `apps/web/src/lib/generated/api-types.ts`
  - regenerated from the live OpenAPI contract
- `apps/web/src/App.tsx`
  - added workspace restore
  - added Search and Ask tabs
  - wired reveal actions
  - added recent/pinned library
  - added search-result reader jumping
- `apps/web/src/components/SearchWorkspace.tsx`
  - new ranked search page
- `apps/web/src/components/AskWorkspace.tsx`
  - new full Ask workspace page
- `apps/web/src/components/AIChatProvider.tsx`
  - exported `useAIChat`
  - persisted selected AI session per vault
  - captured stdout/stderr run log
- `apps/web/src/components/ReaderWorkspace.tsx`
  - added reader reveal and pin actions
  - added bookmark reveal action
- `apps/web/src/components/CompareWorkspace.tsx`
  - added reveal actions in compare panes

Documentation:

- `docs/2-architecture/api-contracts.md`
- `docs/2-architecture/data-models.md`

## Verification

Backend:

```bash
cd apps/api
UV_CACHE_DIR=../../.uv-cache uv run pytest tests
```

Result:

```text
89 passed
```

Frontend:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typegen:api
pnpm --dir apps/web build
```

Results:

- TypeScript check passed.
- OpenAPI TypeScript types regenerated from `http://127.0.0.1:8787/openapi.json`.
- Production build passed.
- Vite still reports the existing large chunk warning for bundled assets.

Local app checks:

```bash
curl -fsS http://127.0.0.1:8787/docs
curl -fsS http://127.0.0.1:5173
```

Both endpoints responded from the already-running local docs-workbench server.

## Current Result

The daily loop is now stronger:

- Search has enough room to scan, filter, rank, highlight, and open results.
- Ask has enough room for sessions, prompt preview, memory, and terminal output.
- Reader restores the current work state per vault.
- Recent and pinned docs are visible without adding backend persistence.
- Reveal is available beside the files users are already touching.
- The backend contract now carries enough search metadata for better navigation
  and future command-palette input.

## Remaining Risks

- Workspace state is browser-local. Switching browsers or clearing local
  storage loses pinned docs, recents, scroll, and UI restore state.
- Search result line jumps are approximate for body matches when there is no
  heading anchor. Heading matches use the stronger `heading_slug` path.
- Ask now has both a drawer and a full page. That is useful during transition,
  but the product may later choose one primary surface.
- Search is still substring-based. Fuzzy ranking, stemming, typo tolerance, and
  persistent indexing are not part of this milestone.
- No committed Playwright smoke test was added in this pass, although the API
  and frontend build checks passed.

## Suggested Follow-Up Topics

1. Command palette
   - use recent files, pinned docs, search results, and compare targets as
     command inputs
   - keep it keyboard-first and lazy-loaded

2. Search relevance v2
   - path/name weighting
   - fuzzy matching
   - exact phrase mode
   - source-specific boosting

3. Search result anchoring
   - line-level anchors in rendered Markdown/text
   - stable body-match scroll targets
   - highlighted active search match in Reader

4. Ask surface cleanup
   - decide whether drawer stays as quick ask or becomes a compact launcher
   - avoid duplicating controls between drawer and page long-term

5. Workspace restore hardening
   - schema version migration
   - stale-path cleanup when files disappear
   - optional reset-workspace action

6. Playwright smoke coverage
   - scan fixture vault
   - open file
   - reveal action is present
   - search result opens Reader
   - compare same-name siblings works
   - reload restores state

## Repo Evidence

- `apps/api/docs_workbench_api/models.py`
- `apps/api/docs_workbench_api/vault.py`
- `apps/api/tests/test_vault.py`
- `apps/web/src/App.tsx`
- `apps/web/src/components/SearchWorkspace.tsx`
- `apps/web/src/components/AskWorkspace.tsx`
- `apps/web/src/components/AIChatProvider.tsx`
- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/components/CompareWorkspace.tsx`
- `apps/web/src/lib/workbench.ts`
- `apps/web/src/lib/api.ts`
- `docs/2-architecture/api-contracts.md`
- `docs/2-architecture/data-models.md`
