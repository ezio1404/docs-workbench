# Refactor plan: `apps/web/src/App.tsx`

Status: drafted 2026-05-16. Steps 1-10 complete. Step 11 is optional and
deferred until there is a concrete decision to adopt TanStack Query for
`api.ts` calls.

## 1. Problem

`apps/web/src/App.tsx` is ~2,975 lines. One component owns:

- ~55 `useState` calls and 6 `useRef`s.
- 15+ `useEffect` blocks coordinating hydration, URL sync, persistence,
  scroll restoration, compare auto-recompute, annotation reloads, and
  vault fingerprint polling.
- `handleScan` calls `setX` 27+ times in sequence; opening or closing a
  reader tab fans out across four to five disjoint pieces of state.
- Every keystroke in `pathInput`, `query`, or `annotationComment`
  re-renders the entire workspace tree (Reader, Compare, Search, Ask,
  sidebars).
- Cross-feature handoffs (`handoffReaderToAsk`, `handoffReaderToSearch`,
  `startCompareFromReader`) read and write six-plus pieces of unrelated
  state from one closure.

Presentation is already split into `ReaderWorkspace`, `CompareWorkspace`,
`SearchWorkspace`, `AskWorkspace`, and `AIChatProvider`. The orchestration
layer is what we need to refactor.

## 2. Target architecture

Split state by domain, expose each through a provider, drive complex
transitions with `useReducer`, and push side effects into custom hooks.
`App.tsx` becomes a thin composition root.

```
src/
  App.tsx                    # providers + <AppShell />, 52 lines after Step 10
  app/
    AppShell.tsx             # header, sidebar grid, page switch
    WorkspacePages.tsx       # reader/compare/search/ask routing
  features/
    vault/                   # scan lifecycle, vaultId, validPaths, fingerprint
    workspace/               # activePage, currentSubject, handoffs, lineage
    reader/                  # activeDocument, tabs, library, scroll, outline
    marks/                   # annotations + bookmarks
    compare/                 # selection model + result
    search/                  # query, results, scope subject
    ai-context/              # extends existing AIChatProvider
    command-palette/         # keybinding + items composition
    theme/                   # dark mode + persistence
    url-state/               # useUrlSync hook
    persistence/             # workspace snapshot hook
  components/                # already-shared dumb components
  lib/                       # api.ts, workbench.ts, urlState.ts, markdown/
```

## 3. State primitives per domain

| Domain | Primitive | Why |
|---|---|---|
| Vault (scan, fingerprint, validPaths, errors) | `useReducer` + Context | `handleScan` is multi-phase; reducer actions make resets explicit. |
| Reader (active doc, tabs, recents, pinned, scroll, headings, right panel) | `useReducer` + Context | Opening or closing a tab mutates 4-5 fields atomically. |
| Marks (annotations, bookmarks, pendingSelection, saving, errors, active ids) | `useReducer` + Context | 12 related fields with synced resets on doc change. |
| Compare (sources, files, base, limit, mode, target name, result) | `useReducer` + Context | Selection-normalization effects fold cleanly into reducer logic. |
| Search (query, scope, results, isSearching) | `useState` + Context | Only four fields; reducer would be overkill. |
| Workspace (activePage, currentSubject, lastHandoff, aiContextMode) | `useReducer` + Context | Handoffs are a state machine. |
| Theme, command palette, image lightbox | `useState` (small hooks) | Isolated UI state. |
| AI chat workspace memo | Selector over Reader + Compare + Workspace | Compose `aiWorkspace` from providers; pass to existing `AIChatProvider`. |
| Server cache (scan, readDocument, getAnnotations, getBookmarks, searchDocs, compare*) | Optional: TanStack Query (Phase 6) | Replaces 10+ raw `await + setState + try/catch` blocks. Defer; not required for the split. |

### Why providers + reducers and not one giant store

- Co-locates logic with UI (reader code imports from `features/reader/*`).
- Limits re-renders. Typing in the command palette no longer invalidates
  the Reader.
- Keeps testability. Each reducer is a pure function. Each provider is
  independently mountable in tests and Storybook.

If provider fan-out becomes painful later, drop in **Zustand** (single
store, selector subscriptions, no provider tower) or **Jotai** (atoms).
Hold off until after the provider split.

## 4. Side-effect to hook mapping

| Current location in `App.tsx` | New hook |
|---|---|
| dark class toggle | `useTheme()` |
| page -> AI mode | inside `WorkspaceProvider` reducer |
| Cmd or Ctrl-K hotkey | `useCommandPaletteHotkey()` |
| vault fingerprint poll | `useVaultFingerprintWatch(vaultId, enabled)` |
| image lightbox keys | `useImageLightboxKeys(state, setters)` |
| auto-restore last vault | `useAutoRestoreVault()` bridge in `AppShell` until `handleScan` no longer restores reader/workspace state |
| load marks on doc change | `useMarksForDocument(vaultId, path)` inside `MarksProvider` |
| AI/heading sync effects | derive in selectors, no effect needed |
| persist workspace snapshot | `useWorkspacePersistence(vaultId, snapshot)` |
| URL sync | `useUrlSync(state)` |
| reader scroll restore + tab scroll-into-view | `useReaderScroll()` inside `ReaderProvider` |
| compare normalization | reducer + selectors in `CompareProvider` |
| annotation or bookmark focus from URL | `useFocusMarkFromUrl()` |

