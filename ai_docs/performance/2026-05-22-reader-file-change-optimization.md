# Reader File-Change Optimization

Date: 2026-05-22 (Asia/Manila)
Status: Current checkout documentation

## Scope

This note documents the optimization work around changing files in the reader:

- Reader file switching: clicking another source-tree row, reader tab,
  pagination link, or markdown link.
- External file edits: the opt-in changed-files refresh path that invalidates
  stale reader cache entries when files on disk change.

It does not change runtime behavior. It records the current implementation and
the remaining limits so later work does not confuse file switching with live
filesystem watching.

## User-Facing Result

- Clicking a reader file now gives immediate active-row feedback before the
  heavier document render completes.
- Warm reader opens use the in-memory reader cache first instead of paying the
  `/api/read`, `/api/annotations`, and `/api/bookmarks` round trip every time.
- Hover/focus intent can prefetch the next likely document, marks sidecars, and
  markdown HTML before the open click.
- Rapid switching is latest-wins: stale document responses are aborted or
  ignored rather than flashing older content after the user has moved on.
- Pending cold opens show a compact stable pending surface for the target file
  instead of a large loading placeholder.
- Reader URL state writes the intended document path while the document is
  loading, so `/reader?d=...` does not briefly collapse to a bare `/reader`.
- External edits are detected by the opt-in fingerprint watcher and invalidate
  only the changed reader cache paths when path-level detail is available.

## Implementation Map

### Reader Open Path

- `apps/web/src/components/DocumentTree.tsx`
  - Marks a clicked document row active on pointer-down/click with
    `data-tree-document-active`.
  - Keeps the DOM active marker in sync for non-click activations such as direct
    routes and command-palette opens.
- `apps/web/src/features/workspace/useAppShellController.ts`
  - Tracks `readerIntentPath` and `pendingReaderPath`.
  - Uses `flushSync()` for the intent path so the selected path can appear
    immediately while the document load continues.
- `apps/web/src/features/reader/useReaderLifecycle.ts`
  - Opens cached documents synchronously through `readerCache.getDocument()`.
  - Emits `click_to_document_paint_ms` with reason `cache`, `read`, or `swr`.
  - Uses request ids plus reader-cache in-flight release to make rapid opens
    latest-wins.
  - Defers auxiliary workspace state updates to the next animation frame after
    the active document commits.
- `apps/web/src/components/reader/ReaderPage.tsx`
  - Computes `openingNextDocument` from `activePath !== document?.path`.
  - Shows `ReaderSwitchPendingSurface` while the selected file is ahead of the
    loaded document.
  - Disables actions that require a loaded active document until the load
    catches up.
- `apps/web/src/features/url-state/useReaderUrlOwnership.ts`
  - Builds reader URL search state from `activePath || activeDocument?.path`.
  - Clears heading/search/mark params until the loaded document matches the URL
    document, avoiding stale anchors during a switch.

### Cache And Prefetch

- `apps/web/src/features/reader-cache/readerResourceCacheStore.ts`
  - Owns document, annotation, bookmark, and memory caches.
  - Uses ETag-aware conditional fetches and stale-while-revalidate behavior.
  - Skips immediate repeated revalidation inside the freshness window.
  - Queues document prefetches with `intent`, `visible`, and `background`
    priority and limits concurrent document prefetches.
  - Cancels low-priority prefetches when the user explicitly opens a file.
- `apps/web/src/features/reader-cache/readerDocumentQueryBridge.ts`
  - Bridges document fetches into TanStack Query with a 30 second stale time.
  - Reuses cached document data on 304 responses.
- `apps/web/src/features/reader-cache/readerMarksPrefetch.ts`
  - Prefetches annotations and bookmarks into Query while using the reader cache
    as the actual fetch owner.
- `apps/web/src/routes/readerRouteLoader.ts`
  - Seeds Query from cached sidecar peeks only.
  - Intentionally does not fetch sidecars from the route loader on cache misses.
- `apps/web/src/features/reader/useReaderPrefetch.ts`
  - Prefetches pagination neighbors, adjacent reader tabs, and visible library
    candidates.
  - Starts intent markdown prerender after prefetched document data is available.
  - Dynamically imports `@/lib/markdown` for prerender so shell paths do not pull
    parser/sanitizer code before needed.

### Markdown Render Cost

- `apps/web/src/lib/markdown/index.ts`
  - Adds `renderMarkdownWithMetadata()` and a bounded render cache keyed by
    content, headings, Obsidian mode, and markdown context.
  - Exposes `preRenderMarkdown()` so intent prefetch can warm sanitized HTML.
