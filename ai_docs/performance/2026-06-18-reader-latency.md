# Reader Latency — Phase 0 Measurement

Date: 2026-06-18 (Asia/Manila)
Status: Complete — Decision Gate A decided (render-side re-measured after a
methodology correction; see "Correction" below)
Plan: `ai_docs/_ONGOING/reader-perf/` (Phase 0)
Evidence: `2026-06-18-reader-latency.raw.json` (source-mode run),
`2026-06-18-reader-latency-preview-mode.raw.json` (preview-mode run, all metrics live)

## Method

Drove the live app (web `:5173` → API `:8787`) in a headless Chromium against the
**real slow mount** vault `/mnt/c/Users/Ezio/OneDrive/Documents/Architecture and
Infra Study` (53 markdown leaves). Read the already-installed collector
`window.docsWorkbenchReaderPerf.summary()`. Cold/warm separated by reloading with
cache ignored (drops in-memory `readerCache` + JS render cache + HTTP cache), then
opening every doc once via real tree-leaf clicks (no hover) + paced warm re-opens.

## Correction (important)

The **first run defaulted to "source" (CM6) editor mode** — the shipped default
(`normalizeLayout(null) → "source"`, `editorPersistence.ts`). Every `.md` is
"editable" (`isEditablePath` = `.md`/`.txt`), so an opened doc renders through
`EditableDocumentBody`, which mounts the telemetry-bearing **Reader only in
`preview` mode** (`EditableDocumentBody.tsx:245`). In source mode the doc is CM6
source; in split mode it is a separate `EditorPreview` (uninstrumented). So in the
source-mode run, `markdown_render_ms` / `markdown_dom_commit_ms` /
`highlight_repaint_ms` emitted **zero events — not because the instrumentation is
dead, but because that render path was never mounted.** Verified: flip default to
`preview`, reopen, and all three fire normally. The render numbers below are from a
**preview-mode** re-run.

## Numbers (p50 / p95 / max, ms)

Document paint (true-cold figures from the first, OS-page-cache-cold run; later
re-runs warm the `/mnt/c` page cache and understate cold):

| Measurement | n | p50 | p95 | max |
|---|---:|---:|---:|---:|
| `coldDocumentFirstPaint` (server read) | 39 | 273 | **560** | 868 |
| `warmCacheDocumentPaint` (client cache) | 32 | 205 | **274** | 435 |

Render pipeline (preview-mode run, all metrics live):

| Measurement | n | p50 | p95 | max |
|---|---:|---:|---:|---:|
| `markdownRender` | 71 | 0 | **0** | 0 |
| `markdownDomCommit` | 71 | 6 | **16** | 21 |
| `highlightRepaint` | 216 | 0 | 0 | 1 |
| `marksHydration` (sidecar, post-paint) — sweep run | 19 | 111 | 543 | 543 |
| `marksHydration` — **isolated re-measure** (real) | 5 | 101 | **112** | 112 |

Prefetch wasteRate **0–0.06** across runs (efficient). All 71 `markdownRender`
events were `reason="cache"` — the idle pre-render (`useReaderPrefetch` →
`preRenderMarkdown`) warms the render cache before the open click, so render is
**never on the critical path** in practice; raw cold-render cost was not isolated
(and does not matter for Gate A — pre-render hides it either way).

## Reading

1. **Not render-bound — now measured, not inferred.** The on-critical-path client
   markdown cost is `markdownRender` ~0 (pre-warmed) + `markdownDomCommit` ≤21ms +
   `highlightRepaint` ~0 = **tens of ms, dwarfed by the ~270ms document paint.**
   Phases 2–3 (persist render cache / defer highlight) optimize a path that is
   already near-free.
