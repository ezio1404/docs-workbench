# L1–L2–L3 Cache Invalidation Seam

Date: 2026-05-22
Status: Discussion / design input needed
Related: `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md`, `BE-PLAN.md`, `DB-PLAN.md`

---

## What this document is

A detailed design discussion of the invalidation seam across all three cache tiers:

- **L1** — Browser (TanStack Query in-memory cache)
- **L2** — SQLite (per-vault `.airead/index/search.sqlite3`, durable local)
- **L3** — Postgres (optional, remote, scalable)

The FE upgrade plan (Phases 2–6) built L1. BE P0.2 / DB Phase 1 will build L2. DB Phase 3 will build L3. The invalidation seam is the connective tissue that makes the three layers act as a coherent system rather than three independent stores.

---

## Current state

| Layer | What exists today | What's missing |
|---|---|---|
| L1 Browser | TanStack Query wired for `/api/agents`, `/api/ai/sessions`, `/api/search`, `/api/scan`; reader cache prefetch hit-rate guards in place | No server-push invalidation; relies on stale-while-revalidate only |
| L2 SQLite | `search_index.py` builds an in-memory FTS5 table; `@lru_cache(maxsize=32)` keyed on vault-level `ScanFingerprint` | No durable file; queries use `LIKE` not `MATCH`; full rebuild on any file change |
| L3 Postgres | Not started | Everything |
| File watcher | Not started (BE Phase E-22 planned) | API cannot currently observe file changes without an explicit scan request |
| SSE push to browser | Exists for AI streaming; SSE envelope defined (F-23) | Not yet used for file-change events |

The gap: today the browser only learns about file changes when it explicitly polls or refetches. There is no propagation path from disk → L2 → L1 that doesn't require user action.

---

## The three sub-seams

The full invalidation chain breaks into three distinct seams, each with its own design surface.

```
Disk (source of truth)
  │
  ▼  [Sub-seam 1: disk → API]
API server (FastAPI)
  │
  ├──▶ L2 SQLite  [Sub-seam 2: API → SQLite]
  │
  └──▶ L1 Browser [Sub-seam 3: API → Browser]
              │
              └──▶ L3 Postgres  [async promotion: L2 → L3]
```

### Sub-seam 1 — Disk → API

**How does the API learn that a file changed?**

Two triggers exist or are planned:

1. **Explicit scan** (`POST /api/vaults/{vault}/scan`) — user or FE triggers a full rescan. Already implemented. Produces a `ScanFingerprint`.
2. **File watcher** (`GET /api/vaults/{vault}/watch`, BE Phase E-22) — opt-in SSE stream; the API observes `inotify`/`watchdog` events and emits `change` events over SSE. **Not yet implemented.**

Without the watcher, the API is pull-only. The watcher makes it push-capable.

**Design surface for sub-seam 1:**

- The watch event shape must be decided before implementing either the watcher or the browser handler. A proposed minimal envelope:

  ```json
  {
    "type": "file_change",
    "payload": {
      "vault_id": "...",
      "rel_path": "docs/foo.md",
      "change_kind": "modified" | "created" | "deleted" | "renamed",
      "mtime_ns": 1716075600123456789,
      "size": 4096,
      "old_rel_path": null
    },
    "ts": 1716075600.123
  }
  ```

  This reuses the F-23 SSE envelope (`{type, payload, ts}`), so the FE reducer already knows the shape.

- **Batch events**: a `git checkout` that changes 50 files should produce one batched event (or a `vault_rescan` event), not 50 individual `file_change` events.

---

### Sub-seam 2 — API → SQLite (L2)

**How does L2 stay in sync with disk?**

Today: vault-level `ScanFingerprint` triggers full rebuild. After P0.2, the plan is per-row incremental updates keyed by `(rel_path, mtime_ns, size)`.

Invalidation modes:

