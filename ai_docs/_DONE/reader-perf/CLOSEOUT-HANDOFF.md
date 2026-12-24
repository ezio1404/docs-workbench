# Reader Performance — Closeout Handoff

One accumulating entry per completed phase. Newest last.

---

## Phase 0 — Measure — closed 2026-06-18

**Outcome:** Decision Gate A decided. Measurement filed at
`ai_docs/performance/2026-06-18-reader-latency.md` (+ raw `…raw.json`).

**Numbers (real `/mnt/c` Architecture vault, headless Chromium, p95):**
cold first-paint **560ms** (n=39, p50 273) · warm-cache paint **274ms** (n=32, p50 205)
· marks hydration **~100ms** (post-paint; the 540ms sweep figure was an artifact)
· prefetch wasteRate **0–0.06**. Render pipeline
(preview mode): `markdownRender` **~0** (pre-warmed) · `markdownDomCommit` **16ms** ·
`highlightRepaint` **~0**.

**Gate A = fetch-bound at the cold tail; NOT render-bound (measured).** Cold p95 ≈ 2×
warm p95; the ~286ms gap is the slow-mount fetch (cold p50 only ~68ms over warm —
penalty lives in the tail). The client markdown pipeline is tens of ms, dwarfed by
the ~270ms paint. → **Do Phase 1** (unconditional; targets the tail). **Drop Phases
2–3** — they optimize a near-free path.

**Correction to my first Phase 0 report (it claimed "dead render telemetry" — wrong):**
the telemetry is **Preview-mode-gated, not dead.** Every `.md` is "editable", so a doc
renders through `EditableDocumentBody`, which mounts the telemetry-bearing Reader **only
in `preview` mode** (`EditableDocumentBody.tsx:245`). The shipped default is **`source`
(CM6)** (`normalizeLayout(null)→"source"`), so my first run measured the CM6 path and the
render metrics were structurally absent. Flip default to `preview` → all three fire
normally; render measured **negligible** (above). Render-bound is decided: **no.**

**Findings that reshape the plan:**

1. **Default open mode is `source` (CM6)** — out of the box a doc opens into the
   editor, not the rendered Reader. The markdown-render path the plan optimizes is
   only hit in Preview mode. Render phases were doubly irrelevant.
2. **Marks hydration is a ~100ms post-paint non-issue** (investigated). The 543ms
   p95 was a sweep-contention measurement artifact; isolated one-at-a-time it is
   p95 112ms — two sidecar fetches (`/api/annotations` + `/api/bookmarks`, off
   `/mnt/c`, overlapped), never blocking document paint. Same slow-mount root cause,
   no dedicated action warranted.
3. **`EditorPreview` (Split mode) renders markdown with no telemetry** — real but
   low-value gap (render ~0/pre-warmed).

**Handoff to Phase 1:** proceed as written (collapse the 4× server stat on the cold
read to 1). After landing, re-run the Phase 0 method **on a genuinely cold mount**
(repeated runs warm the `/mnt/c` page cache) and confirm `cold p95` drops toward
`warm p95`. If it does not, the stat was not the tail cost — believe the number.

**Not done / carried forward:** tab-header switching not separately measured (warm
re-opens cover the same cache path); raw cold-render cost not isolated (irrelevant —
pre-render hides it); marks-hydration tail; optional Split-mode telemetry.

---

## Phase 1 — Collapse redundant server stats — closed 2026-06-18

**Outcome:** A cold `/api/read` stat'd the **same source file 5×** (not 4 — the plan's
grep-for-residual caught a 5th in `document_summary_for`) plus resolved the path through
`safe_path` **twice**. Now: **one** `stat()`, reused everywhere; **one** path resolution.

**Change (surgical, server-only):**
- `vault.py` — `version_token_from_stat(suffix, mtime_ns, size)` extracted as the stat-free
  core; `compute_version_token(path)` is now a 2-line wrapper over it (byte-identical output,
  so annotations/bookmarks/`main.py:563`/tests are untouched). `Vault.read(*, source=None,
  stat=None)` takes one stat and threads `st.st_mtime_ns`/`st.st_size` into the parse cache
  key, the version token, the summary mtime, and the `mtime_ns` field; `document_summary(…,
  mtime_ns)` forwards it so `document_summary_for` (`:627`) skips its fallback stat.
- `main.py` — `reader_file_token` split into a stat half + pure `reader_file_token_from_stat`;
  new `reader_read_etag(rel_path, source, status)` builds the read ETag from an already-taken
  stat. The `/api/read` route resolves+stats the source **once**, builds the ETag from that,
  short-circuits 304, else passes `source`+`stat` into `vault.read` (0 extra fs hits).
  `reader_resource_etag(…, "read")` delegates to `reader_read_etag` → one formula, byte-identical
  cold vs revalidation (a TOCTOU delete between resolve and stat raises `VaultError` → 404, as before).

**Measured (mechanism, instrumented `os.stat` on the source during one cold read):**
source stats **9 → 3** — the 5 content stats collapse to **1**; the double `safe_path`
resolution collapses to **1** (remaining 2 are that single resolution's `exists()`+`is_file()`).

**Verify:** **439 API tests green** (full `apps/api/tests`); `version_token`/`mtime_ns` formula
unchanged; new `test_read_revalidation_returns_304` (cold `200`+ETag → `If-None-Match` `304`,
same ETag) guards the single-stat collapse + the parallel ETag builder. `py_compile` clean
(repo has no `ruff` installed; `just lint` is a `src/`-only template stub, N/A to `apps/api`).

**Carried forward:** the **wall-clock** `coldDocumentFirstPaint.p95` re-run on the real
`/mnt/c` mount — Phase 0's handoff requires a *genuinely cold* mount (repeated runs warm the
9p page cache), which can't be guaranteed mid-session, so it's deferred to a cold-mount
opportunity rather than reported warm/inconclusive. **Attempted 2026-06-18 (inconclusive —
mount warm):** swept `/api/read` `Server-Timing` over 65 docs on the live Phase-1 server →
server-read p95 **~13.9ms**, first-touch ≈ warm, vs Phase 0 cold-paint 560ms — i.e. the 9p
cache was already hot, so cold isn't capturable mid-session (warm read is cheap, consistent
with the fetch-bound-at-cold-*tail* diagnosis). The stat-count proof (9→3) is the direct
mechanism; if a cold-mount p95 later fails to drop, the tail cost was not the stat — believe
the number. Not touched (out of scope): collapsing `safe_path`'s own `exists()`+`is_file()`
into one stat (used everywhere; separate change). **Phases 2–3 stay dropped** (Gate A:
render near-free). Only the Electron in-process read (`zennotes-evolution` Phase 5) remains as
the roadmap ceiling.
