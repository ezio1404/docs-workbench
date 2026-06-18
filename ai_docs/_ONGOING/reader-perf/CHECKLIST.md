# Reader Performance — Master Checklist

Source of truth for execution status. Derived from `README.md` in this folder;
if the two disagree, fix the drift before working. When a phase completes, check
its closeout box here **and** append its entry to `CLOSEOUT-HANDOFF.md` (create
that file on the first closeout).

Legend: `[ ]` not started · `[x]` done. Keep per-item notes inline (dates,
commit refs). Phases 2–3 stay unchecked until **Decision Gate A** routes to them.
IMPORTANT: IF ALL NON-GATED-OUT ITEMS ARE COMPLETE, inform.

---

## Phase 0 — Measure (XS, free, blocks Gate A)

- [ ] Open ~20 docs: cold (palette/keyboard, no hover), warm re-opens, tab switches
- [ ] Capture `window.docsWorkbenchReaderPerf.summary()` + `exportJson()`
- [ ] Record p95 for `coldDocumentFirstPaint`, `markdownRender`, `warmCacheDocumentPaint`, `markdownDomCommit`, `highlightRepaint`, prefetch `wasteRate`
- [ ] File the numbers under `ai_docs/performance/YYYY-MM-DD-reader-latency.md`
- [ ] **Gate A decided:** fetch-bound (→ Phase 1, stop) / render-bound (→ 1+2[+3]) / other (→ re-scope) — record verdict here
- [ ] Verify: the four key p95 values are non-null and Gate A is decidable
- [ ] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

## Phase 1 — Collapse redundant server stats (S, unconditional)

- [ ] One `os.stat()` at top of `Vault.read()` (`vault.py:887`); thread `mtime_ns`/`size` to `parse_document_cached`, derive `version_token`, reuse for the `mtime_ns` field
- [ ] Cold route branch builds ETag from `read()` result; keep the pre-read etag stat only on the revalidation (304) branch (`main.py:648`)
- [ ] Grep read path for residual `.stat()` (e.g. `document_summary`) and fold any in
- [ ] Verify: `test_vault.py` + `test_file_ops.py` green; `ReadResult.mtime_ns`/`version_token` byte-identical for a fixture; `304` on revalidation, `200`+ETag on cold
- [ ] Verify: re-run Phase 0 → `coldDocumentFirstPaint.p95` drops on the mount (else stat was not the bottleneck — record that)
- [ ] Implementation-ledger row added
- [ ] **Closeout:** entry in `CLOSEOUT-HANDOFF.md`; README status updated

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