- `apps/web/src/lib/markdown/shared.ts`
  - Keeps heading, link-resolution, and copy helpers available without pulling
    `markdown-it` and `DOMPurify` into shell-level code.
- `apps/web/src/features/reader/useReaderMarkdownRender.ts`
  - Emits `markdown_render_ms` and `markdown_dom_commit_ms`.
  - Reports cache hits separately from real render work.
- `apps/web/src/components/reader/ReaderDocumentSurface.tsx`
  - Repaints highlights only when the document/highlight signature changes.
  - Emits `highlight_repaint_ms`.

### External File Edits

- `apps/api/docs_workbench_api/vault.py`
  - `scan_fingerprint()` builds the supported-file fingerprint from
    `(relative path, mtime_ns, size)`.
- `apps/api/docs_workbench_api/main.py`
  - `reader_resource_fingerprint()` extends the scan fingerprint with relevant
    `.airead` sidecars: annotations, bookmarks, and chat memory.
  - `GET /api/fingerprint` returns the digest plus the per-file fingerprint
    entries used by the frontend diff.
- `apps/web/src/features/vault/useVaultFingerprintWatch.ts`
  - Polls every `15000ms` when watch refresh is enabled.
  - Diffs previous and next fingerprint entries into changed paths.
- `apps/web/src/features/workspace/useScannedVaultDerivations.ts`
  - Calls `readerCache.invalidatePaths(vaultId, changedFilePaths)` when changed
    paths are reported.
  - Falls back to broader invalidation when path-level detail is unavailable.
- `apps/web/src/features/vault/useVaultActions.ts`
  - The changed-files refresh button reruns scan with the current path and
    `preferAiDocs` setting.

## Verification Evidence

Evidence from the existing performance notes:

- `ai_docs/performance/2026-05-21-reader-warm-cache-click-latency.md`
  - Repeat warm open made no cached-click 304s for read, annotations, or
    bookmarks.
  - Source-tree click-to-active-row feedback measured `0.6ms` against the
    `50ms` guard.
  - `warmCacheDocumentPaint.p95` was still `218.5ms`, recorded as remaining
    content-render cost.
- `ai_docs/closeouts/2026-05-21-reader-markdown-prerender-metrics.md`
  - Prefetch hit rate was `1.0`.
  - Markdown render and DOM commit metrics were present.
  - Rapid reader switching completed without hook-order console errors.
- `ai_docs/closeouts/2026-05-22-reader-main-thread-lazy-splits.md`
  - Markdown render cache hit produced `markdownRender.p95 = 0ms`.
  - Markdown DOM commit was `p95 = 3.4ms`.
  - Six rapid reader/view-only switches produced zero console errors and zero
    hook-order errors.
  - Main app chunk dropped from `227.50 kB gzip` to `160.62 kB gzip`; markdown
    renderer code moved to its own chunk.
- `ai_docs/performance/2026-05-21-fe-reader-route-loader-cached-sidecars.md`
  - Reader loader seeded only cached sidecars and kept sidecar fetching deferred
    to existing owners.
  - Direct and legacy reader URL compatibility gates passed.

## Current Limits

- The changed-file watcher is polling-based, not a live filesystem watcher.
  `500ms` is appropriate as a future debounce or quiet-period after real change
  events, not as the current full-folder poll cadence.
- The current poll interval is `15000ms`; `GET /api/vaults/{vault}/watch` SSE is
  still planned in the upgrade plan, not implemented.
- File freshness is based on path, nanosecond mtime, and size. It is pragmatic
  for local files, but it is not a content hash.
- The freshness window intentionally avoids immediate repeated 304s. External
  edits inside that window still depend on scan/fingerprint invalidation or a
  manual refresh to force the reader cache out of the warm path.
- Very large Markdown documents can still spend meaningful time in document
  paint or DOM commit. The current work measures that cost and warms common
  paths, but it does not yet implement virtualization or progressive section
  rendering.

## Next Useful Work

- Implement the planned SSE watch endpoint with a debounce/quiet period around
  actual filesystem events.
- Store per-file fingerprints in a durable manifest so changed files can update
  search/index state incrementally instead of rebuilding from one whole-vault
  fingerprint.
- Add document version or ETag guards to annotation/bookmark mutations before
  optimistic mark UI.
- Use the existing markdown render and DOM commit metrics to decide whether
  large-document virtualization or progressive rendering is justified.
