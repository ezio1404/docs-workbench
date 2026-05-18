# Reader Performance: Prefetch, Cache, Stable Layout

Date: 2026-05-16
Status: Optimal solution / implementation plan
Integrated strategy: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)

## Goal

The reader should feel instant during normal use:

- No visible delay when clicking nearby or visible files.
- No stutter while scrolling the file tree or reader content.
- No frame drops from heavy parsing, rendering, or viewer loading.
- No content shifting when a file switch is in progress.

## Current State

The app already has the right foundations and should build on them instead of replacing them.

- `apps/web/src/app/AppShell.tsx` keeps a document cache in `readDocumentCacheRef`.
- `AppShell` tracks in-flight reader work with an abort controller, request id, and `pendingReaderPath`.
- `openDocument(...)` is already cache-first: it applies a cached document immediately before making a network request.
- `openDocument(...)` cancels stale reader requests before starting the next one.
- Text marks are loaded alongside the document, so annotations and bookmarks can be primed when the document lands.
- `apps/web/src/components/ReaderWorkspace.tsx` keeps the current reader content mounted while a different file is loading.
- `.reader-content-stability` in `apps/web/src/index.css` provides a stable container and loading overlay.

## Optimal Solution

The real solution is **prefetch + cache + stable layout + cancellation of stale requests**.

Lazy loading by itself is not enough. It can reduce startup cost, but if the app waits until click time to fetch and render a file, the click can feel slower. The target behavior is:

1. Lazy-load large pages and heavy viewers.
2. Prefetch likely next files before the user clicks them.
3. Serve file clicks from cache whenever possible.
4. Keep the old document visible until the next document is ready.
5. Abort or ignore stale work when the user changes direction.

## Recommended Reader Flow

### 1. Lazy-load pages and heavy viewers

Use lazy loading for page-level and heavy viewer code:

- Compare page.
- Search page.
- Ask page.
- PDF viewer.
- DOCX viewer.
- Spreadsheet viewer.

Keep the core reader shell stable and immediately available. The reader is the primary surface, so its frame, scroll container, tabs, and side panel should not disappear while lazy chunks load.

### 2. Prefetch visible file rows

Use `IntersectionObserver` on visible file entry buttons in:

- Left document tree.
- Reader tabs.
- Recent and pinned library list.
- Previous / next reader pagination.
- Search results that can open reader files.

When an entry becomes visible, schedule a low-priority prefetch for its document. This should fill `readDocumentCacheRef` without changing the active document.

### 3. Prefer intent-based prefetch

Visible prefetch should be conservative. Intent signals should have higher priority:

- Pointer hover on a file row.
- Keyboard focus on a file row.
- Current file's previous and next links.
- Open reader tabs adjacent to the active tab.

Intent-based prefetch can start immediately. Visibility-based prefetch should run through `requestIdleCallback` or a small queue so scrolling stays smooth.

### 4. Keep click behavior cache-first

Clicking a file should follow this order:

1. If the document is cached, switch immediately.
2. If a prefetch is already in flight for that path, attach to that promise.
3. If nothing exists, start a normal request.
4. Keep the current document mounted while waiting.
5. Show only a paint-only overlay, not a full replacement layout.

This preserves the current `readDocumentCacheRef`, `pendingReaderPath`, abort-controller, and `.reader-content-stability` model.

### 5. Cancel stale work aggressively

If the user clicks another file before the previous file finishes:

- Abort the old fetch when possible.
- Ignore late responses using the existing request id check.
- Do not apply old marks, headings, scroll state, or subject context.
- Clear the pending path only if it still matches the latest request.

This avoids flashes where the wrong document appears for a frame.

## No Content Shifting Contract

The reader layout should preserve these dimensions during a switch:

- Left tree width.
- Main reader scroll container.
- Reader tabs height.
- Document header height.
- Right panel width.
- Reader content wrapper min-height.

The current document should stay visible until the next one is ready. If loading feedback is needed, it should be an absolute overlay inside `.reader-content-stability`, not a replacement element that changes document height.

For skeletons, use fixed dimensions or paint-only overlays. Do not insert a skeleton that pushes content down or changes the scroll position.

## What Not To Do

- Do not fetch every file during scan. That will make scanning large folders slow and memory-heavy.
- Do not replace the active reader with a spinner on every click.
- Do not lazy-load the core reader shell if it causes the first file click to stutter.
- Do not let hidden/offscreen files prefetch with unlimited concurrency.
- Do not allow stale fetches to update reader state after a newer click.

## Implementation Notes

Recommended implementation slices:

1. Add a reader prefetch helper around `readDocument(...)` that writes to `readDocumentCacheRef`.
2. Track in-flight read promises by `vaultId:path` so click handling can reuse prefetch work.
3. Add `onVisible`, `onHover`, and `onFocus` prefetch hooks to file-opening surfaces.
4. Put visible prefetch behind a small queue with a concurrency limit.
5. Preserve the current overlay model in `ReaderWorkspace.tsx` and tighten the CSS stability contract if needed.
6. Add lightweight metrics during development: cache hit, prefetch hit, aborted read, stale response ignored, click-to-ready duration.

## Success Criteria

- Clicking a prefetched visible file feels immediate.
- Rapidly clicking several files never flashes an older selection.
- Reader scroll position does not jump unless opening a different document with its own saved scroll.
- The main reader container does not resize during file switches.
- Scrolling the tree does not trigger visible frame drops from prefetch work.
- Large view-only readers load only when needed.
