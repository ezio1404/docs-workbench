# App.tsx Provider Refactor

Date: 2026-05-16

## Summary

`apps/web/src/App.tsx` was reduced from the original monolithic app shell into
a 52-line composition root. The runtime shell now lives in
`apps/web/src/app/AppShell.tsx`, while the major state domains live in feature
providers under `apps/web/src/features/`.

This finished Steps 1-10 from `ai_docs/refactors/2026-05-16-app-tsx-refactor-plan.md`. Step 11,
TanStack Query for `api.ts`, remains optional and deferred.

## Current File Split

| Area | File | Current role |
|---|---|---|
| App root | `apps/web/src/App.tsx` | Provider tree, compact URL initialization, marks bridge |
| App shell | `apps/web/src/app/AppShell.tsx` | Header, sidebars, page routing, cross-provider orchestration |
| Vault | `apps/web/src/features/vault/VaultProvider.tsx` | Scan lifecycle, vault id, valid paths, watch refresh, file/folder opening flags |
| Reader | `apps/web/src/features/reader/ReaderProvider.tsx` | Active document, reader tabs, recents, pinned docs, focus mode, tree state, right panel |
| Marks | `apps/web/src/features/marks/MarksProvider.tsx` | Annotations, bookmarks, pending selection, mark loading/cache, active mark ids |
| Compare | `apps/web/src/features/compare/CompareProvider.tsx` | Compare mode, limit, selected sources/files, base source, result, running state |
| Search | `apps/web/src/features/search/SearchProvider.tsx` | Query, scoped subject, search results, running state |
| Workspace | `apps/web/src/features/workspace/WorkspaceProvider.tsx` | Active page, current subject, handoff lineage, AI context mode, ask context state |
| Handoffs | `apps/web/src/features/workspace/handoffs.ts` | Subject builders and ask-selection prompt helper |

Current line counts from the source tree:

```text
52    apps/web/src/App.tsx
2320  apps/web/src/app/AppShell.tsx
193   apps/web/src/features/compare/CompareProvider.tsx
88    apps/web/src/features/search/SearchProvider.tsx
148   apps/web/src/features/workspace/WorkspaceProvider.tsx
48    apps/web/src/features/workspace/handoffs.ts
343   apps/web/src/features/marks/MarksProvider.tsx
245   apps/web/src/features/reader/ReaderProvider.tsx
184   apps/web/src/features/vault/VaultProvider.tsx
```

## What Changed

The refactor moved state ownership out of `App.tsx` without changing the
visible workspace model. The app still has Reader, Compare, Search, and Ask
pages; the difference is that their state is now grouped by domain.

`App.tsx` now initializes compact URL state once and mounts the provider stack:

- `ThemeProvider`
- `CommandPaletteProvider`
- `VaultProvider`
- `WorkspaceProvider`
- `ReaderProvider`
- `CompareProvider`
- `SearchProvider`
- `MarksProvider`
- `AppShell`

`AppShell.tsx` is still large because it intentionally remains the integration
surface for scan restore, document reading, workspace persistence, URL sync,
reader scroll/heading sync, compare execution, search execution, mark
create/update/delete, and AI chat context composition.

## Provider Responsibilities

`VaultProvider` owns the scan-facing state that used to fan out through many
top-level setters: path input, ai_docs preference, scan status/result, vault id,
saved paths, opening flags, folder picker state, watch refresh, and changed
file count.

`ReaderProvider` owns reader document state: current document, open tabs,
recent files, pinned docs, focus mode, collapsed tree keys, active heading,
right-panel tab, and the scroll-position ref.

`MarksProvider` owns reader mark state and loading: annotations, bookmarks,
pending text selection, draft comment/message/color, saving flags, errors,
active annotation/bookmark ids, and the active mark cache.

`CompareProvider` owns compare state: result, running flag, mode, limit, target
filename, base source, selected sources, selected files, and sync-scroll.

`SearchProvider` owns search state: query, current scoped subject, results, and
running flag.

`WorkspaceProvider` owns workspace-level state: active page, current subject,
handoff lineage, AI context mode, ask removed paths, and ask prompt prefill.

## Verification

Type verification passed:

```bash
pnpm --filter @docs-workbench/web lint
```

Runtime smoke passed through cached Chromium/CDP:

- Loaded `http://127.0.0.1:5173`.
- Confirmed API docs at `http://127.0.0.1:8787/docs`.
- Scanned `/home/ejanton/personal/projects/docs-workbench/docs`.
- Opened `README.md`.
- Switched to Search and ran a `Markdown` query until ranked matches rendered.
- Switched to Compare and verified the compare workspace rendered.
- Switched to Ask and verified ask context rendered.
- No visible scan, search, compare, restore, or open-file errors appeared.

## Important Constraints Preserved

- The app remains local-first and filesystem-backed.
- Markdown/text remain the text-context formats for reader AI, marks, search,
  and compare.
- View-only formats still avoid mark creation and text-context flows.
- `AppShell` still calls the existing API client functions directly; no server
  cache abstraction was introduced.
- TanStack Query remains deferred to a separate ADR.

## Known Tradeoff

The plan target was to make `App.tsx` small, not to make every shell concern
small in the same pass. `AppShell.tsx` is still large at 2320 lines. That is an
acceptable interim state because it separates composition-root ownership from
workflow orchestration and keeps this refactor behavior-preserving.

The next cleanup should slice `AppShell.tsx` by UI surface or workflow only
after the broader click-through validation is complete.
