# Closeout — File switch re-renders only what changed (render-scope pass)

Date: 2026-10-19
Branch: `feat/zustand-unified-renderer`
Plan: `ai_docs/_ONGOING/zustand-unified-renderer/README.md`
Owner direction (2026-10-19): "only what changed" re-renders on a file switch.

## Finding

New probe `tools/reader-render-scope-cdp.cjs` (DevTools-hook fiber walk plus
DOM MutationObserver). The page was **not** redrawn as a whole: the tree,
header and source column were already isolated. But one click made ~10 React
commits, and every app-level commit re-rendered the whole reader area
(`ReaderPage` 11×, toolbar/status bar/pagination 5.5×, right panel 4× per
click). Causes:

| Cause | Where |
|---|---|
| Shell subscribed to the full router location (only needed `pathname`) | `AppProviders.tsx` `WorkspaceChrome`, `useWorkspaceRouting`, `useRouteUrlWriteGuard` |
| URL sync subscribed to router search just to compare before writing | `useReaderUrlOwnership` (in `ReaderRoute` → re-rendered `ReaderPage`) |
| Router devtools rebuilt ~280 DOM nodes per commit (dev) | `AppProviders.tsx` |
| Auxiliary open state committed a rAF after the document (second full pass) | `useReaderLifecycle.applyOpenedDocument` |
| `subject/changed` compared by identity; openers rebuild equal objects | `WorkspaceProvider` reducer |
| Active heading lived in `ReaderProvider` state, so each heading change (2–3 per switch, one per section while scrolling) re-rendered the shell, and the AI binding copied it into the subject (a second shell commit) | `ReaderProvider`, `useAiWorkspaceBinding` |

## What changed

- Location subscriptions use `select` (pathname / a boolean). `AppShell` is `memo`.
- `useReaderUrlOwnership` reads `router.state.location.search` at write time,
  and runs in a render-nothing `ReaderUrlSync` child of `ReaderRoute`.
- Router devtools: opt-in via `VITE_ROUTER_DEVTOOLS=1`.
- Auxiliary open state is batched with the document commit (no rAF).
- `subject/changed` compares by value.
- **New `features/reader/readerHeadingStore.ts`** (Zustand): the active heading.
  `setActiveHeadingKey` keeps its signature, so the writers are unchanged.
  `Outline`, `ReaderSectionSummary` and `ReaderUrlSync` subscribe to it. The
  heading → subject copy runs from a store subscription, debounced 400 ms, and
  AI `currentSection` reads the subject.
- `ReaderTabs`: each tab is a memoized `ReaderTab`.
- `useReaderScroll`: the reader spy no longer clears the heading when headings
  exist but none are rendered (Editor mode). It raced the CodeMirror spy and,
  with the new timing, left the outline/URL heading empty.

## Verification (dev, headless Chromium, repo `ai_docs`)

- Render scope (Editor mode, warm same-source click): renders/click
  **324 → 139–174**; `ReaderPage` 11× → ~2×; the click's commits end at
  **+59–73 ms (was +205 ms)**. A heading change now renders only
  `ReaderUrlSync`, `ReaderSectionSummary` and `Outline`.
- Feel test, same session, interleaved, quiet machine (load ≈ 1–2), HEAD
  `693f72b` vs this change, medians: first open **338–376 → 183–206 ms**,
  re-open **245–260 → 145 ms**, tab switch **218–220 → 101–104 ms**.
- Stress tool, Editor mode: **all 8 scenarios pass** (worst frame gap
  102–201 ms; before, all exceeded 250 ms). No stale overwrites, nothing pending.
- Behaviour, Editor and Preview: heading key, URL `&h=`, outline highlight and
  "Current section" agree after open, scroll and outline click; the subject
  picks up the heading after the debounce.
- `pnpm run lint` (line gate + `tsc`) passes; `vite build` passes.

## Not done / next

- Two app commits still reach the whole reader area: the `EditorProvider`
  commit right after open (`openEditorTab` in `EditableDocumentBody`'s effect),
  and the deferred subject sync (+~440 ms, after content settles). Both come
  from the shell controller subscribing to whole contexts. Next: the controller
  stops subscribing to editor/workspace, or pass-through props are memoized.
- Layout shift is still high on fast bursts (body teardown, `swaps` column) →
  fast-path step 4 (keep the previous doc visible).
- Prod not re-measured for this pass.