| Trigger | L2 action |
|---|---|
| Explicit scan (`POST /api/vaults/{vault}/scan`) | Walk all rows; for each changed `(mtime_ns, size)`, delete + reinsert; for deleted files, delete row |
| File watcher event (`file_change`) | Targeted: update only the affected `rel_path` row |
| Schema version bump (P0.2 migration) | Full rebuild from disk once, then switch to incremental |

**Key correctness issue — fingerprint granularity:**

The current `ScanFingerprint` is vault-level (one hash for everything). After P0.2, invalidation is per-row. This means a single file change no longer rebuilds the entire index. But it also means a file that changed twice between scans (with the same final mtime+size by coincidence) could go undetected.

The DB-PLAN §8 mitigation: extend the row key to `(rel_path, mtime_ns, size, xxhash_partial)` where `xxhash_partial = xxhash(first_64KB || last_64KB)`. Cheap (<1ms), catches same-mtime edits and `git checkout` with content-unchanged files.

---

### Sub-seam 3 — API → Browser (L1)

**How does the browser know to invalidate its TanStack Query cache?**

This is the hardest sub-seam because the browser is passive — it doesn't observe the filesystem directly.

Four possible mechanisms:

#### Option A — Polling (stale-while-revalidate)

TanStack Query's built-in `staleTime` / `refetchInterval`. The browser refetches on a timer.

- **Pro**: Zero new infrastructure; already partially in place.
- **Con**: Staleness window = refetch interval. A 10s interval means the user sees stale search results for up to 10s after a file changes. A 1s interval hammers the API.
- **Best for**: Low-change vaults where near-real-time is not needed.

#### Option B — SSE push from file watcher (recommended path)

The FE subscribes to `GET /api/vaults/{vault}/watch`. The server emits `file_change` events. The FE maps events to TanStack Query invalidations.

- **Pro**: Near-real-time (<500ms); reuses F-23 envelope; no WebSocket complexity; fits existing SSE infrastructure.
- **Con**: Requires BE Phase E-22 (file watcher) to land first; SSE connection must stay alive; reconnect logic needed.
- **Best for**: Default behavior once the watcher exists.

The mapping from file event to query keys needs to be explicit. A routing table (not implicit logic):

```
file_change (modified/created) → invalidate:
  - qk.documents.list(vaultId)
  - qk.documents.detail(vaultId, relPath)
  - qk.reader.document(vaultId, relPath)
  - qk.search.results(vaultId, *) — all search queries for this vault

file_change (deleted) → invalidate:
  - qk.documents.list(vaultId)
  - qk.documents.detail(vaultId, relPath)
  - qk.reader.document(vaultId, relPath)
  - qk.search.results(vaultId, *)

file_change (renamed) → invalidate old + new rel_path
```

#### Option C — ETag / version token header (defense-in-depth layer)

Every document read response already returns `(mtime_ns, size)` fingerprint data. Adding an `ETag` header is cheap and enables conditional `GET` requests (`If-None-Match`). The server returns `304 Not Modified` if the document hasn't changed.

- **Pro**: Prevents the browser from acting on a cache entry it already knows is valid; reduces bandwidth; works even without SSE.
- **Con**: Still pull-based; doesn't push invalidation to the browser.
- **Best for**: Complement to Option B, not a replacement. Use as the fallback when the SSE connection drops.

#### Option D — BroadcastChannel for multi-tab propagation

When one tab triggers a scan and receives new data, other tabs remain stale. `BroadcastChannel` (Web API) lets the active tab broadcast invalidation events to sibling tabs.

- **Pro**: Solves multi-tab staleness without a server round-trip.
- **Con**: Only propagates within the same origin, same browser; does not replace server push.
- **Best for**: Complement to Option B for multi-tab scenarios.

---

### Async promotion — L2 → L3

When Postgres is engaged (`DOCSWB_SEARCH_BACKEND=pgvector`):

