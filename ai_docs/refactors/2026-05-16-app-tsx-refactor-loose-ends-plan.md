# Plan: close App.tsx refactor loose ends

Date: 2026-05-16. Companion to
`ai_docs/handoffs/2026-05-16-app-tsx-refactor-session-handoff.md` and
`ai_docs/refactors/2026-05-16-app-tsx-refactor-plan.md`. Scope: clear the three open items
(F1, F2, pre-existing diagnostic) before starting Step 3. No new
feature work.

## Why these items first

Step 3 (`ThemeProvider` + `CommandPaletteProvider`) is a small, low-risk
provider extraction. Doing it on top of unverified Step 1/2 changes
risks compounding silent behavior drift. Verifying the existing
extractions and clearing the noise lets the next provider land on a
known-good baseline.

## Item 1 - F1: focus-mode toggle UI parity

### What is uncertain

`apps/web/src/components/ReaderTabs.tsx:76-91` reconstructs a focus-mode
toggle that the user had added inline during Step 1. The deletion
script removed the inline `ReaderTabs` body verbatim, so the
reconstruction was a guess:

- copy: "Focus" / "Exit focus"
- icon: `Maximize2` / `Minimize2` (icon plus label)
- placement: between the tab list and the close-all button
- styling: `border-primary` accent when active

The user has the ground truth (their original inline version). The six
other components extracted in Step 1 (`CommandPalette`, `FirstRunState`,
`SubjectContextBar`, `LineageNotice`, `ReaderSectionSummary`,
`ReaderLibraryPanel`) also went through the same blind-extraction path
and were never diff-verified.

### Plan

1. Ask the user to confirm the focus-mode toggle UI: copy, icon shape
   (icon-only vs icon+label), placement, and styling. Capture answers
   inline in this doc so the change is auditable.
2. If the user's intent differs, edit `ReaderTabs.tsx` only. Do not
   touch the surrounding `App.tsx` wiring (`readerFocusMode` state,
   layout effects) - those are already in place.
3. Ask the user to skim the other six extracted components for any
   inline edits they remember adding pre-extraction. If they cannot
   recall, browser smoke (Item 2) is the safety net.

### Verification

- `pnpm --filter @docs-workbench/web lint`.
- Visual: dev server, open a reader doc, click focus toggle, confirm
  layout collapses to centered ~max-w-5xl and side panels hide; click
  again to exit.

### Risk

Low. Only `ReaderTabs.tsx` is touched, and the layout effects in
`App.tsx` are already wired against the existing prop shape.

## Item 2 - F2: dev-server smoke test

### Why now

CLAUDE.md mandates a dev-server check for UI changes. Step 2 changed
localStorage save timing (rAF + hook-owned hydrated gate) and URL
`replaceState` timing; `tsc` will not surface a regression there. Step
1 also lacks a smoke. One smoke pass covers both steps.

### Plan

1. User runs `pnpm --filter @docs-workbench/web dev` and walks through
   the checklist below. (An agent cannot click in a browser; HTTP
   probes only confirm the server is up.)
2. Each row maps to an extracted hook or component so a failure
   pinpoints the source.
3. Any failure feeds into a follow-up patch before Step 3.

### Smoke checklist

| Area | Action | Expected | Owning module |
|---|---|---|---|
| App boot | Load `/` cold | Last vault auto-restores, scan completes | `useAutoRestoreVault` |
| Reader tabs | Open 2-3 docs, click between tabs | Active doc switches, tab strip scrolls active into view | `ReaderTabs`, `App.tsx` scroll effect |
| Focus mode | Toggle focus on/off | Side panels hide/show, main column re-centers | `ReaderTabs`, layout effect |
| Scroll persistence | Scroll a doc, switch tab, switch back | Scroll position restored | `useWorkspacePersistence` rAF path |
| Workspace persistence | Reload page | Open tabs, active doc, page, compare selection, dark mode all restored | `useWorkspacePersistence` auto-save + `loadWorkspaceState` |
| URL sync | Switch reader/compare/search/ask; change reader panel | URL updates without page reload | `useUrlSync` |
| URL restore | Copy URL into a fresh tab | Same state restored | `readCompactUrlState` + `handleScan` URL hydration |
| Cmd/Ctrl-K | Press Cmd-K (or Ctrl-K) | Command palette opens; press again to close | `CommandPalette`, hotkey effect |
| Watch refresh | Toggle watch on, modify a vault file on disk | Within ~15s "changed files" count updates | `useVaultFingerprintWatch` |
| Compare | Open compare, select 2 files, run compare | Results render; URL reflects selection | URL sync + `selectedCompareDocs` memo |
| Search | Run a query | Results render; URL reflects query | URL sync |
| Image lightbox | Click an image, press +/- and Esc | Zoom and dismiss work | `useEffect` for lightbox keys (still inline in `App.tsx`) |
| Theme | Toggle dark mode | `<html class="dark">` toggles; persists across reload | inline `useEffect` + workspace snapshot |

### Verification

Each row passes or a defect is logged with the row name and a one-line
repro. Defects are bucketed by owning module to drive the next patch.

### Risk

Low. Read-only verification.

## Item 3 - pre-existing `targetName` unused warning

### What is the warning

`apps/web/src/App.tsx:1234` declares
`const targetName = compareTargetName || activeDocument?.name || selectedCompareDocs[0]?.name || "";`
inside `handleCompareSameFilename`. The variable is computed but never
referenced; the rest of the function picks `basePath` independently and
returns `result.name` from the API.

The handoff doc lists it as pre-existing, not introduced by Step 1 or
2. It surfaces in the TypeScript output (`noUnusedLocals` family) and
adds noise to every lint run.

### Options

| Option | Pros | Cons | Recommended |
|---|---|---|---|
| Delete the line | One-line fix; warning gone | Quietly drops a value the original author may have intended as a TODO | Yes - the original `handleCompareSameFilename` semantics use `result.name` from the server response (line 1254). `targetName` was never consumed. |
| Wire `targetName` into the request as a hint | Preserves apparent author intent | Speculative; `compareSiblings` does not accept a name hint today | No |
| Suppress with `// eslint-disable-next-line` or `void targetName` | Quick | Leaves dead code | No |

### Plan

1. Delete the `targetName` line.
2. Run `pnpm --filter @docs-workbench/web lint` to confirm the warning
   is gone and nothing else regresses.
3. Note the change in the next session-handoff entry so it does not get
   confused with refactor scope.

### Verification

- `pnpm --filter @docs-workbench/web lint` is clean of the warning.
- Item 2 smoke row "Compare" still passes (handler unchanged
  functionally).

### Risk

Very low. Dead code.

## Sequencing

Items are independent; recommended order:

1. Item 3 (mechanical, ~1 minute) - lands a clean lint baseline.
2. Item 1 (user-clarification, then small edit) - so the UI is correct
   before the smoke.
3. Item 2 (smoke checklist) - validates both prior steps and Items 1
   and 3 in one pass.

After all three pass, the handoff doc gets one closing entry and Step 3
of the refactor plan starts on a verified baseline.

## Out of scope

- Step 3 (`ThemeProvider` + `CommandPaletteProvider`) and beyond.
- Any change to `apps/web/src/App.tsx` beyond Item 3's one-line delete.
- New tests, ADRs, or documentation outside the existing
  `docs/3-dev/refactor-app-tsx*.md` set.
