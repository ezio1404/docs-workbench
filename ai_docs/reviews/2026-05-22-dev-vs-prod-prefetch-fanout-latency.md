# Review: Dev vs Prod Reader Prefetch Fan-out Latency

Date: 2026-05-22 (Asia/Manila)
Status: Findings only — no code changes applied
Reviewer: Claude (Opus 4.7), via Chrome DevTools MCP against the running dev server

## Scope

User reported that the `/api/read`, `/api/annotations`, `/api/bookmarks`
prefetch fan-out completes in ~10 ms per request when served from the
`pnpm build` artifact, but takes 200+ ms per request under `pnpm dev`.
This review verifies the bottleneck against a live dev server.

Out of scope: applying the fix, modifying prefetch concurrency,
changing the Vite or uvicorn configuration.

## Setup

- Dev server: `pnpm dev` (Vite 6 on `:5173`, uvicorn `--reload` on `:8787`),
  as configured in `apps/web/package.json` and `apps/api/package.json`.
- Browser: Playwright-bundled Chromium (148) launched headless with
  `--remote-debugging-port=9222`, driven via the chrome-devtools MCP.
- Vault: `/home/ejanton/personal/projects/docs-workbench/ai_docs`
  (178 documents — Linux-native disk, not a `/mnt/c` mount).
- Vite proxy under test: `apps/web/vite.config.ts:13` — `/api` → `127.0.0.1:8787`.

## Evidence

### Run 1 — 15 parallel requests (5 docs × {read, annotations, bookmarks})

| Metric (ms) | min | p50 | max | avg |
|---|---|---|---|---|
| Stalled / queued | 1.5 | 14.3 | 41.0 | 16.3 |
| TTFB | 7.9 | 15.9 | 31.7 | 18.1 |
| Total | 10.8 | 38.3 | 51.5 | 35.1 |

`Server-Timing` from the API for the first three responses:
`read;dur=0.61`, `annotations;dur=8.82`, `bookmarks;dur=15.71`.

Stall climbs in clean waves of 6 (rows 0–5 ≈ 2 ms; 6–11 ≈ 14–34 ms;
12–14 ≈ 38–41 ms), matching the HTTP/1.1 6-connection-per-origin cap.

### Run 2 — A/B at 90 parallel requests (30 docs × 3 resources)

| Path | Wall (ms) | p50 stall | p50 TTFB | p50 total |
|---|---|---|---|---|
| Same-origin via Vite proxy (`/api/...`) | 311 | 154 | 21 | 173 |
| Cross-origin direct to `:8787` | 302 | n/a* | n/a* | 160 |

`*` Browser zeroes intermediate timing fields for cross-origin
responses because the FastAPI app does not emit `Timing-Allow-Origin`.
`fetchStart` → `responseEnd` is still valid; wall time and `total`
columns are apples-to-apples.

## Findings

1. **The API is not the bottleneck.** p50 TTFB is 21 ms; the
   FastAPI handlers themselves report sub-1 ms to ~16 ms via
   `Server-Timing`. uvicorn `--reload` adds startup cost only.
2. **Browser HTTP/1.1 connection-pool queueing dominates.** At 90
   parallel calls, 6-socket cap × ~20 ms TTFB ≈ 300 ms wall — both
   runs land there. The stall component (p50 = 154 ms) is the
   request waiting for a free socket, not the API serving slowly.
3. **Same-origin proxy is not the main amplifier in steady state.**
   With the page otherwise idle, proxy vs direct were within 3 % of
   each other. The proxy hurts when the page is also pulling
   unbundled ESM modules / HMR pings through the same 6 sockets —
   which is exactly what happens during a fresh dev load and
   explains the 200+ ms the user sees in practice.
4. **The 10 ms numbers in the user's screenshot are the first wave
   of 6** plus a smaller fan-out (~15 reqs). Prod bundles eliminate
   the module-load contention; HTTP/1.1 still caps at 6 sockets, but
   those sockets are dedicated to API traffic.

## Recommendations

In rough priority order; none applied as part of this review.

1. **Cap prefetch concurrency.** Limit deferred prefetch to ~4
   in-flight requests so visible work never head-of-line-blocks
   behind background fan-out. Suggested seams:
   - `apps/web/src/features/reader-cache/readerMarksPrefetch.ts:24`
   - `apps/web/src/features/reader/useReaderPrefetch.ts:200-213`
2. **Enable HTTP/2 on the dev server.** Configure `server.https` plus
   `vite-plugin-mkcert` in `apps/web/vite.config.ts`. HTTP/2
   multiplexes — kills the 6-socket cap entirely. Cheapest behavior
   fix if (1) is not enough.
3. **Emit `Timing-Allow-Origin: *` from the API** (in
   `apps/api/docs_workbench_api/main.py` CORS middleware). Lets
   DevTools and `PerformanceResourceTiming` show stalled/TTFB
   breakdown when the bundled frontend talks cross-origin to the
   API during prod.

## Source Of Truth

- Vite proxy config: `apps/web/vite.config.ts:13`
- API handlers and `Server-Timing` emit: `apps/api/docs_workbench_api/main.py:99-160, 305-468`
- Prefetch fan-out: `apps/web/src/features/reader/useReaderPrefetch.ts`,
  `apps/web/src/features/reader-cache/readerMarksPrefetch.ts`
- Raw timing captures (transient): `/tmp/dev-timings.json`,
  `/tmp/ab-timings.json` — discarded after this review.

## Remaining Risk

- The 200+ ms case under real cold load was not measured directly;
  the steady-state A/B reproduces the queueing mechanism but at
  ~170 ms p50. Module-load + HMR contention plausibly accounts for
  the extra ~30 ms but was not separately quantified.
- The Windows-mounted vault path (`/mnt/c/...`) the user's
  screenshot referenced was not located locally, so vault-side disk
  cost on WSL2 cross-mounts is not covered by this review.
