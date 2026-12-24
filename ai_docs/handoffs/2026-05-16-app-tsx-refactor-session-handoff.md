# Session handoff: App.tsx refactor (2026-05-16)

Picks up the plan in `ai_docs/refactors/2026-05-16-app-tsx-refactor-plan.md`. Steps 1-10 are done.
Step 11 is optional and remains deferred until there is a decision to adopt
TanStack Query for `api.ts`.

## What shipped this session

### Step 1 — extract pure components

- `apps/web/src/App.tsx`: 2,975 -> 2,581 lines (-394).
- 7 new files under `apps/web/src/components/`:
  - `CommandPalette.tsx` (95 lines)
  - `FirstRunState.tsx` (39 lines)
  - `ReaderTabs.tsx` (105 lines, includes focus-mode toggle - see flags)
  - `SubjectContextBar.tsx` (57 lines)
  - `LineageNotice.tsx` (14 lines)
  - `ReaderSectionSummary.tsx` (23 lines)
  - `ReaderLibraryPanel.tsx` (113 lines)
- `apps/web/src/lib/workbench.ts`: added `compactChipText`,
  `compactCount`, `pageLabel` (used by extracted components and
  `App.tsx`).

### Step 2 — extract persistence + URL helpers into hooks

- `apps/web/src/App.tsx`: 2,581 -> 2,383 lines (-198).
- 5 new files under `apps/web/src/features/`:
  - `persistence/workspaceStorage.ts` (147 lines) - moves
    `loadWorkspaceState`, `saveWorkspaceState`,
    `loadLastWorkspaceVault`, `saveLastWorkspaceVault`,
    `clearLastWorkspaceVault`, `restoreCandidateFromPaths`,
    `WORKSPACE_PAGES`, `LAST_WORKSPACE_KEY`, `workspaceStorageKey`,
    `isWorkspacePage`, `isStoredCurrentSubject`, plus
    `StoredWorkspaceState` and `LastWorkspaceVault` types.
  - `persistence/useWorkspacePersistence.ts` (45 lines) - exposes
    `{ scheduleSave, setHydrated }` over `(vaultId, snapshot)`; owns the
    rAF batching, hydrated gate, and on-change save effect.
  - `url-state/useUrlSync.ts` (22 lines) - wraps `compactBrowserUrl` +
    `history.replaceState`; exposes `setReady`.
  - `vault/useAutoRestoreVault.ts` (39 lines) - initial `getValidPaths`
    + auto-scan via `restoreCandidateFromPaths`.
  - `vault/useVaultFingerprintWatch.ts` (65 lines) - 15s poll; reads and
    writes the fingerprint through a passed-in `MutableRefObject` so
    `App.tsx`'s `handleScan` can still seed it.

### Step 3 — add theme + command palette providers

- `apps/web/src/App.tsx`: 2,383 -> 2,378 lines (-5 net).
- 2 new files under `apps/web/src/features/`:
  - `theme/ThemeProvider.tsx` (33 lines) - owns `dark`, `setDark`,
    `toggleTheme`, and the `document.documentElement.classList.toggle`
    side effect.
  - `command-palette/CommandPaletteProvider.tsx` (56 lines) - owns
    `commandPaletteOpen`, `commandQuery`, close/toggle helpers, and the
    Cmd/Ctrl-K hotkey effect.
- `apps/web/src/App.tsx` now exports a provider-wrapped `App` and keeps
  the existing orchestration in an internal `AppShell`.
- `AppShell` still composes `CommandPaletteItem[]`; those commands depend
  on vault, reader, compare, search, and AI state that has not moved yet.

### Step 4 — add vault provider + reducer

- `apps/web/src/App.tsx`: 2,378 -> 2,365 lines (-13 net).
- 1 new file under `apps/web/src/features/vault/`:
  - `VaultProvider.tsx` (184 lines) - owns `pathInput`, `preferAiDocs`,
    `scanStatus`, `scanResult`, `vaultId`, `validPaths`,
    `openingFolderPath`, `openingFilePath`, `pickingFolder`,
    `watchRefresh`, `changedFileCount`, and the vault fingerprint ref.
- `VaultProvider` now runs `useVaultFingerprintWatch` internally and updates
  `changedFileCount` through reducer actions.
