# Bug: Reader Highlight Maximum Update Depth

Date: 2026-05-21
Status: Open for full reader mark-workflow verification
Severity: High

## Observed

The user reported reader highlight, bookmark, and annotation actions failing with
React's `Maximum update depth exceeded` error.

Reported stack:

```text
Maximum update depth exceeded. This can happen when a component calls setState
inside useEffect, but useEffect either doesn't have a dependency array, or one
of the dependencies changes on every render.
overrideMethod @ installHook.js:1
(anonymous) @ WorkspaceProvider.tsx:133
(anonymous) @ useAiWorkspaceBinding.ts:114
```

The user also reported that this is already being fixed. A provider-level fix is
recorded in `ai_docs/closeouts/2026-05-21-workspace-provider-render-loop-fix.md`
and explained in
`ai_docs/case-studies/2026-05-21-workspace-provider-render-loop-case-study.md`.
This bug remains open until the full reader mark-create workflow is verified
after that fix.

## Expected

Selecting text, right-clicking selected text, creating annotations, and creating
bookmarks should not trigger a provider/effect feedback loop. Reader mark
actions can update selection, mark, and workspace context state, but no-op
updates must settle without another render cycle.

## Impact

The affected workflow is the reader's most important mark path:

- drag-select text normally;
- right-click the selected range;
- choose comment, bookmark, search, or ask;
- right-click saved annotation/bookmark marks to reopen their actions.

When the render loop occurs, the reader can appear unable to highlight,
bookmark, or annotate even if the lower-level reader selection handlers are
correct.

## Evidence

- `apps/web/src/features/ai/useAiWorkspaceBinding.ts:113` clears Ask removed
  paths from an effect keyed by `aiBaseIncludedPathKey`, `aiMode`, and
  `setAskRemovedPaths`. That reset is legitimate only when provider setters are
  stable and no-op state updates return the existing state.
- `apps/web/src/features/workspace/WorkspaceProvider.tsx:101` through
  `apps/web/src/features/workspace/WorkspaceProvider.tsx:108` are the reducer
  no-op guards that should prevent unchanged AI context, Ask removed-path, and
  prompt-prefill updates from producing new state.
- `apps/web/src/features/workspace/WorkspaceProvider.tsx:143` through
  `apps/web/src/features/workspace/WorkspaceProvider.tsx:160` expose the
  provider callbacks that effects depend on.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx:319` through
  `apps/web/src/components/reader/ReaderDocumentSurface.tsx:340` own the
  right-click selected-text and saved-mark menu path that surfaced the issue.
- Existing reader-selection UX reference:
  `ai_docs/closeouts/2026-05-21-reader-selection-actions.md`.
- Existing provider fix reference:
  `ai_docs/closeouts/2026-05-21-workspace-provider-render-loop-fix.md`.
- Existing provider case study:
  `ai_docs/case-studies/2026-05-21-workspace-provider-render-loop-case-study.md`.

## Likely Failure Class

This is a provider/effect idempotence bug class, not primarily a reader mark
paint bug. The stack points at an effect that calls a workspace setter and a
provider value that effects consume. If a dependency identity changes every
render, or a reducer returns a fresh state object for a no-op update, the effect
can repeat indefinitely.

The current code has guards in the relevant provider reducer and stable
callbacks in the provider. Keep this reader bug open until the provider fix is
verified against the actual highlight/bookmark/annotation smoke path and a clean
browser console.

## Next Action

Finish and verify the reader mark-create path after the provider fix. The
acceptance check for closing this bug should include:

- normal drag selection remains passive;
- right-click selected text opens the comment/bookmark/search/ask actions;
- creating a new annotation succeeds;
- creating a new bookmark succeeds;
- right-click saved annotation/bookmark marks opens saved-mark actions;
- no `Maximum update depth exceeded` appears in the browser console;
- no effect that calls a provider setter depends on unstable object/array
  identities unless they are reduced to a stable scalar key or memoized value.

Keep `ai_docs/bugs/2026-05-21-reader-route-loader-url-churn.md` scoped to route
loader URL churn. That regression affected similar reader interactions, but the
maximum-depth failure has a different provider/effect root cause.

## Prevention Rule

- Provider setters exposed through context must be stable callbacks.
- Reducers must return the previous state object for semantic no-op updates.
- Effects that call provider setters must depend on stable scalar keys where
  possible.
- Reader mark interaction code should not write workspace or AI context state
  unless the target state actually changes.
- Console-error checks should be part of future smoke for reader
  highlight/bookmark/annotation regressions.
