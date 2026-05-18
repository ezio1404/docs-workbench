# Handoff: App.tsx Refactor Remaining Work

Date: 2026-05-16

## Current State

The planned App.tsx provider split is implemented through Step 10.

`apps/web/src/App.tsx` is now a 52-line provider composition root.
`apps/web/src/app/AppShell.tsx` is the integration shell and still owns the
cross-provider workflows.

Completed providers:

- `apps/web/src/features/vault/VaultProvider.tsx`
- `apps/web/src/features/reader/ReaderProvider.tsx`
- `apps/web/src/features/marks/MarksProvider.tsx`
- `apps/web/src/features/compare/CompareProvider.tsx`
- `apps/web/src/features/search/SearchProvider.tsx`
- `apps/web/src/features/workspace/WorkspaceProvider.tsx`
- `apps/web/src/features/command-palette/CommandPaletteProvider.tsx`
- `apps/web/src/features/theme/ThemeProvider.tsx`

Supporting hooks and helpers:

- `apps/web/src/features/persistence/useWorkspacePersistence.ts`
- `apps/web/src/features/persistence/workspaceStorage.ts`
- `apps/web/src/features/url-state/useUrlSync.ts`
- `apps/web/src/features/vault/useAutoRestoreVault.ts`
- `apps/web/src/features/vault/useVaultFingerprintWatch.ts`
- `apps/web/src/features/workspace/handoffs.ts`

## Verified

The cheapest meaningful verification already passed:

```bash
pnpm --filter @docs-workbench/web lint
```

The browser smoke also passed with cached Chromium/CDP:

- scan docs
- open `README.md`
- run Search for `Markdown`
- switch Compare
- switch Ask
- check for no visible scan/search/compare/restore/open-file errors

## Remaining Work

### 1. Full Persistence Click-Through

Run a manual or scripted reload test that covers:

- open a vault
- open multiple reader tabs
- scroll a reader document
- switch reader side-panel tab
- pin/unpin a document
- switch pages
- configure compare state
- run search
- refresh the browser
- verify active page, active doc, tabs, scroll, pinned docs, search query, and
  compare state restore

This matters because the provider split preserved the old localStorage/URL
restore flow through `AppShell`, but the smoke test did not refresh the page.

### 2. Marks Mutation Test

Use a disposable document or fixture-backed vault and verify:

- select reader text
- create an annotation
- resolve and reopen the annotation
- delete the annotation
- create a bookmark
- change bookmark color/message
- reveal/open the bookmark file
- delete the bookmark
- reload and verify persisted marks rehydrate

The completed smoke intentionally avoided mutation so it did not write `.airead`
sidecar data.

### 3. Compare Workflow Test

Verify both compare paths:

- same-filename compare from an active reader document
- manually selected files/folders compare

Also verify:

- changing compare mode invalidates the previous result
- changing folder limit trims selected sources
- changing sync-scroll persists correctly
- base source stays valid after selection changes
- refreshed page restores compare URL/workspace state

### 4. Search Handoff Test

Verify search state through reader handoffs:

- select text in Reader and hand off to Search
- verify scoped subject appears
- run query
- open a result
- verify heading/line scroll behavior
- refresh and verify query/page state restores

### 5. Ask Context Test

Verify AI context routing:

- Ask from active reader file
- Ask from selected reader text
- Ask from compare result
- remove included paths
- switch Reader, Search, Compare, Ask pages
- verify `reader` versus `compare` context mode stays correct

### 6. Watch Refresh Test

Verify the vault watcher path:

- toggle Watch on
- modify a file on disk in the scanned vault
- wait up to 15 seconds
- verify changed-file count increments
- click refresh changed files
- verify scan refresh preserves saved-path order

### 7. AppShell Follow-Up Split

`AppShell.tsx` is intentionally still large. Do not start by moving random
blocks. Split only after validation, and slice by stable workflow boundaries.

Recommended follow-up order:

1. `app/HeaderBar.tsx` for scan input, saved folders, page tabs, AI trigger,
   and theme button.
2. `app/LeftSourceSidebar.tsx` for sources, tree rendering, status, and error
   display.
3. `app/ReaderSidePanel.tsx` for outline, annotations, bookmarks, and library.
4. `features/reader/useOpenDocument.ts` only if the document open/cache flow can
   be moved without hiding cross-feature effects.
5. `features/compare/useRunCompare.ts` and `features/search/useRunSearch.ts`
   only after the UI split is stable.

## Optional Architecture Decision

Step 11 remains deferred:

- Decide whether to introduce TanStack Query for `apps/web/src/lib/api.ts`
  calls.
- Do not add it just because the provider split is complete.
- Add it only if repeated server cache, stale request, retry, or invalidation
  behavior becomes a real maintenance problem.

## Commands For Next Session

Start from the repo root:

```bash
pnpm --filter @docs-workbench/web lint
```

If the dev server is not already running:

```bash
./docs-workbench-run
```

Useful local URLs:

```text
http://127.0.0.1:5173
http://127.0.0.1:8787/docs
```

## Notes

The workspace currently does not behave like a valid git checkout in this
environment, so `git status` may fail with:

```text
fatal: not a git repository (or any of the parent directories): .git
```

Use file inspection and line counts for handoff verification unless the git
metadata is restored.