- L2 SQLite is updated synchronously during scan.
- L3 Postgres is promoted asynchronously (via the job queue or a background task after scan completes).
- L1 does not wait for L3 promotion; it reads from the API which reads from whichever backend is configured.
- **Conflict resolution**: L2 is always the source of truth. Postgres receives from L2, not the other way around. The `POST /api/admin/migrate-to-postgres` migration goes L2 → L3; rollback goes L3 → L2 is a manual export.

---

## Failure modes and edge cases

| Scenario | Risk | Mitigation |
|---|---|---|
| SSE connection drops | Browser misses file change events; L1 stays stale | On reconnect, issue a forced refetch of affected query keys; fall back to ETag polling while disconnected |
| File changes faster than scan (high-frequency writes) | L2 row gets reindexed on every change | Debounce: coalesce file events within a 500ms window before triggering L2 update |
| `git checkout` changes 50+ files | 50 individual SSE events flood the browser | Emit one `vault_rescan` event instead; browser invalidates all search + document query keys |
| L2 SQLite file corrupted or deleted | L2 returns no results; L1 goes stale | API detects missing schema version row; triggers full rebuild from disk; emits `index_rebuild_started` / `index_rebuild_complete` events |
| L3 Postgres out of sync with L2 | Cross-vault queries return stale data | L3 promotion is idempotent; replaying the promotion job reconciles; row-count diff validation after promotion |
| User edits file externally (not via app) | App doesn't know until next scan or watcher event | If watcher is active: notified within ~500ms. If watcher is off: stale until next explicit scan |
| Multiple browser tabs open same vault | Tab A triggers scan; Tab B still has stale L1 | `BroadcastChannel` from Tab A broadcasts invalidation to Tab B |
| API server not running | L1 serves whatever is in stale TanStack Query cache | TanStack Query `staleTime` + explicit offline indicator in the UI; do not silently serve stale data as current |
| Vault root path changes or vault is remounted | All L2 rows are keyed by `rel_path` which is relative to vault root; still valid | `vault_id` is derived from root path token; remounting changes the `vault_id`; full rebuild on first scan |

---

## Suggestions

1. **Define the invalidation message shape before implementing anything.** The watch event envelope (Sub-seam 1) should be locked before writing the watcher or the browser handler. Otherwise the FE and BE drift into incompatible shapes and need a seam fix later.

2. **Build the query key → invalidation routing table as a static map, not scattered logic.** A single file (`apps/web/src/lib/cacheInvalidation.ts` or similar) that maps `file_change` event → `queryClient.invalidateQueries(...)` calls. This makes the routing auditable and testable.

3. **Add `ETag` to document read responses in P0.2** (cheap, one header). It does not require the watcher. It gives the browser a way to avoid acting on a stale cache hit even before SSE is wired up.

4. **Make the file watcher opt-in, but default-on.** Some vaults are large network shares where inotify is unreliable or expensive. Let the user disable it per-vault via `<vault>/.airead/config.yaml → watch: false`.

5. **Coalesce batch file events at the API layer** before emitting to the browser. The watcher should debounce within a 500ms window and collapse many changes into a single `vault_rescan` event above a threshold (e.g. >10 files changed).

6. **Design the L1 → offline degradation story now** rather than at Phase 8. TanStack Query has a built-in `networkMode` option (`'online'`, `'always'`, `'offlineFirst'`). Deciding the mode now prevents the optimistic UI work in Phase 8 from needing a refactor.

7. **Use `BroadcastChannel` for multi-tab invalidation** as a cheap complement to SSE. The active tab that received an SSE event broadcasts to siblings. No server involvement.

8. **Postgres promotion should be a job, not a synchronous step.** After L2 is updated, enqueue a `postgres_sync` job in the job ledger (`.airead/jobs/jobs.sqlite3`). The job runner promotes changed rows to L3 asynchronously. This keeps the scan path fast.

---

## Open questions — decisions needed before implementation

### Architecture

