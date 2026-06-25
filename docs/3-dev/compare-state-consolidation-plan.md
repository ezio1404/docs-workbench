# Compare Tab — Selection State Consolidation Plan

Date: 2026-05-18
Owner: TBD
Status: Proposed

## Problem

The Compare tab's folder/file selection causes user-visible bugs. Selection
state is derived from too many parallel sources (active reader doc, scan
results, restored URL/storage state, target name, user clicks) and pushed into
three pieces of state (`selectedCompareSources`, `selectedCompareFiles`,
`baseCompareSource`) through four `useEffect`s, three imperative handlers, and
one reducer. Invariants are split across these layers and overlap.

## Concrete bugs (with line refs)

1. **Empty selection auto-refills**
   `apps/web/src/app/AppShell.tsx:792-797` — if the user un-toggles their last
   folder, the effect refills sources from `availableSources`. Chips flicker
   un-tick → re-tick.

2. **`compareTargetName` goes stale when filenames differ**
   `apps/web/src/app/AppShell.tsx:823-830` — only syncs when
   `selectedNames.size === 1`. Picking a file with a different name freezes
   the target name at the old value; "Compare same filename" then uses the
   stale name and readiness shows "Filenames differ".

3. **Lowering the limit silently drops the base folder**
   `apps/web/src/features/compare/CompareProvider.tsx:128-144` +
   `apps/web/src/app/AppShell.tsx:800-806` — reducer slices sources to
   `[0, limit)`. If base was past the cut, the base-auto-effect re-picks a
   new base with no warning.

4. **Effects race on every selection change**
   `apps/web/src/app/AppShell.tsx:773-798`, `800-806`, `808-821`, `823-830`
   — four effects key on overlapping state and re-fire each other. Each
   render of the cascade is a transient selection state, producing flicker.

5. **Limit input destroys selection mid-edit**
   `apps/web/src/components/CompareWorkspace.tsx:398` and `:589` —
   `Number(event.target.value) || 2` clamps to 2 on empty/zero input,
   slicing the selection while the user is still typing.

6. **Toggling off the base chip silently re-bases**
   `apps/web/src/app/AppShell.tsx:1293-1304` + `:800-806` —
   `toggleCompareSource` doesn't touch `baseCompareSource`; the auto-effect
   picks a new base without UI feedback.

## Smaller issues

7. `selectedCompareFiles` keeps stale entries for one render after a source
   is removed (`toggleCompareSource` updates only sources; pruning happens
   in the following render via Effect at `:808-821`).
8. Restored state from URL/storage doesn't validate that `baseCompareSource`
   is inside `selectedCompareSources` before commit
   (`apps/web/src/app/AppShell.tsx:1041`). One stale frame ships before the
   auto-effect fixes it.
9. Adding a source whose folder lacks a file matching `compareTargetName`
   defaults to `documents[0]` (different name). Readiness reports
   "Filenames differ" without naming the mismatched folder.
10. Reducer `equalStringArrays` early-exit
    (`apps/web/src/features/compare/CompareProvider.tsx:65-67`) returns the
    previous state object for same-content updates. Generally good, but
    callers expecting a re-render won't get one.

## Root cause

Selection state is a derived view but is stored as primary state. Effects
re-derive it after the fact, and each effect owns part of the invariant.
There is no single authoritative reducer action for "user picked a base" or
"user toggled a folder" that maintains all invariants atomically.

## Plan

### Phase 1 — quick fixes (small PR)

Target the user-visible bugs without changing shape:

- Bug 1: only auto-refill `selectedCompareSources` when the *current* set is
  invalid (sources removed by scan), not when the user emptied it on purpose.
  Track a `userClearedSelection` ref or use a sentinel action.
- Bug 2: update `compareTargetName` to the user's most recent file pick
  even when names differ — or surface the mismatch explicitly in the
  readiness label rather than relying on a stale name.
- Bug 3: when the limit shrinks, keep the base if it's still in the kept
  slice; if dropped, ask the user instead of silently re-basing.
- Bug 5: switch the limit input to commit on blur / Enter, not on every
  keystroke. Or store the raw string locally and only commit when valid.
- Bug 6: clicking the base chip should either be a no-op or prompt to
  re-base; do not silently strip + re-base in one click.

### Phase 2 — reducer consolidation (bigger, needs ADR)

Move all selection invariants into the reducer in
`apps/web/src/features/compare/CompareProvider.tsx`. Replace the four
`useEffect`s in `AppShell.tsx` with reducer actions and pure `useMemo`
derivations:

- New actions: `selection/sourceToggled`, `selection/baseChosen`,
  `selection/fileChosen`, `selection/limitChanged`,
  `selection/targetNameChanged`, `selection/scanRefreshed`,
  `selection/restored`.
- Each action maintains all invariants in one place: base ∈ sources,
  files ⊆ sources, all files match target name (or target name is "mixed"),
  selection ⊆ limit.
- Derive `selectedCompareDocs` and `compareTargetName` purely from primary
  state with `useMemo` — do not store derived data.
- The reducer becomes the single source of truth; `AppShell.tsx` just
  dispatches.

This is a bigger change. Per `.agents/rules/cpo-cto/RULE.md`, write an ADR
under `docs/2-architecture/adr/` before implementing.

## Acceptance

- Toggling a chip off and leaving it off survives a re-render.
- Picking a file with a different name updates target-name or shows a clear
  mismatch label naming the offending folder.
- Lowering the limit does not silently change the base.
- Editing the limit input does not slice the selection until commit.
- No effect-cascade flicker visible when toggling a single chip.

## Out of scope

- The diff/headings/tables render modes.
- Sync-scroll behavior.
- Backend pairing logic in `apps/api/`.
