# Reader Performance - Phase 3 Handoff

Date: 2026-05-16
Status: Phase 3 shipped on this branch; Phases 4-5 remain deferred by the integrated strategy gates.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)
Previous: [`2026-05-16-reader-performance-phase-2-handoff.md`](./2026-05-16-reader-performance-phase-2-handoff.md)

## What This Session Shipped

Phase 3 of the integrated strategy - "bounded prefetch."

### Frontend changes

- `apps/web/src/features/reader-cache/ReaderResourceCacheProvider.tsx`
  - Added a document-only prefetch queue on top of the Phase 2 shared cache.
  - Caps prefetch at 2 concurrent document reads.
  - Caps queued document prefetch work at 40 entries.
  - Prioritizes prefetch work as `intent` > `visible` > `background`.
  - Reuses the same `loadResource(...)` path as click-open, so prefetch and click-open share in-flight requests and cache writes.
  - Aborts queued and active low-priority prefetch when a user-initiated open needs the lane.
  - Pauses and cancels document prefetch while scan refresh is running.
- `apps/web/src/app/AppShell.tsx`
  - Added `prefetchDocument(...)` as the single UI-to-cache bridge.
  - Skips non-intent prefetch for view-only document types.
  - Prefetches reader pagination previous/next targets when a reader document is active.
  - Prefetches adjacent open reader tabs.
  - Schedules visible tree/library rows through a small idle delay.
  - Cancels low-priority prefetch before a cold click-open.
- `apps/web/src/components/DocumentTree.tsx`
  - Adds hover/focus intent prefetch for document rows.
- `apps/web/src/components/ReaderTabs.tsx`
  - Adds hover/focus intent prefetch for open reader tabs.
- `apps/web/src/components/ReaderWorkspace.tsx`
  - Adds hover/focus intent prefetch for previous/next pagination buttons.
- `apps/web/src/components/ReaderLibraryPanel.tsx`
  - Adds hover/focus intent prefetch for pinned/recent reader documents.

## What Behavior Changed

- **Likely next documents can warm before click.** Pagination links, adjacent tabs, tree rows, and library rows now ask the shared cache to warm document reads ahead of the user's click.
- **Click-open still wins.** A user click cancels low-priority prefetch for other paths and attaches to an existing in-flight request when the clicked path is already being prefetched.
- **Prefetch stays bounded.** The app will not fan out unlimited hidden reads from expanded trees or long pinned/recent lists.
- **Scan refresh remains conservative.** When `scanStatus === "scanning"`, document prefetch is paused and active prefetch work is cancelled.
- **View-only prefetch is intent-only.** Visible-row prefetch skips PDF/DOCX/spreadsheet/HTML entries; hover/focus can still warm their lightweight `/api/read` metadata.

## What Phase 3 Did NOT Do

- No marks prefetch. Annotations and bookmarks still hydrate from `MarksProvider` after the active document is set.
- No search-result prefetch wiring. The strategy allows search result visible-row prefetch, but this phase focused on the handoff's named surfaces: tree, reader tabs, pagination, and library.
- No metrics events. Phase 4 still owns `prefetch_hit`, `prefetch_cancelled`, `prefetch_waste`, `click_to_document_paint_ms`, and related telemetry.
- No path-level invalidation. Scan refresh still uses full cache clear from Phase 2.
- No backend HTTP contract changes. `/api/read-bundle`, ETag/SWR, and partial bundle semantics remain Phase 5 gated work.

## Phase 4 Starting Point

Phase 4 should measure whether the bounded prefetch work is paying for itself before adding more surfaces.

Recommended first metrics:

1. `prefetch_hit` when click-open reuses an in-flight or cached prefetched document.
2. `prefetch_cancelled` when low-priority work is dropped for a user click or scan.
3. `prefetch_waste` when prefetched documents are evicted without becoming active or open tabs.
4. `click_to_document_paint_ms` for cold, warm-cache, and prefetch-hit opens.
5. `stale_response_ignored` and `aborted_request` around rapid tab switching.

Keep the decided Phase 4 output shape: `window.dispatchEvent(new CustomEvent("reader-perf", { detail }))` plus `console.debug(...)` in dev. Do not add a backend metrics endpoint for this track.

## Open Questions / Risks

- **Visible row detection is approximate.** The current implementation prefetches a bounded slice of expanded tree rows and visible library rows after a short idle delay; it does not use `IntersectionObserver`.
- **No browser interaction smoke in this session.** The production build passed, but no live vault was opened in Playwright to inspect request timing.
- **No prefetch hit accounting yet.** Without Phase 4 metrics, the exact benefit and waste rate are still unknown.
- **Large bundle warning remains pre-existing.** `vite build` still warns about chunks over 500 kB because PDF/Office viewer dependencies are bundled into the main web build.

## Verification

- `pnpm --dir apps/web run lint` - passed (`tsc --noEmit`).
- `pnpm run lint` - passed (`turbo run lint`; web TypeScript + API py_compile).
- `pnpm run test:unit` - passed (101 backend pytest cases + web `tsc --noEmit`).
- `pnpm run smoke` - passed (API app import + web production build). Vite reported the existing large chunk warning.