1. **What is the acceptable staleness window for search results?**
   - Sub-second (requires SSE watcher + aggressive invalidation)
   - ~5 seconds (polling at 5s interval acceptable)
   - Manual refresh only (user hits "Rescan" when they know files changed)
   - Different answer for different content types (document body vs. search index vs. annotations)?

2. **Is the file watcher opt-in or the default transport for L1 invalidation?**
   If opt-in: what is the default behavior when the watcher is off? Polling? ETag-only?

3. **Who owns the L1 invalidation routing table?**
   - Option A: the FE owns it entirely (receives raw file-change events, maps to query keys)
   - Option B: the API mediates (emits pre-computed "invalidate these query key patterns" events rather than raw file events)
   - Option B is safer (the API knows what query keys exist); Option A is more flexible

4. **How does L3 Postgres learn about L2 invalidations?**
   - Async promotion via job queue (recommended)
   - Synchronous write-through (L2 and L3 updated together in the scan path — high latency risk)
   - Periodic reconciliation job (simpler, but larger staleness window for L3)

### Correctness

5. **What happens to L1 TanStack Query entries that are currently in-flight when an invalidation arrives?**
   - Cancel and restart the in-flight request?
   - Let it complete and then re-invalidate?
   - Mark it stale and let the next access trigger a refetch?

6. **Should document reads carry a `version_token` in the query key itself (not just the response)?**
   For example: `qk.reader.document(vaultId, path, versionToken)`. This makes the L1 cache self-invalidating — a new version token from the server produces a cache miss automatically, without needing an explicit `invalidateQueries` call. Trade-off: more cache entries accumulate if the token changes frequently.

7. **How is the `xxhash_partial` fingerprint extension (DB-PLAN §8) scoped?**
   - Always on (adds ~0.5ms per file per scan)
   - Opt-in via `<vault>/.airead/config.yaml`
   - Only on WSL2/NTFS vaults (auto-detected)

### Operational

8. **What is the SSE reconnect strategy for the file watcher?**
   - Exponential backoff with a cap?
   - On reconnect, does the client re-request the full index diff, or just start receiving new events?
   - How long does the server buffer missed events (if at all)?

9. **How do we handle the gap between app open and first scan completing?**
   If the user opens the app after 3 hours away, L2 may be stale. Does the app show a "stale data" indicator, trigger a background scan silently, or block the UI?

10. **What is the L2 rebuild story if `search.sqlite3` is deleted or corrupted?**
    The API detects missing schema version row → triggers full rebuild. Should this be surfaced to the user (progress indicator on `/indexing`) or silent? This connects directly to FE Phase 7 (indexing status page).

---

## Recommended next steps

Before implementing the file watcher (BE Phase E-22) or the browser SSE subscriber:

1. **Decide questions 1 and 3** (staleness tolerance + routing table ownership). These gate the SSE event shape.
2. **Lock the `file_change` event envelope** (proposed above). Add it to `BE-PLAN.md` F-23 section.
3. **Land `ETag` on document reads in P0.2** as a cheap staleness signal that works today without SSE.
4. **Write the query key → invalidation routing table** as a design artifact before coding the watcher or the FE subscriber.

---

## Related files

- `ai_docs/_ONGOING/upgrade-plan/BE-PLAN.md` — Phase E-22 (file watcher), Phase F-23 (SSE envelope)
- `ai_docs/_ONGOING/upgrade-plan/DB-PLAN.md` — §8 fingerprint/cache key policy
- `ai_docs/_ONGOING/upgrade-plan/BE-DB-FOUNDATION-PLAN.md` — sequencing for P0.2
- `ai_docs/_ONGOING/upgrade-plan/FE-PLAN.md` — Phase 7 (operational routes), Phase 8 (optimistic UI)
- `apps/web/src/lib/queryClient.ts` — singleton QueryClient (threaded into router context in the seam slice)
- `apps/api/docs_workbench_api/search_index.py` — current L2 implementation (P0.2 target)
