# ADR-002: Reader Resource ETag And SWR

**Date:** 2026-05-16
**Status:** Accepted

---

## Context

Phase 4 added changed-path invalidation, frontend `reader-perf` events, and
backend `Server-Timing` headers for reader resource endpoints. The reader can
now paint warm cache entries immediately, but cached entries had no cheap
freshness check. A full `/api/read-bundle` remains gated because this workspace
does not yet have representative cold-open p95 measurements proving that three
parallel reader requests are the bottleneck.

The next safe Phase 5 slice is cache freshness, not request bundling.

---

## Decision

Add HTTP conditional request support to the four reader resource GET endpoints:

- `GET /api/read`
- `GET /api/annotations`
- `GET /api/bookmarks`
- `GET /api/ai/memory`

Each endpoint emits:

- `ETag`
- `Cache-Control: private, max-age=0, must-revalidate`
- `Server-Timing`

Each endpoint honors `If-None-Match` and returns `304 Not Modified` with no body
when the resource token matches.

The frontend reader cache stores ETags beside cached reader values. Cache hits
still paint immediately, then the cache performs a background conditional
revalidation. A `304` keeps the cache entry. A `200` replaces the cache entry
and, for the mounted reader document or visible side panels, reconciles the UI.

`/api/read-bundle` is intentionally not added in this decision.

---

## Reasons

- Preserves the current fast warm-paint behavior.
- Adds freshness without converting first open into a blocking multi-resource
  waterfall.
- Keeps optional sidecars independent; an annotation or bookmark problem still
  cannot block document reading.
- Makes the HTTP contract explicit before relying on browser or frontend cache
  behavior.
- Avoids a bundle endpoint until Phase 4 metrics prove it is worth the added
  partial-response contract.

---

## Alternatives Considered

| Option | Why rejected |
|--------|-------------|
| Build `/api/read-bundle` now | The integrated strategy gates it on measured cold-open p95, and those measurements are not available yet. |
| Use browser default caching only | The app needs local filesystem freshness, explicit 304 handling, and React cache reconciliation. |
| Revalidate only `/api/read` | Marks and memory are separate cached resources and can become stale independently through `.airead` sidecar edits. |
| Use content hashes for every ETag | Metadata tokens are cheaper for local files and already align with the fingerprint watcher. |

---

## Consequences

**Positive:**
- Warm cache reads remain instant while stale entries can be refreshed in the
  background.
- The backend can short-circuit unchanged reader resources with `304`.
- The frontend can report `swr_not_modified` and `swr_revalidated` through the
  existing `reader-perf` event stream.

**Negative / Trade-offs:**
- Cache entries now carry HTTP metadata in addition to data values.
- Background revalidation can update the mounted document after initial paint,
  so reader state must keep latest-wins checks.
- ETags are based on file metadata, not full response-body hashes.

**Risks:**
- Filesystems with coarse or unusual mtime behavior could miss a change if size
  also stays identical.
- The full unit suite currently times out in this sandbox after collection, so
  targeted backend route tests and TypeScript checks are the reliable proof for
  this phase.
