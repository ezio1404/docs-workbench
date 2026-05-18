# Reader Performance — Phase 1 Handoff

Date: 2026-05-16
Status: Phase 1 shipped on this branch; Phases 2–4 deferred to follow-up sessions; Phase 5 gated.

Parent: [`2026-05-16-reader-performance-integrated-strategy.md`](./2026-05-16-reader-performance-integrated-strategy.md)

## What This Session Shipped

Phase 1 of the integrated strategy — "critical document first paint + optional marks hydration."

### Frontend changes

- `apps/web/src/app/AppShell.tsx` — `openDocument(...)` now awaits only `readDocument(...)` before applying the document. The previous `Promise.all([readDocument, Promise.all([getAnnotations, getBookmarks])])` is gone. Marks fetching is owned entirely by `MarksProvider`.
- `apps/web/src/features/marks/MarksProvider.tsx`:
  - `Promise.all([getAnnotations, getBookmarks])` → `Promise.allSettled(...)`.
  - New `SettledMarksOutcome` shape: per-resource `{ data, error }` for annotations and bookmarks.
  - New `marks/loadSettled` reducer action replaces `marks/loadFailed`. One sidecar failure no longer blanks the other or surfaces the same error on both panels.
  - Cache writes only happen when **both** sidecars succeed (per-resource caching is a Phase 2 concern; see below).
  - Abort handling unchanged: if either settled result is an `AbortError`, the dispatch is skipped — the latest-wins effect cleanup will fire a fresh request.
- `apps/web/src/app/AppShell.tsx` — pruned now-unused imports (`getAnnotations`, `getBookmarks`, `primeMarksCache`). `primeMarksCache` remains on the `MarksContext` API for future prefetch/cache-prime use.

### Docs

- `ai_docs/performance/2026-05-16-reader-tab-switch-cache-latest-wins.md` — amended the `Promise.race` sentence per the strategy doc's request (line 71–77 of the parent). It now points at the integrated-strategy contract and this handoff.

## What Behavior Changed

- **Document paint no longer blocks on sidecars.** If `annotations.json` or `bookmarks.json` is corrupt, the document still opens. The affected panel shows the existing red error banner; the unaffected panel shows its data normally.
- **First-time open is marginally slower for marks.** Previously, annotations + bookmarks fetched in parallel with the document. Now they fetch only after the document is applied and `MarksProvider`'s effect runs. The user-visible cost is one render gap, not a network round trip — but the trade-off is intentional and matches the strategy contract.
- **Warm tab switches are unchanged.** Document cache (`readDocumentCacheRef` in AppShell) and marks cache (`marksCacheRef` in MarksProvider) both still apply; subsequent tab switches paint immediately with no network.

## What Phase 1 Did NOT Do

- No per-resource cache split. If annotations succeed and bookmarks fail, neither is cached. Next open will refetch both. (Phase 2.)
- No referrer tracking on marks in-flight controllers. There is no scenario today where a marks request must outlive the active reader path, so the `MarksProvider` effect's existing per-vault:path AbortController is sufficient until prefetch lands. (Phase 2/3.)
- No metrics. Behavior is asserted by code review only; no `click_to_document_paint_ms`, `sidecar_hydration_error`, etc. (Phase 4.)
- No tests. The repo's `apps/web` has no Vitest/Playwright suite yet that exercises `MarksProvider` or `openDocument`. Adding one would be the right thing to pair with Phase 2 when the cache extraction makes the layer more testable.

## Phase 5 Deferred — Why

The strategy doc gates Phase 5 explicitly:

- Line 277: "Build SWR after metrics show freshness checks are worth the added complexity."
- Line 357: "Add `/api/read-bundle` only if Phase 4 metrics show cold document first paint p95 still exceeds 250 ms after bounded prefetch ships."
- Line 359: "Add or update an ADR under `docs/2-architecture/adr/` before shipping these HTTP contract changes."

Phase 4 metrics do not yet exist, so the gate cannot be evaluated. Implementing ETag/SWR or `/api/read-bundle` now would commit the project to HTTP contract changes without measured evidence. Decision: defer. Re-evaluate after Phase 4 ships and produces representative p95 numbers from a real local vault.

## Next Sessions

The following items remain from the integrated strategy. Order matches the strategy doc.

### Phase 2 — Cache lifecycle

Extract `useReaderResourceCache` (or `apps/web/src/features/reader-cache/`) that owns:

