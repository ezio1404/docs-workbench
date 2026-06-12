---
title: Workspace Provider Render Loop Case Study
date: 2026-05-21
status: implemented
tags:
  - docs-workbench
  - case-study
  - react
  - workspace-provider
  - render-loop
  - ai-chat
  - rerender
related:
  - "[[2026-05-17-compare-dropdown-rerender-highlight-case-study]]"
  - "../closeouts/2026-05-21-workspace-provider-render-loop-fix.md"
---

# Workspace Provider Render Loop Case Study

## Summary

A dev-only root render counter was added to make rerenders visible in the
browser console. That surfaced an existing React runtime failure:

```text
Maximum update depth exceeded. This can happen when a component calls setState
inside useEffect, but useEffect either doesn't have a dependency array, or one
of the dependencies changes on every render.
```

The stack pointed at:

- `apps/web/src/features/workspace/WorkspaceProvider.tsx`
- `apps/web/src/features/ai/useAiWorkspaceBinding.ts`

The issue was not caused by the console counter. The counter made the feedback
loop easier to see.

## Product Context

The Workspace provider owns cross-surface state for Reader, Compare, Search,
and Ask. Ask also derives its AI context from either the active Reader document
or the current Compare result.

That means Ask needs one legitimate reset path: when the base AI context changes
from one document or compare set to another, removed Ask paths should reset.
That behavior lives in `useAiWorkspaceBinding`.

For the user, the important behavior is that switching workspaces and opening
AI Chat should not destabilize the whole app. A context reset should be a quiet
state cleanup, not a render loop.

## Problem

`useAiWorkspaceBinding` reset the removed Ask paths with this effect:

```tsx
useEffect(() => {
  setAskRemovedPaths([]);
}, [aiBaseIncludedPathKey, aiMode, setAskRemovedPaths]);
```

The dependency list was reasonable only if `setAskRemovedPaths` had a stable
identity and the reducer ignored no-op updates. Neither was true.

The visible browser error was a maximum update-depth failure. The practical
sequence was:

1. `useAiWorkspaceBinding` ran its reset effect.
2. The effect called `setAskRemovedPaths([])`.
3. `WorkspaceProvider` dispatched `askRemovedPaths/changed`.
4. The reducer returned a new workspace state even when the existing value was
   already an empty array.
5. The provider rebuilt the context value.
6. The context action functions were recreated because they were inline inside
   `useMemo`.
7. `setAskRemovedPaths` became a new dependency value.
8. The effect ran again and repeated the cycle.

The repeated update was especially easy to trigger when the app mounted with no
Ask paths removed, because `[]` to `[]` looked like a reset but still produced a
new array and a new state object.

## Root Cause

Two provider-level contracts were missing:

- Context action functions should be stable unless their actual behavior changes.
- Reducers should return the previous state for semantically identical updates.

The hook-level reset was legitimate. The provider made it unsafe by treating an
equivalent empty-array reset as a real state change and by making consumers see
new setter identities after every workspace state update.

## What Changed

### 1. Workspace Actions Are Stable

`WorkspaceProvider` now wraps context action functions in `useCallback`:

- `activatePage`
- `activatePageFromHandoff`
- `resetWorkspaceContext`
- `setAiContextMode`
- `setAskPromptPrefill`
- `setAskRemovedPaths`
- `setCurrentSubject`

This keeps effect dependencies such as `setAskRemovedPaths` from changing only
because unrelated workspace state changed.

### 2. Reducer No-Ops Return Existing State

The reducer now returns `state` for unchanged values:

- same active page activation
- same current subject reference
- same AI context mode
- same removed-path array contents
- same Ask prompt prefill reference
- already-reset workspace context

For `askRemovedPaths`, the reducer uses an ordered string-array equality check
before deciding whether to return a new state object.

### 3. Render Visibility Stayed Dev-Only

`apps/web/src/App.tsx` keeps this dev-only signal:

```tsx
if (import.meta.env.DEV) {
  console.count("[docs-workbench] App root render");
}
```

That gives local debugging visibility without adding production telemetry or UI
surface area.

## Why The Fix Belongs In The Provider

The tempting local fix would be to remove `setAskRemovedPaths` from the
`useAiWorkspaceBinding` dependency list or add a guard in the effect.

That would hide this specific loop, but the weaker provider contract would
remain. Other consumers could still create similar loops by depending on a
provider action function and dispatching an equivalent state update.

The provider owns the state contract, so the provider should guarantee stable
actions and no-op reducer behavior. The hook can then keep the direct expression
of the product rule: reset removed paths when the AI base context changes.

## Regression Checklist

Use this checklist after future workspace provider or Ask context changes:

- Open the app in dev mode and watch `[docs-workbench] App root render`.
- Confirm React does not report `Maximum update depth exceeded`.
- Switch between Reader, Compare, Search, and Ask.
- Open Ask with reader context and compare context.
- Remove an included Ask path, then change the active AI context and confirm the
  removed-path list resets once.
- Avoid putting inline provider action functions into context values unless
  they are intentionally recreated.
- Return the existing reducer state when a dispatched action is semantically a
  no-op.

## Verification

Checks run after the fix:

```bash
pnpm --filter @docs-workbench/web lint
curl -I http://127.0.0.1:5173/
node tools/router-url-compat-cdp-check.cjs
node /tmp/docs-workbench-console-check.cjs
```

Results:

- frontend lint and typecheck passed
- local Vite app returned `200 OK`
- router CDP compatibility passed all eight route cases
- the temporary console probe found no matching `Maximum update depth exceeded`
  events

The Playwright MCP browser launcher was unavailable in this environment, so
runtime verification used the repo's existing Chrome/CDP path.

## Rule For Future Provider Work

If a provider exposes setter-like functions and a consumer uses those functions
inside effect dependencies, the provider must either keep those function
identities stable or document why they intentionally change.

Reducer actions should be idempotent for equal values. This is especially
important for arrays and objects used as UI reset values, where a new reference
can accidentally represent the same user-visible state.
