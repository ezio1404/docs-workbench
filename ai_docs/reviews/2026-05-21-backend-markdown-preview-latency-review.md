# Review: Backend Markdown Preview Latency

Date: 2026-05-21 (Asia/Manila)
Status: Findings only — no edits applied
Reviewer: Claude (Opus 4.7), live verification at user request

## Scope

Verified the `/api/read` backend-rendered Markdown preview path against
the running stack (API on `127.0.0.1:8787`, web on `127.0.0.1:5173`),
using `/home/ejanton/personal/projects/finance-suite/ai_docs` as the
fixture vault (96 documents, 35 assets).

Source files under review:

- `apps/api/docs_workbench_api/markdown_preview.py`
- `apps/api/docs_workbench_api/main.py` (`/api/read` integration and
  `Server-Timing`)
- `apps/web/scripts/markdown-render-worker.mjs`
- `apps/web/src/features/reader-cache/renderedMarkdownCache.ts`

Companion closeout: `ai_docs/closeouts/2026-05-21-backend-markdown-preview.md`.

Out of scope: design changes, FE click-path measurement, deletion of the
FE fallback renderer.

## Method

1. Registered the fixture vault via `POST /api/scan`.
2. Drove `GET /api/read` with `curl` for cold, warm, and `If-None-Match`
   paths against `README.md` and `ocr-service-ports-inventory.md`.
3. Reimplemented the FE `contextSignature` algorithm in Node and
   compared against the BE-emitted `rendered_html_context_key`.
4. Sampled 20 markdown documents twice (cold + warm) via Node `fetch`,
   parsing `Server-Timing` for `read`, `read_etag`, `read_parse`,
   `read_rendered_html_render`, and `read_rendered_html_cache`.

## Findings — Latency

Sample: 20 markdown documents, 2 passes (cold + warm), single client,
loopback.

| Phase | cold (first hit) | warm (cache hit) |
| --- | --- | --- |
| `/api/read` total (`Server-Timing.read`) | p50 5.87 / p95 8.84 / max 12.16 ms | p50 3.58 / p95 4.06 / max 4.19 ms |
| Preview render (worker) | p50 5.80 / p95 11.85 ms | — |
| Preview cache lookup | — | p50 3.36 / p95 3.80 ms |
| File parse | p50 0.08 ms | p50 0.07 ms |
| ETag compute | p50 0.06 ms | p50 0.06 ms |
| Wall (client → server → client) | p50 7.14 / p95 12.33 / max 14.52 ms | p50 4.73 / p95 5.48 / max 5.57 ms |

Slowest cold preview renders:

```
11.85 ms  raw=39.8 KB  html=69.3 KB   paddleocr-lab-ui-pipeline-review-2026-05-14.md
 8.59 ms  raw=32.4 KB  html=100.6 KB  __research/2026-05-06-ph-receipt-ocr-pipeline-research.md
 7.76 ms  raw=22.1 KB  html=100.6 KB  00_paddleocr-lab-blueprint/02-tabs-and-columns.md
 7.47 ms  raw=8.0 KB   html=20.4 KB   00_paddleocr-lab-blueprint/01-product-flow.md
 7.43 ms  raw=30.6 KB  html=90.5 KB   __research/2026-05-06-ocr-idp-technology-research.md
```

## Findings — Payload

- Raw Markdown body: mean 15.7 KB, max 39.8 KB.
- Response including `rendered_html`: mean 43.0 KB, max 100.6 KB.
- HTML/raw ratio: p50 2.55x, p95 3.82x, max 4.56x.

Raw `content` is retained in the response alongside `rendered_html`, so
the payload growth is additive on top of the prior contract.

## Findings — Correctness

- BE-emitted `rendered_html_context_key` matches the FE-recomputed
  signature byte-for-byte (177 chars, doc-sig `96:6p7n5c`, asset-sig
  `35:1kh6eiz`). The FE consumer will therefore accept the BE HTML in
  practice — no silent fallback to FE render.
- Both `markdown` and `obsidian` renderers are covered by
  `MARKDOWN_PREVIEW_RENDERERS` and both produce `rendered_html`.
- `If-None-Match` 304 path returns `Server-Timing: read; read_etag`
  with no preview entry (correct — client already has the HTML).
- Invalid `path` and invalid `vault_id` return clean `400` responses;
  the worker process survives both.
- Rendered HTML contains zero `<script>` tags; quote characters in code
  blocks are entity-encoded.
- Persistent worker survives across all requests (single PID).

## Verdict

The change is operationally clean — correctness, fallback, caching, and
the FE consumer contract all hold. The **latency story is
neutral-to-slightly-negative** on cold reads and **payload-negative**
across the board:

- `/api/read` cold time grew by ~3–12 ms (the preview step).
- Warm cache hits still cost ~3–4 ms (cache lookup is not free).
- The FE renderer p95 was ~3 ms in the 2026-05-21 root-file click
  closeout, so the BE is paying 3–12 ms server-side to save ~3 ms
  client-side. Net wall-clock is roughly even, slightly worse cold.
- Response payload is 2.55–4.56x larger than the raw-only contract.

What the change *does* deliver:

- Parse + sanitize work moves off the browser main thread, where it
  competed with paint/layout. The number of milliseconds saved on the
  main thread is small (~3 ms), but they are saved at the worst time.
- The BE LRU cache (256 entries) is shared across browser tabs and
  sessions. A second tab opening the same document gets a 3 ms BE
  cache hit instead of a 3 ms FE render — same number, different
  process.
- The persistent Node worker avoids Node startup per request.

What it does **not** deliver:

- The document paint p95 (~187 ms in the latest closeout) is
  unchanged. That is the actual bottleneck on the click path and this
  change does not touch it.

## Remaining Concerns

- **First render after API restart is not warmed for a real document.**
  `warm_markdown_preview_worker` only `start()`s the worker; it does
  not pre-render `README.md` or the most-recently-opened path. The
  first cold render after restart costs ~12 ms even though the worker
  process is up.
- **`select.select` is POSIX-only.** `markdown_preview.py:98` will not
  work on Windows directly (WSL is fine). Worth a one-line note if the
  API ever needs Windows-native support.
- **`_js_fnv1a` UTF-16 parity is untested for astral characters.** The
  fixture vault has no astral characters in paths, so the BE↔FE key
  parity probe only covers BMP. The algorithms look equivalent on
  inspection but a unit test with an emoji-bearing path or vault id
  would lock the contract in.
- **Payload size growth is not bounded.** A 4.56x ratio against a
  100 KB raw doc would already produce a ~450 KB response. There is
  no per-document size cap or opt-out from the preview field on the
  wire.

## Suggested Follow-ups

1. Pre-render at least one document (the most-recently-opened, or
   `README.md` if known) inside `warm_markdown_preview_worker` so the
   first user-facing read is a cache hit.
2. Add a regression test for `_js_fnv1a` against a string containing
   an astral character (e.g. `"📄/notes.md"`).
3. Decide whether large documents should opt out of `rendered_html`
   (size threshold) and fall back to FE render to cap payload growth.
4. Re-run the reader file-switch CDP harness with the BE preview path
   enabled to confirm or refute the predicted "neutral wall-clock,
   small main-thread saving" result end-to-end.

## Source Of Truth

- `ai_docs/closeouts/2026-05-21-backend-markdown-preview.md`
- `ai_docs/performance/2026-05-21-reader-root-file-click-latency.md`
- `docs/context/current.md`
