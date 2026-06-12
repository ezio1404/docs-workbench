# Reader Highlight Readability Case Study

## Summary

The reader highlight workflow now keeps selected text readable, avoids painting
empty trailing line space, and gives clicked highlights a clearer active state
without shifting the surrounding text.

This was a frontend-only UX fix in the docs-workbench reader. It did not change
annotation or bookmark sidecar schemas, API contracts, or persistence paths.

## Product Context

docs-workbench is a local documentation reader for Markdown, Obsidian Markdown,
plain text, and view-only business files. Reader annotations and bookmarks are
important because they turn long project notes into reviewable working material.

The highlight interaction has to satisfy three user expectations:

- selected text should look like the text itself is highlighted, not like a
  translucent block was placed on top of it
- selecting a whole line should not highlight empty space past the actual text
- a clicked highlight should be visibly active without making the text hard to
  read
- active highlight borders should feel like part of the highlight color, not a
  separate blue selection ring
- clicking outside the highlight or closing the interaction should remove the
  active outline

## Problem

The first highlight implementation drew absolutely positioned rectangles from
browser `Range.getClientRects()` results. That solved persistence and click
targets, but it created two reader-quality problems:

- Whole-line selections could include browser line-box or trailing whitespace
  geometry, so the UI highlighted empty space.
- The overlay used translucent backgrounds over the glyphs, which made the text
  look foggy in dense Markdown and inline-code-heavy notes.

After the empty-space fix, the remaining readability issue was clear from
visual testing: the highlight color still sat on top of the text rather than
behind it.

A later active-state refinement exposed a second UX detail: adding padding to
the inline highlight made Markdown content shift. For reader highlights, extra
visual emphasis has to come from outline and color, not box-model padding.

## What We Changed

### 1. Trim Selection Text

`apps/web/src/components/ReaderWorkspace.tsx` now trims whitespace-only edges
from captured selections before creating a `ReaderSelection`.

Relevant functions:

- `trimTextRange`
- `captureSelection`
- `resolveHighlightRange`

This keeps stored `selected_text`, `start_offset`, and `end_offset` focused on
real text content instead of accidental surrounding whitespace.

### 2. Draw Only Real Text Ranges

The highlight renderer now walks text nodes and creates ranges only for selected
text-node segments that contain non-whitespace content.

Relevant functions:

- `textRangesForTextOffsets`
- `drawTextRange`

This prevents highlights from using a full browser line box when the selected
text is shorter than the visual row.

### 3. Render Inline Marks Instead Of Overlay Blocks

The visible highlight is now an inline `mark` element wrapped around the
selected text. Metadata and click behavior still use the existing highlight
attributes:

- `data-reader-highlight-id`
- `data-annotation-id`
- `data-bookmark-id`
- `data-reader-highlight-kind`

Relevant function:

- `applyHighlightMetadata`

This moves the color behind the glyphs, so text remains sharp and readable.

### 4. Add High-Contrast Active Highlight State

`apps/web/src/index.css` now keeps normal highlights subtle while making clicked
or active highlights more obvious:

- normal highlights use inline background color with no blend overlay
- active highlights use the same color token as their highlight background
- active annotations, active selections, and active bookmarks use stronger
  same-family fill values than idle highlights
- focus-visible highlights use the same same-family active outline
- highlight padding was removed because it shifted inline content

The current active state uses a `2px` outline with `outline-offset: 0`. That
creates a visible border without changing text layout.

### 5. Clear Active Highlight On Outside Click

The reader now has an explicit active-highlight clear path.

Relevant code:

- `ReaderWorkspace.tsx` listens for pointer down outside highlights and menus.
- `ReaderWorkspace.tsx` also clears active highlight state on Escape.
- `App.tsx` owns the active annotation and bookmark ids, and passes a stable
  `clearActiveHighlight` callback into the reader.

This means a clicked highlight can show a stronger border, but that border is
temporary. Clicking the reader floor, another page area, or pressing Escape
removes the active outline.

