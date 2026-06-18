# Reader Performance — Master Checklist

Source of truth for execution status. Derived from `README.md` in this folder;
if the two disagree, fix the drift before working. When a phase completes, check
its closeout box here **and** append its entry to `CLOSEOUT-HANDOFF.md` (create
that file on the first closeout).

Legend: `[ ]` not started · `[x]` done. Keep per-item notes inline (dates,
commit refs). Phases 2–3 stay unchecked until **Decision Gate A** routes to them.
IMPORTANT: IF ALL NON-GATED-OUT ITEMS ARE COMPLETE, inform.

---

## Phase 0 — Measure (XS, free, blocks Gate A) — DONE 2026-06-18

- [x] Open ~20 docs: cold (palette/keyboard, no hover), warm re-opens, tab switches
      — 53 leaves opened cold via real tree clicks (no hover) + 18 warm re-opens on
      the real `/mnt/c` Architecture vault; tab-header switching not separately run
      (warm re-opens exercise the same cache path).
- [x] Capture `window.docsWorkbenchReaderPerf.summary()` + `exportJson()`
      — raw store saved: `ai_docs/performance/2026-06-18-reader-latency.raw.json` (521 events).
- [x] Record p95 for `coldDocumentFirstPaint`, `markdownRender`, `warmCacheDocumentPaint`, `markdownDomCommit`, `highlightRepaint`, prefetch `wasteRate`
      — cold p95 **560** (n=39), warm p95 **274** (n=32), marks **~100** (isolated; 540 was a sweep artifact), wasteRate **0–0.06**.
      Render pipeline (Preview mode): `markdownRender` **~0** (pre-warmed), `markdownDomCommit`
      **16**, `highlightRepaint` **~0**. (First run showed 0 render events — measured in the
      shipped-default `source`/CM6 mode where the Reader isn't mounted; **not dead instrumentation** —
      re-measured in Preview mode. See note "Correction".)
- [x] File the numbers under `ai_docs/performance/2026-06-18-reader-latency.md`
- [x] **Gate A decided:** **fetch-bound at the cold tail → Phase 1 (unconditional), then stop.**
      **NOT render-bound (measured):** markdown render pipeline is near-free on the critical
      path → **drop Phases 2–3**. Side findings: default open mode is `source`/CM6;
      `EditorPreview` Split render uninstrumented (minor). (Marks-hydration "~540ms tail"
      investigated → ~100ms post-paint non-issue; the 540ms was a sweep artifact.)
- [x] Verify: the four key p95 values are non-null and Gate A is decidable
      — ✅ All non-null **once measured in the matching editor mode** (cold/warm from the
      source-default run; `markdownRender`/`markdownDomCommit` from the Preview run). The
      earlier null render metrics were a mode mismatch, not dead instrumentation — corrected.
- [x] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

## Phase 1 — Collapse redundant server stats (S, unconditional) — DONE 2026-06-18

- [x] One `os.stat()` at top of `Vault.read()` (`vault.py:887`); thread `mtime_ns`/`size` to `parse_document_cached`, derive `version_token`, reuse for the `mtime_ns` field
      — `read(*, source=None, stat=None)` stats once; `version_token_from_stat()` extracted (stat-free core; `compute_version_token` now wraps it, byte-identical for all other callers); `document_summary(…, mtime_ns)` threaded so `document_summary_for` skips its own stat.
- [x] Cold route branch builds ETag from `read()` result; keep the pre-read etag stat only on the revalidation (304) branch (`main.py:648`)
      — route now resolves+stats the source **once**, builds the ETag from that stat via new `reader_read_etag()`, and hands `source`+`stat` into `vault.read()` (0 extra). `reader_resource_etag(…, "read")` delegates to the same builder → byte-identical, no divergence. `reader_file_token` split into stat + pure `reader_file_token_from_stat`.
- [x] Grep read path for residual `.stat()` (e.g. `document_summary`) and fold any in
      — found the residual: `document_summary_for` (`vault.py:627`) stat'd the source a **5th** time; folded in via the threaded `mtime_ns`.
- [x] Verify: `test_vault.py` + `test_file_ops.py` green; `ReadResult.mtime_ns`/`version_token` byte-identical for a fixture; `304` on revalidation, `200`+ETag on cold
      — **439 API tests green** (full suite); `version_token`/`mtime_ns` formula unchanged (extracted, not altered); new `test_read_revalidation_returns_304` asserts cold 200+ETag → revalidation 304 with the same ETag.
- [ ] Verify: re-run Phase 0 → `coldDocumentFirstPaint.p95` drops on the mount (else stat was not the bottleneck — record that)
      — **mechanism proven** (not wall-clock yet): instrumented `os.stat` count on the **source file** during one cold `/api/read` dropped **9 → 3** (5 content stats → 1; double `safe_path` resolution → 1; residual 2 are the single `safe_path` `exists()`+`is_file()`). **Wall-clock p95 re-run carried forward** — the Phase 0 handoff requires a *genuinely cold* `/mnt/c` mount (repeated runs warm the 9p page cache); can't be guaranteed mid-session, so deferred to a cold-mount opportunity rather than reported warm/inconclusive.
      **Attempted 2026-06-18 (inconclusive — mount warm):** swept `/api/read` `Server-Timing` over 65 docs on the live Phase-1 server → server-read p95 **~13.9ms** (first-touch ≈ warm) vs Phase 0 cold-paint p95 560ms ⇒ the 9p cache was already hot, so cold isn't capturable mid-session. Warm read is cheap (consistent with fetch-bound-at-cold-*tail*); on a warm mount the stat-collapse is expectedly negligible. Mechanism proof (9→3) stands as primary; cold wall-clock confirmation still needs a fresh-boot `/mnt/c`. See the perf-doc addendum.
- [x] Implementation-ledger row added
- [x] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

## Phase 2 — Persist render cache to IndexedDB (M, GATED: render-bound)

- [ ] Native IndexedDB L2: one object store, key = `renderCacheKey`, value = html; no new dependency
- [ ] Map stays L1, render stays sync; async-hydrate Map from IDB once at startup
- [ ] Write-through to IDB on each render miss (fire-and-forget); render-before-hydration just recomputes
- [ ] Bound the store (LRU by last-access, persistent limit e.g. 200)
- [ ] Verify: reload page, reopen a pre-reload doc → `markdown_render_ms` fires with `reason="cache"` (`cacheHit` from IDB)
- [ ] Verify: IDB failure silently degrades to today's behavior
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

## Phase 3 — Defer syntax highlighting (S, GATED: render still dominates after Phase 2)

- [ ] Render plain escaped `<code>`; highlight each block in `requestIdleCallback` after paint, swapping inner HTML per block (`index.ts:99`)
- [ ] Verify: `markdownRender.p95` drops; code blocks get `hljs-*` classes post-paint (DOM assertion + eyeball); theme recolor still works
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

## Roadmap (tracked elsewhere)

- [ ] Electron in-process read — owned by `ai_docs/_ONGOING/zennotes-evolution` Phase 5; only relevant if Gate A = fetch-bound. Not actioned here.
