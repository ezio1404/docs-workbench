---
title: Compare Dropdown Rerender Highlight Case Study
date: 2026-05-17
status: implemented
tags:
  - docs-workbench
  - case-study
  - compare
  - rerender
  - ux
related:
  - "[[2026-05-16-daily-use-workspace-completion-case-study]]"
  - "[[2026-05-16-reader-highlight-selection-activation-case-study]]"
---

# Compare Dropdown Rerender Highlight Case Study

## Summary

The Compare tab had a state-churn bug: changing a file dropdown could trigger
the compare target name to change, which then caused every selected compare
file dropdown to reconcile again. While the user was interacting with native
dropdowns, that repeated React rerender made the controls feel like they were
moving and could prevent the expected selected or hovered state from visibly
highlighting.

This was not primarily a CSS highlight problem. The highlight failure was a
symptom of the dropdown controls being re-rendered and re-bound while the user
was still choosing an option.

## Product Context

Compare is built around one base folder plus selected sibling folders. The user
expects the folder cards and file selectors to stay still while they choose:

- which sibling folders participate
- which folder is the base
- which file each selected folder contributes
- whether to compare the selected files or snap back to the same filename

The Compare tab is a working surface, not a form wizard. A control changing in
one folder should not cause unrelated folder dropdowns to jump or lose their
visual active state.

## Problem

The visible issue was described as the compare dropdowns constantly changing
and the highlight not showing. The practical behavior was:

- opening or changing one file dropdown could make other dropdowns update
- changing the base folder could reorder the selected folder cards
- native dropdown hover or selected-option highlighting could disappear because
  React had just re-rendered the control tree
- the UI felt unstable even though the selected values were technically stored

The important diagnosis is that the highlight symptom came from rerender churn.
The selected or hovered state was not being allowed to live long enough in the
browser control because the Compare tab kept reconciling state around it.

## Root Cause

The compare state has two different concepts that must not be conflated:

- `compareTargetName`: the same-filename compare target
- `selectedCompareFiles`: the exact file selected per source folder

The manual dropdown path was updating both. When one dropdown changed, the app
also updated `compareTargetName`. That target-name change triggered the compare
file normalization effect in `apps/web/src/app/AppShell.tsx`, which then
recomputed `selectedCompareFiles` across every selected source.

That created a feedback loop:

1. User changes one source file dropdown.
2. `selectedCompareFiles` changes for that source.
3. `compareTargetName` changes from the selected document name.
4. The compare file reconciliation effect runs for all selected sources.
5. Other dropdown values can snap to the target filename or first valid file.
6. `CompareWorkspace` re-renders while the user is still interacting.
7. Native dropdown highlighting or active visual state can be lost.

Base selection had a separate layout problem. Rendering the base source first
meant changing the base folder reordered cards. The selected values were still
valid, but the controls moved visually.

## What Changed

### 1. Manual File Selection No Longer Rewrites The Target Name

`updateCompareFile` now updates only the exact source-to-file mapping and clears
the stale compare result.

The same-filename target remains owned by explicit same-filename flows or by
the effect that detects when all selected compare docs already share one name.
That keeps manual mixed-file selection from forcing every dropdown to chase the
latest selected filename.

Current evidence:

- `apps/web/src/app/AppShell.tsx`
  - `updateCompareFile` sets only `selectedCompareFiles`
  - target-name reconciliation remains separate from direct dropdown updates

### 2. Base Selection No Longer Reorders The Cards

`CompareWorkspace` now renders selected source cards in `selectedSources` order
instead of moving the base source to the first card position.

The base state is still visible through the Base button and border styling, but
the card does not jump to a new column just because it became the base folder.

Current evidence:

- `apps/web/src/components/CompareWorkspace.tsx`
  - `orderedSources` is `selectedSources`
  - base status is rendered as styling, not by reordering the layout

### 3. The Selector Grid Reserves Stable Slots

The selected-folder grid now reserves stable column slots for the normal two or
three folder flow, and allows horizontal overflow when more selected folders are
shown.

This keeps the dropdown cards from expanding and shrinking while folders are
selected or removed.

Current evidence:

- `apps/web/src/components/CompareWorkspace.tsx`
  - `selectionColumnCount`
  - `gridTemplateColumns: repeat(..., minmax(240px, 1fr))`
  - horizontal overflow on the selector row

## Rule For Future Compare Controls

Do not use a manual dropdown change as a global same-filename intent.

Manual file selection should update only that source. Same-filename compare
should be explicit through "Compare same filename" or inferred only after the
selected set already agrees on one filename.

Also avoid using layout order to communicate state. A base folder can be marked
with styling, but the card position should remain stable during interaction.

## Regression Checklist

Use this checklist after compare selection changes:

- open the Compare tab with at least three sibling source folders
- select and deselect compare folders
- change the base folder and confirm cards do not reorder
- open a file dropdown and move through options; the browser highlight should
  not disappear because other state is changing
- choose a different file in one folder and confirm the other dropdowns do not
  immediately snap to that filename
- run "Compare same filename" and confirm that explicit same-filename behavior
  still aligns files across sibling folders

## Verification

Checks run after the fix:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web build
```

The running local services also responded on:

```text
http://127.0.0.1:5173
http://127.0.0.1:8787/docs
```