## Why This Worked

The bug was not a persistence problem. The annotation and bookmark offsets were
usable. The problem was how text selection geometry was converted into visible
highlight UI.

The fix separated the two concerns:

- Selection model: store clean text offsets and context.
- Rendering model: apply visual marks only to actual text nodes.
- Active-state model: use color and outline for emphasis, not padding.
- Dismissal model: clear active ids when the user clicks outside the highlight
  or closes the interaction with Escape.

That made the highlight behavior closer to how readers expect real text
highlighting to work.

## Files Changed

- `apps/web/src/components/ReaderWorkspace.tsx`
  - trims selection ranges
  - skips whitespace-only text-node fragments
  - wraps actual selected text in inline `mark` elements
  - preserves existing annotation/bookmark metadata for click behavior
  - clears active highlight state when the user clicks outside a highlight/menu
    or presses Escape
- `apps/web/src/index.css`
  - removes foggy overlay-style highlight behavior
  - styles highlights as readable inline marks
  - adds same-color active and focus-visible outlines with no padding
- `apps/web/src/App.tsx`
  - owns active annotation/bookmark ids
  - provides a stable `clearActiveHighlight` callback

## Verification

Checks run during the fix:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web build
```

The same checks were re-run after the no-padding outside-click refinement.

Live browser verification was also done against the running local app at:

```text
http://127.0.0.1:5173
```

The headless Chromium smoke check selected a whole heading line and confirmed
the highlight stayed tight to the text instead of spanning the full article
width.

## Current Result

- Whole-line selection no longer paints empty trailing space.
- Normal highlight text is readable and no longer foggy.
- Clicked highlights show a same-color active outline.
- Active highlight styling does not add padding, so content does not shift.
- Clicking outside the highlight or pressing Escape removes the active outline.
- Existing annotation and bookmark persistence remains unchanged.

## Remaining Risks

- `Range.surroundContents()` is safe for the current text-node splitting path,
  but future rich inline components should be tested with nested links, inline
  code, tables, and Obsidian embeds.
- Highlight overlap is still simple. If many annotations or bookmarks overlap
  the same text, the UI may need a stacked or merged highlight model.
- The app has smoke coverage by script, but not a committed visual regression
  test for highlight readability.
- The active outline is intentionally layout-neutral. If future design asks for
  larger visual spacing, it should use paint-only CSS effects instead of padding
  or margins.

## Suggested Follow-Up Topics

1. Reader highlight accessibility
   - keyboard navigation between highlights
   - focus order and screen-reader labels
   - contrast checks for light and dark themes

2. Overlapping annotation and bookmark behavior
   - what happens when two notes share the same text range
   - whether active state should show one, many, or a grouped menu

3. Visual regression testing for reader UX
   - screenshot checks for normal highlight, active highlight, inline code,
     Markdown links, headings, lists, and tables
   - no-layout-shift checks when activating and clearing highlights

4. Selection geometry in rich Markdown
   - headings, list items, table cells, inline code, links, and Obsidian embeds
   - mobile text selection behavior

5. Annotation resilience after document edits
   - how prefix/suffix matching behaves when a source file changes
   - when to show a stale annotation warning

6. Highlight color design system
   - standard color tokens for annotations, bookmarks, active state, resolved
     state, and search matches
   - minimum contrast rules for highlighted text

7. Reader interaction case studies
   - compare drawer usability
   - table readability
   - image lightbox inspection
   - file-scoped AI memory and citation UX

8. Active-state dismissal patterns
   - when active state should persist
   - when outside clicks should clear state
   - how menus, right-panel cards, and inline marks share selection state

## Repo Evidence

- `apps/web/src/components/ReaderWorkspace.tsx`
- `apps/web/src/index.css`
- `apps/web/src/App.tsx`
- `apps/web/package.json`
- `ai_docs/discussions/markdown-components-table-image-lightbox-strategy.md`