## 5. Reducer sketches

```ts
// features/reader/readerReducer.ts
type ReaderState = {
  activeDocument: ReadResult | null;
  openTabs: DocumentSummary[];
  recentFiles: string[];
  pinnedDocs: string[];
  scrollByPath: Record<string, number>;
  activeHeadingKey: string | null;
  rightPanelTab: ReaderRightPanelTab;
};

type ReaderAction =
  | { type: "document/opened"; document: ReadResult }
  | { type: "tab/closed"; path: string }
  | { type: "tabs/closedAll" }
  | { type: "pin/toggled"; path: string }
  | { type: "scroll/recorded"; path: string; top: number }
  | { type: "heading/active"; key: string | null }
  | { type: "panel/changed"; tab: ReaderRightPanelTab }
  | { type: "vault/reset" };
```

```ts
// features/compare/compareReducer.ts
type CompareAction =
  | { type: "source/toggled"; source: string }
  | { type: "file/picked"; source: string; path: string }
  | { type: "base/changed"; source: string }
  | { type: "limit/changed"; value: number }
  | { type: "mode/changed"; value: CompareMode }
  | { type: "compare/started" }
  | { type: "compare/succeeded"; result: CompareResult }
  | { type: "compare/failed"; message: string }
  | { type: "result/invalidated" };
```

Async work lives in the provider, not the reducer:

```tsx
function CompareProvider({ children }) {
  const [state, dispatch] = useReducer(compareReducer, initial);
  const vaultId = useVaultId();

  const run = useCallback(async () => {
    dispatch({ type: "compare/started" });
    try {
      const result = await compareSelected(vaultId, /* ... */);
      dispatch({ type: "compare/succeeded", result });
    } catch (e) {
      dispatch({ type: "compare/failed", message: errorMessage(e) });
    }
  }, [vaultId, state.selectedDocs, state.mode, state.syncScroll]);

  return (
    <CompareCtx.Provider value={{ ...state, run, dispatch }}>
      {children}
    </CompareCtx.Provider>
  );
}
```

## 6. Cross-feature handoffs

- `startCompareFromReader` reads Reader, writes Compare + Workspace.
- `handoffReaderToSearch` reads Reader, writes Search + Workspace.
- `handoffReaderToAsk` reads Reader, writes AI + Workspace.

Put them in `features/workspace/handoffs.ts` as functions that take the
relevant providers' dispatches; expose a single `useHandoffs()` hook that
wires them up with `useContext`.

## 7. Migration order

Each step is its own PR. Verify each with `pnpm --filter
@docs-workbench/web lint` (the project script alias for `tsc --noEmit`)
plus a manual click-through.

1. Extract pure components: `CommandPalette`, `FirstRunState`,
   `ReaderTabs`, `SubjectContextBar`, `LineageNotice`,
   `ReaderSectionSummary`, `ReaderLibraryPanel`. **Done.**
2. Extract persistence and URL helpers into hooks
   (`useWorkspacePersistence`, `useUrlSync`, `useAutoRestoreVault`,
   `useVaultFingerprintWatch`). **Done.**
3. `ThemeProvider` + `CommandPaletteProvider` (simplest providers; prove
   the pattern). **Done.**
4. `VaultProvider` + `vaultReducer`. Biggest single payoff; `handleScan`
   collapses from 27 setters to ~5 dispatches. **Done.**
5. `ReaderProvider` + `readerReducer`. **Done.**
6. `MarksProvider` + `marksReducer`. **Done.**
7. `CompareProvider`. **Done.**
8. `SearchProvider`. **Done.**
9. `WorkspaceProvider` + handoffs module. **Done.**
10. Trim `App.tsx` to a composition root. **Done** (`App.tsx` is now 52 lines).
11. Optional, separate ADR: TanStack Query for `api.ts` calls. **Deferred.**

## 8. Open decisions

- Stay on React context + reducers, or adopt Zustand for a
  single-store-with-selectors approach. Current outcome: context + reducers
  shipped through Step 10; reassess only if provider fan-out becomes a real
  maintenance problem.
- Introduce TanStack Query now, defer, or keep raw fetches. Current
  recommendation: still defer to a separate ADR.
- Whether to combine extraction steps 2 and 3 into one PR. Resolved by
  implementation: Steps 2 and 3 are separate code moves, with the latest
  session handoff documenting both.
