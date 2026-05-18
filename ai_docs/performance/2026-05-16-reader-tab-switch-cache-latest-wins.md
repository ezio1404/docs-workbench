# Reader Tab Switching: Cache, Promise.all, Latest-Wins

Date: 2026-05-16
Status: Implemented
Integrated strategy: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)

## Problem

Switching reading materials felt jittery and unlike VS Code tab switching. The middle reader pane could visually shift while loading, and the network panel showed repeated reader-related requests for each switch:

- `/api/read`
- `/api/annotations`
- `/api/bookmarks`
- `/api/ai/memory`

The expected behavior is that opened tabs stay warm. Switching back to an already-open document should be immediate and should not re-fetch the document, annotations, bookmarks, or AI memory unless the underlying vault changes.

## What We Changed

### Stable reader loading

`apps/web/src/components/ReaderWorkspace.tsx` keeps the current document mounted while the next document loads. `apps/web/src/index.css` adds `.reader-content-stability` and an absolute loading overlay so loading feedback is paint-only instead of replacing the document layout.

Boneyard skeleton loaders were added for the reader switch overlay:

- `apps/web/package.json`
- `apps/web/boneyard.config.json`
- `apps/web/src/bones/registry.ts`
- `apps/web/src/bones/reader-document-switch.bones.json`
- `apps/web/src/components/ReaderWorkspace.tsx`

This prevents the loading state from changing the reader pane height or pushing content around.

### Cache-first opened tabs

`apps/web/src/app/AppShell.tsx` now keeps opened documents in `readDocumentCacheRef`, keyed by `vaultId:path`.

When a document is opened:

1. If it is already cached, the reader applies it immediately.
2. If it is not cached, the app starts a first-time open request.
3. Scan refresh clears the cache because the vault contents may have changed.

This gives the reader VS Code-like tab behavior: previously opened tabs switch without new `/api/read` calls.

### Latest-wins cancellation

The reader still uses `AbortController` plus a request id. This is the correct "race" behavior for tab switching:

- abort stale in-flight work when the user opens another file,
- ignore late responses if an older request finishes after a newer one,
- only clear the loading path for the currently active request.

This avoids a late response briefly rendering the wrong document.

### Parallel first-time opens

For first-time text document opens, `AppShell` uses `Promise.all` to start the document and marks requests together:

- `readDocument(...)`
- `getAnnotations(...)`
- `getBookmarks(...)`

`Promise.race` is not the right primitive for reader correctness. But "the reader needs all of these results" is too broad: only the document is required to paint; annotations and bookmarks are optional hydration. See [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md) and the Phase 1 handoff for the updated contract — `readDocument(...)` is the only critical await, and marks load with `Promise.allSettled` so an invalid sidecar cannot block the document.

The app still makes three HTTP requests on first open. The improvement is that they start together. If we later want a single network row, the next step is a backend `/api/read-bundle` endpoint (gated on Phase 4 metrics; see the integrated strategy).

### Marks cache with reducer-owned UI state

`apps/web/src/features/marks/MarksProvider.tsx` keeps the existing reducer for visible annotation/bookmark UI state. That is still the right place for render state, draft state, active highlight state, and save state.

The new marks cache and in-flight request tracking live in refs because they are side-effect state, not UI state:

- `marksCacheRef` caches annotations and bookmarks by `vaultId:path`.
- `marksRequestRef` and request ids provide latest-wins loading.
- `primeMarksCache(...)` lets `AppShell` hydrate the marks cache from the first-time document open bundle.

This avoids unnecessary reducer churn while keeping the user-visible marks state predictable.

### Lazy AI memory

`apps/web/src/components/AIChatProvider.tsx` now loads file memory only when the AI drawer is open for a reader document. It also caches memory by `vaultId:path` and uses AbortController/latest-wins for stale memory requests.

This removes `/api/ai/memory` from normal reader tab switching.

### API signal support

`apps/web/src/lib/api.ts` now passes `AbortSignal` through these read paths:

- `readDocument(...)`
- `getAnnotations(...)`
- `getBookmarks(...)`
- `getAiMemory(...)`

That lets the UI cancel stale fetches instead of waiting for old tab switches to settle.

## Verified Behavior

Commands run:

```bash
pnpm --dir apps/web lint
pnpm --dir apps/web build
```

Browser network smoke result:

- First-time text document open started `/api/read`, `/api/annotations`, and `/api/bookmarks` in parallel.
- The captured timing showed all three beginning at the same offset: `56ms`.
- Switching between already-open tabs produced no new `/api/read`, `/api/annotations`, `/api/bookmarks`, or `/api/ai/memory` calls.

## Deferred Work

Add `/api/read-bundle` only if we want one backend request instead of three parallel requests. That endpoint should return:

- `document`
- `annotations`
- `bookmarks`
- optionally reader-scoped metadata needed for first paint

Until then, the current frontend-only implementation gives the main UX benefit: no waterfall, no stale response flashes, cached tab switches, and stable loading layout.
