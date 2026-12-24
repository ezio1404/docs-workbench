# Reader Render & File-Switch Performance — Phase Plan

Date: 2026-06-18
Status: Phase 0 + Phase 1 DONE (2026-06-18). Gate A = **fetch-bound at the cold tail** →
**NOT render-bound (measured)** → Phases 2–3 dropped (render near-free: ~0 pre-warmed, DOM
commit ≤16ms p95; telemetry was Preview-mode-gated, not dead). **Phase 1 landed:** cold
`/api/read` collapsed from **5 source stats + double path-resolution to 1 stat + 1 resolution**
(instrumented `os.stat` on source **9 → 3**); 439 API tests green + a new 304-revalidation
guard. **Remaining:** wall-clock cold-mount p95 re-run (carried forward — needs a genuinely
cold `/mnt/c`), then the Electron in-process read roadmap (`zennotes-evolution` Phase 5).
Measurement: `ai_docs/performance/2026-06-18-reader-latency.md`. See `CHECKLIST.md` /
`CLOSEOUT-HANDOFF.md`.
Origin: 2026-06-18 latency analysis (this session). Every claim is grounded
against the files in **Verified anchors** below — re-check a line before acting
on it.

## Decision summary

- **No rewrite.** The bottlenecks are (a) redundant filesystem `stat()`s on the
  slow `/mnt/c` 9p mount and (b) the render cache dying on reload. Neither is an
  architecture problem. A from-scratch rebuild re-buys already-solved bugs
  (scroll-jank memo, `mtime_ns` JS precision, selection/highlight repaint, WSL
  stat coalescing) for a win reachable surgically.
- **Measure before building.** The perf telemetry is already complete and live:
  `emitReaderPerf` → `installReaderPerfCollector()` (called at `main.tsx:8`) →
  `window.docsWorkbenchReaderPerf.summary()`, which already splits p50/p95 into
  cold (`reason="read"`) / warm (`cache`) / swr. An earlier read of this code
  claimed "nothing aggregates it" — **that was wrong**; correction recorded
  here so it does not propagate.
- **Client-side render caching, not server-side HTML.** The renderer is TS-only
  (obsidian links, bionic reading, copy buttons, mermaid). Re-implementing it in
  Python to cache HTML server-side = two-renderer divergence. Persist the
  existing JS render cache to IndexedDB instead.
- **Phases 2–3 are gated** on Phase 0's numbers. Do not pre-commit to render
  work if the data says fetch-bound.
- The fetch/IPC ceiling lifts only with the **Electron in-process read** already
  scoped as `ai_docs/_DONE/zennotes-evolution` Phase 5 — out of scope here,
  noted as roadmap.

## Phase order

| Phase | Goal | Depends on | Size | Gated? |
|---|---|---|---|---|
| 0 | Measure: read existing `summary()` numbers | — | XS | no (free) |
| 1 | Collapse redundant server `stat()`s (cold read 4→1) | 0 | S | no (unconditional) |
| 2 | Persist render cache to IndexedDB | 0 + Gate A | M | yes |
| 3 | Defer syntax highlighting off the render path | 2 | S | yes |
| R | Electron in-process read | zennotes Phase 5 | — | roadmap only |

**Decision Gate A** (after Phase 0):
- cold p95 ≫ warm p95 **and** `markdownRender` p95 small → **fetch-bound** → do
  Phase 1, then stop (the rest is the Electron roadmap).
- `markdownRender` p95 large → **render-bound** → Phase 1 + Phase 2 (+ maybe 3).
- `markdownDomCommit` or `highlightRepaint` dominate instead → different problem
  → re-scope (the measurement protects against analysis blind spots).

## Status tracking

- `CHECKLIST.md` — per-item source of truth for progress; keep dates/commit refs
  inline there.
- `CLOSEOUT-HANDOFF.md` — one accumulating entry per **completed** phase; create
  on the first closeout (does not exist yet, by design).
- On a phase close: add/refresh the row in
  `ai_docs/_ARCHIVE/tracking/implementation-ledger.md`; file the Phase 0 measurement
  under `ai_docs/performance/` per the AI documentation policy routing table.

## Phases (detail)

### Phase 0 — Measure (XS, free, blocks Gate A)

The collector is already running; this phase reads it, it builds nothing.

1. Run the app; open ~20 docs across **cold** clicks (palette / keyboard, no
   hover), **warm** re-opens, and tab switches.
2. DevTools console: `window.docsWorkbenchReaderPerf.summary()` and
   `copy(window.docsWorkbenchReaderPerf.exportJson())`.
3. Record `coldDocumentFirstPaint.p95`, `markdownRender.p95`,
   `warmCacheDocumentPaint.p95`, `markdownDomCommit.p95`,
   `highlightRepaint.p95`, and prefetch `wasteRate` into a note under
   `ai_docs/performance/`.

→ **verify:** the four p95 values above are non-null; Gate A is decidable.

### Phase 1 — Collapse redundant server stats (S, unconditional)

