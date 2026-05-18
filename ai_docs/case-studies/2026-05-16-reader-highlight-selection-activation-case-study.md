---
title: Reader Highlight Selection Activation Case Study
date: 2026-05-16
status: implemented
tags:
  - docs-workbench
  - case-study
  - reader
  - annotations
  - bookmarks
  - obsidian
related:
  - "[[2026-05-15-reader-highlight-readability-case-study]]"
  - "[[obsidian-vs-docusaurus-format]]"
---

# Reader Highlight Selection Activation Case Study

## Summary

The reader highlight workflow now keeps drag-selected text stable, handles
Obsidian Markdown links without stealing selection clicks, and activates saved
annotation or bookmark cards in the right panel with one click.

This note is a follow-on to [[2026-05-15-reader-highlight-readability-case-study]].
The earlier pass fixed highlight readability. This pass fixed interaction
regressions around selection persistence, Obsidian rendered content, saved mark
colors, and side-panel card scrolling.

## Product Context

docs-workbench uses highlights as working-state UI, not just decoration. A user
can select text in the reader, create an annotation or bookmark, and later click
the saved highlighted text to reopen the matching right-column card.

That workflow has to feel immediate because it connects three surfaces:

- the rendered Markdown or text body
- the inline annotation or bookmark mark
- the right-side Annotations or Bookmarks panel

Obsidian Markdown makes the path more fragile because wikilinks and embeds are
rewritten before Markdown rendering. A drag selection near a `[[wikilink]]` can
be followed by a click event on the rendered link unless the reader treats the
selection as higher priority than navigation.

## Problems

### Drag Selection Was Not Durable Enough

When the user drag-selected text, the browser selection could be captured and
then cleared or repainted before a durable reader selection existed. The visual
result was janky: the selected range looked like it disappeared.

### Temporary Selection Could Persist Too Long

After the durable pending-selection fix, an unsaved highlight could remain even
after the user clicked somewhere else. That made a temporary selection feel like
a saved annotation/bookmark, even though the user had not clicked Comment,
Bookmark, Search, or Ask.

### Obsidian Links Could Steal The Post-Selection Click

For Obsidian-flavored Markdown, `apps/web/src/lib/markdown/index.ts` rewrites
wikilinks and embeds into rendered links and image surfaces. The reader click
handler also delegates internal Markdown navigation from the same rendered
content.

That meant a normal drag selection over or near Obsidian link text could produce
a click event that tried to open the link instead of keeping the selection
highlight.

### Saved Mark Colors Could Be Hidden By Pending Selection

After a text selection was captured, the pending selection highlight could sit
on top of a saved annotation or bookmark. Clicking the saved highlighted text
then selected the saved mark state, but the visible color did not appear
immediately because the transient selection mark was still participating in the
reader highlight render.

### Right-Panel Cards Needed A Second Click

Clicking saved highlighted text switched the side panel to Annotations or
Bookmarks and set the active id. However, the card scroll could run before the
right-panel tab had mounted the matching card. When that happened, the user had
to click again before the card received the active styling and scroll position.

## What Changed

### 1. Pending Selection Became A Reader-Level Mark

`apps/web/src/app/AppShell.tsx` now passes `pendingSelection` into
`ReaderPage`, and `apps/web/src/components/ReaderWorkspace.tsx` includes it in
the active reader highlight source.

This makes a captured drag selection durable even when the floating quick-action
menu closes or cannot position itself.

Relevant code:

- `ReaderPage` receives `pendingSelection`
- `Reader` receives `pendingSelection`
- `activeSelection` can render `selectionMenu`, `quickActionMenu`, or
  `pendingSelection`

### 2. Highlight Repaint Runs After Every Reader Render

`ReaderWorkspace.tsx` re-applies reader highlights from a `useLayoutEffect`
after every reader render.

That is deliberate. The visible highlights are inline `mark` elements inserted
into rendered Markdown/text DOM after React renders the document. Scroll-spy
updates the active heading while the user scrolls, and that can cause a reader
render even when annotation or bookmark data has not changed. If highlight
painting only depends on annotation/bookmark inputs, a scroll-triggered render
can refresh the document DOM and strip the inserted `mark` wrappers.

The current rule is:

- annotation and bookmark data stay persisted in sidecar state
- visual `mark` wrappers are disposable DOM paint
- disposable paint must be restored after every reader render

This preserves saved highlights across scrolling, active outline updates, right
panel tab changes, and file switches.