2. **Fetch tail is the document-paint cost.** True-cold p95 (560) vs warm p95 (274):
   the ~286ms gap is the `/mnt/c` server fetch (cold p50 is only ~68ms over warm —
   the penalty lives in the p95 tail, exactly Phase 1's 4×-stat target).
3. **Default open mode is "source" (CM6).** Out of the box a doc opens into the
   editor, not the rendered Reader — so the markdown-render path the plan optimizes
   is **only hit in Preview mode.** This further deflates the render phases.
4. **Marks hydration is ~100ms, not a tail (investigated).** The 543ms p95 in the
   sweep run was a **measurement artifact** — the rapid 50-doc sweep saturated the
   main thread, inflating the wall-clock delta around `loadMarks`. Re-measured one
   doc at a time, settled: **p95 112ms** (and 3/8 docs were already prefetch-cached →
   no hydration at all). `marks_hydration_ms` is the two sidecar fetches
   (`GET /api/annotations` + `/api/bookmarks`, each reading
   `.airead/{annotations,bookmarks}/<path>.json` off `/mnt/c`, ~60-90ms cold,
   overlapped) and it runs **post-paint** — it never blocks the document appearing.
   Same slow-mount root cause as the document fetch (so it rides along with any mount
   mitigation), but **no dedicated action is warranted.**
5. **`EditorPreview` (Split mode) renders markdown with no telemetry** — a real but
   low-value blind spot (render is ~0/pre-warmed; Split is an editing mode).

## Decision Gate A — verdict

**Fetch-bound at the cold tail → do Phase 1 (unconditional). NOT render-bound
(measured) → Phases 2–3 stay GATED OUT.**

- **Phase 1 (collapse redundant server stats): proceed.** Targets the cold p95 tail
  (documented 4× stat on the 9p mount). Re-run this measurement after on a
  genuinely cold mount; expect cold p95 to fall toward warm p95.
- **Phases 2–3: do not do.** Render pipeline is near-free on the critical path
  (render pre-warmed, DOM commit ≤21ms, highlight ~0). Persisting the render cache
  or deferring highlight optimizes nothing the user waits on.
- **Out of scope but flagged:** default source-mode reframing; `EditorPreview`
  telemetry gap (small). (The marks-hydration "tail" was investigated and is a
  ~100ms post-paint non-issue — sweep artifact, see Reading #4.)

## Verify (Phase 0 exit)

- ✅ Gate A decided: fetch-bound cold tail → Phase 1; render phases out (now
  data-backed, render measured negligible).
- ✅ All four key p95 values non-null **once measured in the matching mode**:
  cold/warm paint (source-default run) + `markdownRender`/`markdownDomCommit`
  (preview run). The earlier null render metrics were a mode mismatch, not dead
  instrumentation — corrected here.

## Phase 1 wall-clock re-run — attempted 2026-06-18 (inconclusive: mount warm)

Re-ran against the live Phase-1 server (`uvicorn --reload` on `:8787`, serving the
uncommitted Phase-1 code) by sweeping `/api/read` over all 65 docs and reading the
`Server-Timing: read;dur` header — the pure server read path Phase 1 changed, with no
browser/paint noise. Tool: `/tmp/reader_perf_serverread.py` (throwaway, stdlib only).

| Pass | n | p50 | p95 | max |
|---|---:|---:|---:|---:|
| first-touch (parse-cold) | 65 | 7.5 | **13.9** | 14.7 |
| warm (parse-cached) | 65 | 6.6 | **13.6** | 15.0 |

**Inconclusive for the cold-tail claim — the `/mnt/c` mount is fully warm.** Server read
is ~14ms p95 vs the Phase 0 cold *paint* p95 of 560ms: the 9p page cache is hot (the
running server + scan + prior session warmed it), so this is not the genuinely-cold mount
Phase 0's handoff requires. On a warm mount Phase 1's stat-collapse is expected to be
negligible — and it is: first-touch ≈ warm (~14ms both), because cached stats cost
microseconds. The cold benefit (each removed stat = one ~ms 9p round-trip) only shows on
a cold mount.

**What it does confirm:** the server read path is cheap when cached (~14ms p95), consistent
with "fetch-bound at the cold *tail*" — the 560ms lives in cold 9p round-trips, not warm
reads. The stat-count mechanism proof (9→3) remains the primary evidence for Phase 1; a
wall-clock cold confirmation still needs a fresh-boot / cache-cold `/mnt/c` (not forceable
mid-session — `drop_caches` needs root and won't reliably clear the Windows/OneDrive-side
cache).