- Keying by `vaultId:path` across document/marks/memory.
- LRU caps (starting heuristic from the strategy doc: 30 documents / 100 marks / 30 memory; treat as tunable, not final).
- Referrer tracking (reader tab, active document, compare pane, AI drawer, prefetch consumer).
- Last-referrer eviction; never evict while a request still owns the key.
- AbortController ownership and request-id staleness checks.
- In-flight promise dedupe so prefetch + click-open reuse the same fetch.
- Per-resource cache for marks (so a failed bookmark sidecar doesn't invalidate cached annotations).
- Scan-refresh full clear (until Phase 4 path-level invalidation lands).

Current state to fold in:
- `readDocumentCacheRef` in `apps/web/src/app/AppShell.tsx` (document cache).
- `marksCacheRef` in `apps/web/src/features/marks/MarksProvider.tsx` (paired marks cache).
- AI memory cache in `apps/web/src/components/AIChatProvider.tsx`.

This is the biggest single refactor of the four remaining phases. Plan it carefully — wrong abstraction here will fight the rest of the work.

### Phase 3 — Bounded prefetch

After Phase 2 has a shared cache + in-flight registry:

- Intent prefetch: hover, keyboard focus, `ReaderPagination` previous/next, adjacent reader tabs.
- Visible-row prefetch behind an idle queue.
- Max 2 concurrent prefetches; abort low-priority when the user clicks.
- No prefetch during scan refresh.
- Reuse prefetched promises for click-open.

Surfaces that need wiring:
- Document tree (`apps/web/src/components/DocumentTree.tsx`).
- Reader tabs (`apps/web/src/components/ReaderTabs.tsx`).
- Reader pagination (inside `apps/web/src/components/ReaderWorkspace.tsx`).
- Reader library and recent/pinned lists.

### Phase 4 — Path-level invalidation + metrics

**Backend:**
- Scan/fingerprint refresh exposes changed paths (today it reports `changedFileCount` only — see `useVault()` in `apps/web/src/features/vault/`).
- Backend Server-Timing headers on `/api/read`, `/api/annotations`, `/api/bookmarks`, `/api/ai/memory`.

**Frontend:**
- Evict only affected cache keys when changed paths are provided; fall back to full clear if the backend response is missing the changed-paths field.
- Client metrics emitted via **console log + `window` event** (decided in this session):
  - `click_to_document_paint_ms`
  - `marks_hydration_ms`
  - `cache_hit` / `prefetch_hit` / `prefetch_cancelled` / `prefetch_waste`
  - `stale_response_ignored`
  - `aborted_request`
  - `sidecar_hydration_error`
- Suggested shape: `window.dispatchEvent(new CustomEvent("reader-perf", { detail: { kind, value, vaultId, path } }))` + `console.debug(...)` in dev. No backend metrics endpoint.

### Phase 5 — Optional SWR + partial read bundle (gated)

Do not start until Phase 4 metrics have been collected on a representative local vault and the cold-open p95 still exceeds 250 ms. If the gate is met:

- Write an ADR under `docs/2-architecture/adr/` covering: ETag emission, `If-None-Match` handling, `Cache-Control` policy, CORS `ETag`/`Server-Timing` exposure, 304-with-no-body handling in the request helper, cache-entry metadata storage, and test plan covering both 200 and 304 paths.
- Implement `/api/read-bundle` with partial-result semantics (document is mandatory; sidecars return embedded `{status, etag, data, error}`).

## Open Questions / Risks

- **Sidecar refetch on transient failure.** Phase 1 caches neither sidecar when one fails. If a sidecar fails intermittently, every reopen refetches both. Acceptable for now; Phase 2 per-resource caching resolves it.
- **Marks load-on-effect timing.** `MarksProvider`'s effect runs after `activeDocument` is set, which means there's a one-render gap between document paint and marks hydration. Visually this is the marks panel showing empty for ~1 frame before the data lands. If this becomes a real complaint, the right fix is to keep `primeMarksCache` and let `openDocument` fire the marks request *in parallel with* the document fetch (without awaiting), priming the cache by the time `MarksProvider`'s effect runs. That belongs in Phase 2 alongside the in-flight registry.
- **No automated regression test.** The Phase 1 promise — "an invalid sidecar does not block the document" — is only enforced by reading the code. A Playwright network-intercept smoke (per strategy doc line 366) is the right next test investment.

## Verification

- `pnpm run lint` (= `turbo run lint` → `tsc --noEmit` for `@docs-workbench/web` + `py_compile` for `@docs-workbench/api`) — passed. Equivalent to `just lint`; `just` isn't installed in this environment, so the underlying pnpm/turbo command was used directly.
- `pnpm run test:unit` — passed. 101 backend pytest cases green; `@docs-workbench/web` `test` script is currently `tsc --noEmit` (no Vitest suite yet) so it also passed.
- `just smoke` was deliberately skipped per session direction (the strategy doc only requires it before marking a phase "ready," which the project owner gates).