- `AppShell` consumes `useVault()` and still owns the mixed scan restore flow:
  workspace restore, reader tabs, compare restore, marks reset, URL restore,
  and search restore stay in `AppShell` until their later providers exist.
- `useAutoRestoreVault` remains mounted in `AppShell` for now because its
  restore callback still calls `handleScan`, which is not vault-only yet.
- Saved-path order preservation moved from `App.tsx` into the vault reducer so
  `loadValidPaths(paths, { preserveOrder })` is the single update path.

### Step 5 — add reader provider + reducer

- `apps/web/src/App.tsx`: 2,365 -> 2,345 lines (-20 net).
- 1 new file under `apps/web/src/features/reader/`:
  - `ReaderProvider.tsx` (245 lines) - owns `activeDocument`,
    `openDocumentTabs`, `recentFiles`, `pinnedDocs`, `readerFocusMode`,
    `closedTreeKeys`, `activeHeadingKey`, `readerRightPanelTab`, and
    `readerScrollByPathRef`.
- `ReaderProvider` exposes semantic actions for document opened, active
  document cleared, tab closed, all tabs closed, reader restored, reader reset,
  recent paths recorded, pin toggled, folder toggled/collapsed, focus mode
  changed, active heading changed, side-panel tab changed, and scroll recorded.
- `AppShell` still performs `readDocument` and owns cross-feature side effects
  when opening a document: current subject, compare seed fields, AI context
  reset, marks reload triggers, and URL/workspace restore.
- URL state is now read once in the exported `App` and passed to both
  `ReaderProvider` and `AppShell`, so the initial right-panel tab stays aligned
  with the compact URL state.

### Step 6 — add marks provider + reducer

- `apps/web/src/App.tsx`: 2,345 -> 2,298 lines (-47 net).
- 1 new file under `apps/web/src/features/marks/`:
  - `MarksProvider.tsx` (343 lines) - owns `annotations`, `bookmarks`,
    `pendingSelection`, `annotationComment`, `bookmarkMessage`,
    `bookmarkColor`, `annotationSaving`, `bookmarkSaving`,
    `annotationError`, `bookmarkError`, `activeAnnotationId`, and
    `activeBookmarkId`, plus the active mark cache.
- The old `App.tsx` mark-loading effect moved into `MarksProvider`. It is
  still keyed by active document path/renderer and `vaultId`, skips view-only
  documents, and loads annotations/bookmarks in parallel.
- `AppShell` still owns create/update/delete API calls for annotations and
  bookmarks because those handlers still coordinate reader scrolling, side
  panel selection, and active document context. State changes from those calls
  now route through `useMarks()` actions instead of local mark setters.
- Scan reset, text-selection capture, annotation save, bookmark save, and
  side-panel cancel flows now use provider actions (`resetMarks`,
  `startPendingSelection`, `markAnnotationSaved`, `markBookmarkSaved`,
  `cancelPendingSelection`).

### Step 7 — add compare provider + reducer

- 1 new file under `apps/web/src/features/compare/`:
  - `CompareProvider.tsx` (193 lines) - owns `compareResult`,
    `isComparing`, `compareLimit`, `compareMode`, `compareTargetName`,
    `baseCompareSource`, `selectedCompareSources`, `selectedCompareFiles`,
    and `syncScroll`.
- Compare result/status updates now route through provider actions such as
  `resetCompare`, `restoreCompare`, `markCompareSucceeded`,
  `updateCompareLimit`, and `updateCompareMode`.
- `AppShell` still derives `compareSources`, `selectedCompareDocs`, and
  `compareStatus` from the scanned document set because those selectors depend
  on vault documents and reader context.

### Step 8 — add search provider

- 1 new file under `apps/web/src/features/search/`:
  - `SearchProvider.tsx` (88 lines) - owns `query`, `searchScopeSubject`,
    `searchResults`, and `isSearching`.
- Scan reset and search UI actions now use `resetSearch`, `setQuery`,
  `setSearchResults`, `setSearchScopeSubject`, and `clearSearchScope`.

### Step 9 — add workspace provider + handoffs helper

- 2 new files under `apps/web/src/features/workspace/`:
  - `WorkspaceProvider.tsx` (148 lines) - owns `activePage`,
    `currentSubject`, `lastHandoff`, `aiContextMode`, `askRemovedPaths`, and
    `askPromptPrefill`.
  - `handoffs.ts` (48 lines) - moves `subjectFromDocument`,
    `subjectFromSelection`, and `askSelectionPrompt` out of the app shell.
