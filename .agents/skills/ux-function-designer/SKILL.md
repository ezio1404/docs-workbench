---
name: ux-function-designer
description: Design, review, or implement meaningful user-visible UI and UX where workflow clarity, state handling, accessibility, trust, responsive behavior, browser task-path verification, or visual QA matter. Use for UX passes, function-first UI, documentation readers, editors, search, compare, Ask, connections, navigation, forms, tables, desktop shells, interaction design, and UI implementation. Do not use for backend-only work, data-only changes, parsing logic with no UI impact, or mechanical frontend edits.
---

# UX Function Designer

## Priority

Design the workflow before styling the surface.

Help users complete the task with less ambiguity, fewer mistakes, clearer
state, and better recovery. Use visual polish to support that goal.

## Workflow

1. Inspect the current product surface first: route, component, CSS system,
   data shape, existing states, and nearby conventions.
2. Define the user job: what the user is trying to scan, read, navigate, find,
   compare, edit, save, annotate, ask, or recover.
3. Map functional requirements: inputs, outputs, primary action, secondary
   actions, state transitions, loading, empty, error, disabled, success, and
   recovery.
4. Design the interaction: controls, affordances, active states, feedback,
   keyboard path, responsive layout, and source or evidence surfaces.
5. Apply visual direction only after function is clear. Prefer existing local
   styling. Use `awesome-design-md` only when a brand or reference direction is
   requested or clearly useful.
6. Implement the smallest scoped change that satisfies the user goal.
7. Verify real behavior. For visible UI changes, run browser task-path
   verification unless explicitly blocked. Check desktop and mobile layout,
   primary task completion, loading, empty, error states, and text/control fit.

## Functional UX Gates

Before considering the work done, check:

- The primary user action is obvious.
- The current workspace, document, mode, and save or loading state are visible.
- Empty, loading, error, disabled, and success states are handled.
- Users can recover from mistakes through concrete retry, cancel, undo, reload,
  preserved input, validation feedback, or destructive-action recovery paths.
- Data density matches the task: dense for repeated navigation and review,
  spacious only where reading or comprehension benefits.
- Source, scope, and trust cues are visible when search, compare, annotations,
  connections, or AI-produced answers depend on document context.
- Controls have stable dimensions and clear active or selected states.
- Keyboard-only task completion, focus order, accessible names, semantic form
  labels, contrast, touch targets, async/error status announcements,
  reduced-motion behavior, and lack of keyboard traps are acceptable.
- Responsive layout does not create overlaps, clipped text, or unusable
  controls.
- Decorative elements do not make reading or operation harder.

## Repo-Specific Invariants

- Keep the Reader read-only. Editing belongs in the separate Editor workspace.
- Opening a document should continue to default to Reader unless the user
  explicitly chooses an edit action.
- Preserve resumable workspace state: active page, open tabs, scroll position,
  compare selection, recent files, pins, and relevant URL state.
- Keep Search, Compare, Connections, annotations, and Ask grounded to visible
  local document context.
- Treat view-only formats as view-only and avoid edit affordances for them.
- Keep browser and Electron behavior aligned unless a platform-specific
  capability is explicitly required.
- Prefer a calm, legible, documentation-focused surface over marketing-page
  composition, decorative cards, or novelty motion.

## Reference Use

- Read `references/ux-function-checklist.md` for UX reviews,
  pre-implementation planning, and done checks.
- Read `references/product-ui-patterns.md` for reader, editor, search, compare,
  Ask, navigation, and desktop-shell patterns.
- Use the `awesome-design-md` skill for external visual references when a visual
  direction is requested or useful.
- Use the `local-browser-verification` skill when the user asks for browser
  inspection, screenshots, localhost verification, or visible behavior checks.