### 3. Obsidian Selection Suppresses The Next Markdown Click

`ReaderWorkspace.tsx` now detects when a mouse-up ended with a real selection
inside the reader. When that happens, it suppresses the next delegated Markdown
click.

That prevents a drag selection over rendered Obsidian wikilinks from being
interpreted as internal navigation.

Relevant code:

- `hasSelectionInRoot`
- `suppressNextMarkdownClick`
- `handleMouseSelectionCapture`
- `handleMarkdownContentClick`

### 4. Unsaved Selection Clears On Outside Click

Temporary highlights now behave like a browser selection with a small action
toolbar:

- clicking a quick-action or menu button keeps the pending selection
- pressing Escape clears the pending selection
- clicking anywhere else clears the pending selection

The selection becomes durable only when the user explicitly saves an annotation
or bookmark.

### 5. Saved Marks Cancel Pending Selection Before Activation

When the user clicks a saved annotation or bookmark mark, `ReaderWorkspace.tsx`
now calls `onCancelPendingSelection()` before activating the saved mark.

This lets the saved annotation or bookmark color win immediately instead of
being visually masked by the temporary pending-selection highlight.

Relevant code:

- `handleAnnotationClick`
- `onCancelPendingSelection`
- active selection is suppressed when `activeAnnotationId` or `activeBookmarkId`
  is set

### 6. Right-Panel Card Focus Retries After Tab Switch

`AppShell.tsx` now retries `focusReaderCard` for a few animation frames. The
right-column card can be missing for the first frame because changing the active
mark also switches the side-panel tab.

There are also effects keyed by:

- `activeAnnotationId`
- `activeBookmarkId`
- `readerRightPanelTab`
- current annotations/bookmarks

Once the correct tab is mounted, the matching card scrolls into view and focuses
its card button.

### 7. Active Card Styling Uses Mark Color

The right-panel card active styling is now visible enough to match the reader
mark mental model:

- annotations use an amber active card state
- bookmarks use their saved color family through `bookmarkCardActiveClass`

This replaced the weaker generic primary ring that was easy to miss in the
right column.

## Files Changed

- `apps/web/src/components/ReaderWorkspace.tsx`
  - memoizes rendered Markdown for reader use
  - keeps pending selections as active reader highlights
  - re-applies annotation/bookmark `mark` elements after every reader render
  - clears unsaved pending selections on outside click or Escape
  - suppresses post-selection Markdown clicks
  - cancels pending selection when saved marks are clicked
  - suppresses transient selection rendering while a saved mark is active
  - adds bookmark-color active card classes
- `apps/web/src/app/AppShell.tsx`
  - passes `pendingSelection` and `cancelPendingSelection` into `ReaderPage`
  - retries card focus after switching the right-panel tab
  - scrolls active annotation and bookmark cards after tab mount

## Verification

Checks run:

```bash
pnpm --dir apps/web run lint
pnpm --dir apps/web run build
```

Both checks passed. The Vite build still reports the existing large chunk
warning for bundled assets, which is unrelated to the highlight interaction
change.

## Current Result

- Drag-selected text stays visible as a pending reader highlight.
- Unsaved pending highlights disappear when the user clicks away instead of
  choosing a quick action.
- Obsidian wikilinks no longer steal the click immediately after drag
  selection.
- Clicking saved annotation text shows the saved annotation color and activates
  the matching right-panel card.
- Clicking saved bookmark text shows the saved bookmark color and activates the
  matching right-panel card.
- The right-panel card scroll works after a tab switch without requiring a
  second click.
- Saved annotation and bookmark highlights stay visible while scrolling because
  reader renders repaint the inline `mark` elements.

## Remaining Risks

- This is still a DOM-driven highlight implementation. Richer inline renderers
  should be tested when more Obsidian constructs are added.
- Overlapping saved marks are still simple. If a pending selection, annotation,
  and bookmark share nearly the same text range, the UI may need an explicit
  grouped-mark menu.
- There is no committed browser visual regression test for this exact
  interaction yet.

## Follow-Up Test Ideas

1. Drag-select over normal Markdown text.
2. Drag-select over `[[wikilink]]` display text.
3. Drag-select near an Obsidian image embed caption.
4. Save an annotation, switch to Outline, then click the saved inline mark.
5. Save a bookmark, switch to Annotations, then click the saved inline mark.
6. Verify active right-panel card color and scroll position after each click.
