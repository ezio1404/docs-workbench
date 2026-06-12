# Markdown Table And Image Lightbox Strategy

## Current Decision

docs-workbench should keep Markdown rendering safe through `markdown-it` and
`DOMPurify`, then make tables and images controlled interactive islands.

The priority components are:

1. Markdown table component behavior
2. Markdown image figure behavior
3. Image lightbox behavior

## Product Reason

The user reads long project notes, generated reports, screenshots, diagrams, and
comparison tables. Tables and images need better affordances than raw Markdown,
but the reader should not become a general CMS.

## Current Repo State

Markdown rendering already customizes:

- headings with stable IDs and heading metadata
- links with internal document navigation
- images as clickable figures
- tables as wrapped HTML tables

The current image lightbox already supports:

- modal preview
- zoom in
- zoom out
- reset zoom
- close
- image path display

## Table Component Direction

### Recommended Behavior

Tables should be readable first and spreadsheet-like only when needed.

Add:

- horizontal scroll with stable container width
- sticky header for tall tables
- wrap/no-wrap toggle
- compact/comfortable density toggle
- copy as Markdown
- copy as CSV
- optional fullscreen table dialog
- row hover and readable borders

### Default Wrapping

The current CSS uses `white-space: nowrap` on table cells. That is useful for
compact comparisons, but it can make normal docs too wide.

Recommended default:

- headers can stay tight
- body cells should wrap by default
- no-wrap should be a user toggle

### When To Add Fullscreen Tables

Add fullscreen table view only after wide tables become common. The first fix is
cell wrapping and copy actions.

## Image Figure Direction

Markdown images should render as figures with:

- constrained max width
- safe local asset URL
- caption or source path
- lazy loading
- focus-visible state
- missing-image state
- click to open lightbox

Obsidian image embeds like `![[image.png]]` should resolve to the same figure
component behavior.

## Lightbox Direction

The lightbox should become a real reader image viewer.

Add:

- drag/pan when zoomed in
- mouse wheel or trackpad zoom
- fit width
- fit screen
- 100 percent zoom
- previous/next image in the current document
- keyboard controls: Escape, plus, minus, left, right
- image metadata: filename, path, dimensions when known

Mobile pinch/pan can come later.

## Implementation Path

### Phase 1: Table Readability

- Change default body-cell wrapping.
- Add no-wrap toggle using a data attribute on table containers.
- Keep the current `markdown-table-container` shell.
- Add copy actions in a small toolbar.

### Phase 2: Lightbox Controls

- Add fit width, fit screen, and 100 percent controls.
- Add panning when zoom is greater than 100 percent.
- Add previous/next image navigation from a document-level image list.

### Phase 3: Table Fullscreen

- Add fullscreen only after table volume proves it is needed.
- Reuse the same table data and classes instead of building a separate table
  renderer.

## Repo Evidence

- `apps/web/src/lib/markdown/index.ts` emits table wrappers and image figure
  data attributes during Markdown rendering.
- `apps/web/src/components/ImageLightbox.tsx` owns the current lightbox UI.
- `apps/web/src/index.css` defines `.markdown-table-*`, `.markdown-image-*`,
  and `.image-lightbox-*` styling.
