# Backlinks / scan_fingerprint Performance Closeout

Date: 2026-06-15 (Asia/Manila)
Status: Complete

## Scope

Fixed the "delay when changing files" — slow, repeated `/api/backlinks` requests
(1–3s each, refetched on every doc switch). Investigation found three layered
causes; all addressed:

1. `vault.backlink_index()` rebuilt the whole-vault link graph per request, and
   `resolve_wikilink` re-walked the tree per link pair (O(links × files)).
2. The decisive cost: `scan_fingerprint` (the cache-key computation, run on
   **every** graph endpoint) stat-walks ~220 files, costing ~0.7–1.0s because the
   real vault lives on a slow WSL2 `/mnt/c` OneDrive mount (~1–2.5ms per `stat`).
3. Frontend refetched the slow endpoint on every doc switch (30s `staleTime`, no
   change-based invalidation).

Out of scope (intentional): the CodeMirror editor (already CM6-native per
ADR-010; not the bottleneck — no changes), and eliminating the residual ~1s cold
scan (would need a persistent link index or OS file watcher — see Remaining Risk).

## Changed Files

- `apps/api/docs_workbench_api/vault.py` — `backlink_index_cached` +
  `wikilink_candidates_cached` (`@lru_cache` on the fingerprint) + in-memory
  `_resolve_wikilink_with_candidates`; `resolve_wikilink`/`backlink_index`
  delegate to them; `scan_fingerprint` rewritten as a single `os.scandir` pass
  (byte-identical output, fewer syscalls) wrapped in a short-TTL cache
  (`DOCS_WORKBENCH_FINGERPRINT_TTL_S`, default 1.0s, 0 disables) with
  `invalidate_scan_fingerprint`.
- `apps/api/docs_workbench_api/main.py` — write/move/rename/copy/delete/mkdir
  endpoints call `invalidate_scan_fingerprint(vault.root)` so the user's own
  edits are never stale.
- `apps/web/src/features/connections/useConnectionsData.ts` — connections queries
  `staleTime: Infinity` (fetch once per doc, reuse on revisit).
- `apps/web/src/features/vault/VaultProvider.tsx` — invalidate the `connections`
  query prefix when the 15s fingerprint watch reports real file changes.
- `apps/api/tests/conftest.py` — disable the TTL cache in tests (deterministic
  freshness) + clear residue between tests.
- `apps/api/tests/test_backlinks.py` — index cache-behavior test.
- `apps/api/tests/test_scan_fingerprint_cache.py` — TTL coalescing, expiry, and
  write-endpoint invalidation tests.
- `playwright/backlinks-perf-verification.png` — browser verification screenshot.

## Verification

- `uv run pytest -q` (apps/api) — 437 passed.
- `scan_fingerprint` old-vs-new parity script — byte-identical on the real vault
  (223 entries) and synthetic edge cases (ordering, nested empty dirs,
  unsupported-only dirs, `.airead` exclusion).
- Live backend (`/api/backlinks`, vault on `/mnt/c`): cold first call ~1.0s;
  6 concurrent calls ~6ms each (was ~500ms each); sequential warm <1ms.
- Browser (chrome-devtools): dashboard load fires exactly one `backlinks` request
  for the active doc (burst gone); A→B→A navigation does not refetch A.
- `pnpm run lint` (apps/web, tsc) — passed. `ruff`: only pre-existing F401
  unused-imports (no project ruff config); no new findings.

## Source Of Truth

- Code: `apps/api/docs_workbench_api/vault.py` (`scan_fingerprint` TTL cache +
  `backlink_index_cached`).
- Policy: `docs/3-dev/ai-documentation-policy.md`.

## Remaining Risk

- **Cold-scan floor (~1s):** the first graph request per 1s TTL window still pays
  one full `/mnt/c` stat walk. Irreducible without a persistent on-disk link index
  or an OS file watcher — a candidate `ai_docs/performance/` track if it resurfaces.
- **Eventual consistency:** the TTL means *external* (non-API) edits surface up to
  ~1s late; the user's own edits invalidate immediately, and the 15s client watch
  reconciles. Acceptable; tunable via `DOCS_WORKBENCH_FINGERPRINT_TTL_S`.