- Page activation, reader/search/compare/ask handoff lineage, AI context mode,
  and ask-context resets now route through `useWorkspace()`.

### Step 10 — trim `App.tsx` to composition root

- `apps/web/src/App.tsx`: 2,298 -> 52 lines.
- 1 new file under `apps/web/src/app/`:
  - `AppShell.tsx` (2,320 lines) - holds the current header, page routing,
    reader/compare/search/ask shell UI, and cross-provider orchestration.
- `App.tsx` now contains only the provider tree, URL-state initialization, and
  the small bridge that gives `MarksProvider` access to the current reader
  document and vault id.
- This completes the planned composition-root split. `AppShell.tsx` is still
  large by design for this step; further slicing should be done as separate
  follow-up work, not mixed into this provider migration.

`pnpm --filter @docs-workbench/web lint` (= `tsc --noEmit`) passes after
Steps 1-10.

### Subtle semantic change worth knowing

`useWorkspacePersistence` captures `readerScrollByPath` at *render time*
inside `App.tsx`'s `useMemo`. The original `persistWorkspaceSnapshot`
read `readerScrollByPathRef.current` at *effect run* time. In the
microsecond window between render commit and effect execution the ref
can mutate (via `handleReaderScroll`'s scroll handler). The original
would have picked that up in the auto-save path; the new one does not.

In practice this is benign because `handleReaderScroll` synchronously
calls `scheduleWorkspaceSave(nextScroll)` on every scroll, persisting
the new scroll via the rAF path regardless. A short comment in
`App.tsx` next to `readerScrollByPath: readerScrollByPathRef.current`
calls this out.

## Open flags (still unresolved)

### F1. Possible silent overwrites of in-progress UI edits (Step 1 carry-over)

While extracting in Step 1, the user added a focus-mode feature inline
(`readerFocusMode` state, `Maximize2`/`Minimize2` icons, layout that
hides side panels). The deletion script removed the inline `ReaderTabs`
body verbatim and replaced it with an import to the new file. The
toggle button was reconstructed at
`apps/web/src/components/ReaderTabs.tsx:76-91` with guessed copy
("Focus" / "Exit focus"), guessed icon-only-vs-labeled shape, and
guessed placement. The user should sanity-check the UI matches their
intent.

The same deletion path was applied to six other extracted components.
The repo is not a git checkout in this workspace, so there is no diff
to verify whether the user had other pending edits inside:
`CommandPalette`, `FirstRunState`, `SubjectContextBar`,
`LineageNotice`, `ReaderSectionSummary`, `ReaderLibraryPanel`. The next
session should ask the user explicitly before assuming parity.

### F2. Broader browser click-through still open

CLAUDE.md requires a dev-server check for UI changes. The Step 3 path was
browser-smoked with cached Chromium + CDP because the MCP browser runtime was
missing `chrome-for-testing`. Verified results:

- HTTP checks passed for `http://127.0.0.1:5173` and
  `http://127.0.0.1:8787/docs`.
- The page rendered `Docs Workbench`.
- The header theme button toggled the `dark` class.
- Ctrl-K opened the command palette.
- The command-palette theme command closed the palette and toggled the `dark`
  class back.
- Step 4 scan smoke also passed with cached Chromium + CDP:
  set the scan input to `/home/ejanton/personal/projects/docs-workbench/ai_docs`,
  clicked Scan, and verified `Status: loaded`, root visibility, saved-folder
  visibility, and no visible scan error.
- Step 5 reader smoke passed with cached Chromium + CDP:
  scanned `/home/ejanton/personal/projects/docs-workbench/docs`, opened
  `README.md` and `1-product/acceptance-criteria.md` as two tabs, activated
  focus mode, closed one tab down to one, closed all tabs down to zero, verified
  side columns returned, and verified the pin button changed from
  `Pin document` to `Unpin document`.
- Step 6 marks smoke passed with cached Chromium + CDP:
  scanned `/home/ejanton/personal/projects/docs-workbench/docs`, opened
  `README.md`, switched to the Annotations and Bookmarks side-panel tabs,
  verified both panels rendered headings for the active document, and verified
  no visible mark-load error appeared. The smoke intentionally avoided
  create/update/delete flows so it did not mutate `.airead` sidecar data.
- Final Step 7-10 smoke passed with cached Chromium + CDP:
  scanned `/home/ejanton/personal/projects/docs-workbench/docs`, opened
  `README.md`, switched to Search, ran a `Markdown` query and waited for ranked
  matches, switched to Compare and verified the compare workspace rendered,
  switched to Ask and verified ask context rendered, with no visible scan,
  search, compare, restore, or open-file errors.

The broader Step 1/2/4/5/6/7/8/9/10 click-through is still open. Step 2 alters
localStorage save timing (rAF + hook-owned hydrated gate) and URL
`replaceState` timing. Step 4 moved vault state, but the smoke did not fully
cover restore/watch behavior. Step 5 moved reader state, but it still needs a
full persisted restore click-through. Step 6 moved mark state, but it still
needs a create/update/delete click-through on a disposable document or
fixture-backed vault because the smoke did not mutate sidecar data. Steps 7-10
were smoke-tested through search/compare/ask routing, but still need a
state-persistence click-through after reload. Start with:

```bash
pnpm --filter @docs-workbench/web dev
```

Verify:

- Reader: switch tabs, close active and inactive tabs, pin/unpin a document,
  collapse folders, refresh, and verify tabs, active doc, scroll position,
  focus mode reset, recent files, pinned docs, and side-panel tab restore.
- Command palette: command search still filters commands; running a filtered
  command closes the palette and clears the query.
- Theme: restored workspace state can still set the theme after a saved-vault
  reload.
- Workspace persistence: open a vault, open a few tabs, scroll, switch
  pages, refresh -> tabs, active doc, scroll position, page, theme, and
  compare selection survive reload.
- URL sync: switching reader/compare/search/ask and changing reader
  panel updates the URL; pasting the URL into a fresh tab restores the
  same state.
- Vault auto-restore: with a saved last vault, fresh page load auto-scans
  and restores.
- Watch refresh: toggle watch on; modify a file in the vault on disk;
  within 15s the changed-file count should update.
- Marks: select reader text, verify an unsaved highlight clears on outside
  click/Escape, create an annotation, resolve/reopen/delete it; create a
  bookmark, change color/message, reveal/open/delete it; scroll the reader,
  switch files, reload, and verify persisted marks rehydrate and stay visible
  for the active document.
- Compare: select folders/files, run same-filename and selected-file compares,
  change mode/limit/sync-scroll, refresh, and verify compare state restores.
- Search: scope from reader selection, run a query, open a result, refresh, and
  verify query/page state restores.
- Ask: hand off from reader selection and compare result, remove included paths,
  then switch pages and verify context mode remains correct.

## Resolved diagnostic

The pre-existing unused local in `handleCompareSameFilename`
(`const targetName = ...`) was removed during the Step 3 cleanup. This was
behavior-neutral because the value was not read.

## Remaining optional step

Step 11 remains optional and deferred:

- Optional, separate ADR: TanStack Query for `api.ts` calls.
- Current recommendation stays unchanged: defer this until there is a concrete
  server-cache pain point after the provider split.

## Steps 7-11 status

7. `CompareProvider`. **Done.**
8. `SearchProvider`. **Done.**
9. `WorkspaceProvider` + handoffs module. **Done.**
10. Trim `App.tsx` to a composition root (~80 lines target). **Done**
    (`App.tsx` is now 52 lines).
11. Optional, separate ADR: TanStack Query for `api.ts` calls. **Deferred.**

## Open decisions still pending (from the plan)

- Stay on context + reducers, or adopt Zustand. Current outcome: context +
  reducers shipped through Step 10; reassess only if provider fan-out becomes a
  real maintenance problem.
- TanStack Query for `api.ts`: still defer to a separate ADR.

## Pointers

- Plan: `ai_docs/refactors/2026-05-16-app-tsx-refactor-plan.md`
- App entry: `apps/web/src/App.tsx`
- App shell: `apps/web/src/app/AppShell.tsx`
- New feature folders:
  `apps/web/src/features/{command-palette,compare,marks,persistence,reader,search,theme,url-state,vault,workspace}/`
- Workbench helpers: `apps/web/src/lib/workbench.ts`
- API client: `apps/web/src/lib/api.ts`
- URL state codec: `apps/web/src/lib/urlState.ts`
