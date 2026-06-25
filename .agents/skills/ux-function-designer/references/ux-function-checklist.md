# UX Function Checklist

Use this checklist for UI reviews, planning passes, and implementation done
checks. Keep the answer grounded in the current route, component, data model,
and existing design conventions.

## User Job

- Identify the user's concrete task: scan, read, navigate, find, compare, edit,
  save, annotate, ask, trust, or recover.
- Name the primary decision or action the screen supports.
- Confirm the primary action is visible, enabled only when valid, and clearly
  separated from destructive or secondary actions.
- Remove copy or decoration that competes with the actual task.

## Product Invariants

- Confirm the Reader stays read-only and edit actions enter the Editor
  explicitly.
- Confirm view-only formats never expose editing controls.
- Preserve relevant tabs, scroll position, selection, query, compare, and URL
  state.
- Keep document source, workspace scope, and active mode visible.

## State Model

- Cover loading, empty, partial, populated, saving, saved, success, disabled,
  warning, conflict, and error states where relevant.
- Preserve user input across validation failures and retryable errors.
- Show what changed after an action completes.
- Avoid hidden state that requires checking local storage, logs, JSON, or code
  to understand the UI.

## Recovery

- Provide concrete retry, cancel, undo, reload, edit, or manual correction
  paths.
- Confirm destructive actions use explicit confirmation and explain what will
  be lost.
- Make validation errors field-specific when possible.
- Keep failed async actions recoverable without a full app restart.

## Accessibility

- Ensure keyboard-only users can complete the primary task.
- Use semantic controls and form labels before custom interaction code.
- Keep focus order aligned with visual order.
- Provide visible focus states and useful accessible names.
- Check contrast, touch target size, reduced-motion behavior, and status
  announcements for async work.
- Avoid keyboard traps in modals, drawers, menus, panels, and editor surfaces.

## Responsive Fit

- Check desktop and mobile layouts for overlap, clipped text, unusable controls,
  and unintended horizontal scrolling.
- Use stable dimensions for toolbars, tabs, counters, grids, and split panes.
- Keep dense navigation scannable on desktop while providing a usable narrow
  viewport fallback.
- Do not solve fit problems by scaling text with viewport width.

## Verification

- Run the cheapest relevant static, type, test, or build checks first.
- For visible UI changes, verify the real task path in a browser unless
  explicitly blocked.
- Check the primary path plus at least one non-happy state when practical.
- Check browser and Electron behavior when the change touches shared shell code.
- Report browser-tooling failure separately from app behavior.