The same file is `stat()`-ed **4×** on a cold read; on the 9p mount the code's
own comment (`vault.py:504`) names stat the dominant cost:
`vault.py:826` (parse cache key), `vault.py:906` (mtime_ns field),
`vault.py:98` (version token via `read()` line 905), `main.py:157`
(`reader_file_token`, via the route's etag at `main.py:648`).

1. One `os.stat()` at the top of `Vault.read()` (`vault.py:887`); thread
   `st_mtime_ns`/`st_size` into `parse_document_cached`, derive `version_token`
   from it, reuse it for the `mtime_ns` field.
2. On the **cold** route branch (no `If-None-Match` match) build the ETag from
   `read()`'s result; keep the pre-read etag stat **only** on the revalidation
   branch (it gates the 304). Net: cold read 4→1, revalidation stays 1.
3. Grep the read path for residual `.stat()` (e.g. inside `document_summary`)
   and fold any in.

→ **verify:** `apps/api/tests/test_vault.py` + `test_file_ops.py` green;
`ReadResult.mtime_ns`/`version_token` byte-identical for a fixture; revalidation
still returns `304`, cold open returns `200` + ETag. Re-run Phase 0 →
`coldDocumentFirstPaint.p95` drops on the real mount (if it does not, stat was
not the bottleneck — believe the number).

### Phase 2 — Persist render cache to IndexedDB (M, gated: render-bound)

`renderCache` (`index.ts:828`, limit 30 at `:827`) is in-memory and dies on
reload; no IndexedDB exists anywhere (grep-confirmed). Keys already embed a
content hash (`renderCacheKey`, `:854`) so persisted entries self-invalidate on
edit.

1. Native IndexedDB L2 (one object store: key = `renderCacheKey`, value = html;
   ~40 lines, **no new dependency**). The existing Map stays L1; render stays
   synchronous.
2. Async-hydrate the Map from IDB once at startup; write-through to IDB on each
   render miss (fire-and-forget). A render before hydration just misses →
   recomputes → persists (correct, not a bug).
3. Bound the store (LRU by last-access; pick a persistent limit, e.g. 200).

→ **verify:** reload the page, reopen a doc rendered before reload →
`markdown_render_ms` fires with `reason="cache"` (`cacheHit` true, sourced from
IDB). IDB failure silently degrades to today's behavior.

### Phase 3 — Defer syntax highlighting (S, gated: render still dominates)

highlight.js runs synchronously inside the fence render (`highlightCodeHtml`,
`index.ts:99`) and is usually the largest synchronous slice for never-seen docs.

1. Emit plain escaped `<code>` during render; highlight each block in
   `requestIdleCallback` after paint, swapping inner HTML per block.

→ **verify:** `markdownRender.p95` drops; code blocks still receive `hljs-*`
classes post-paint (DOM assertion + eyeball); theme recolor still works (already
CSS-var driven, `index.ts:95`).

### Roadmap (not this plan) — Electron in-process read

If Gate A says fetch/IPC-bound, the real ceiling is the HTTP→Python hop over 9p,
which lifts only with the in-process file read scoped as `zennotes-evolution`
Phase 5. A planned migration, not a rebuild; no client code in this plan touches
it.

## Deliberately NOT doing (ponytail cut list)

- ❌ Build a perf aggregator — **exists and is installed** (`main.tsx:8`).
- ❌ Render HTML in Python / SQLite HTML column — two-renderer divergence tar
  pit. Client IDB instead (Phase 2).
- ❌ Viewport virtualization — zero measured giant-doc pain.
- ❌ Web Worker render — parse-cache + pre-render already hide most of it;
  revisit only if Phase 3 is insufficient.
- ❌ Any full rewrite — bottleneck is filesystem + sync-render, not architecture.

## Verified anchors (file:line — grounding; re-check before editing)

Client:
- `apps/web/src/main.tsx:8` — `installReaderPerfCollector()` call (telemetry live).
- `apps/web/src/features/reader-cache/readerPerfCollector.ts:169` — `summarizeReaderPerf`; `:210` install; `window.docsWorkbenchReaderPerf.summary()`.
- `apps/web/src/features/reader-cache/readerPerf.ts` — `emitReaderPerf`, `ReaderPerfKind`.
- `apps/web/src/lib/markdown/index.ts:827` — `RENDER_CACHE_LIMIT = 30`; `:828` `renderCache` Map; `:854` `renderCacheKey`; `:869` `renderMarkdownWithMetadata`; `:99` `highlightCodeHtml`.
- `apps/web/src/features/reader/useReaderMarkdownRender.ts` — synchronous render inside `useMemo`.
- `apps/web/src/features/reader/useReaderPrefetch.ts` — prefetch-on-hover + idle `preRenderMarkdown`.
- No IndexedDB usage anywhere in `apps/web/src` (grep-confirmed).

Server:
- `apps/api/docs_workbench_api/vault.py:887` — `Vault.read()`; stats at `:826`, `:906`, `:98` (via `:905`); `:493` `parse_document_cached` LRU; `:504` slow-mount comment.
- `apps/api/docs_workbench_api/main.py:639` — `/api/read` route; `:648` etag call; `:169` `reader_resource_etag`; `:157` `reader_file_token` (`.stat()`).
- Tests: `apps/api/tests/test_vault.py`, `apps/api/tests/test_file_ops.py`.
