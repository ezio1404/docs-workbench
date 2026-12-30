# File-switch latency audit on native Windows (prod and dev builds)

Date: 2026-12-23
Status: Measurement and audit. One rule file changed; no product code changed.
Follow-up: findings 1, 2, 4, 5 and 6 were fixed on 2026-12-24; see
`2026-12-24-file-switch-fixes.md`.
Builds on: `ai_docs/discussions/2026-10-17-product-test-latency-and-category-comparison.md`
(WSL2 numbers) and `ai_docs/discussions/2026-11-02-codemirror-zennotes-file-open-and-render.md`.

## Scope

The owner asked whether file-open speed suffers and asked for each latency
technique to be checked. This is the first measurement on native Windows
(NTFS); earlier numbers came from WSL2.

## Method

- `main` working tree, `vite build` + `vite preview` (:4173), FastAPI on :8787.
- Corpus: a copy of `ai_docs/` (295 `.md`) outside the repo, because
  `GET /api/read` writes `.airead/recents.json` into the vault.
- Headless Chrome 1600×950, real CDP mouse input (move, press, release).
- 12 documents per scenario, spread across file sizes. Time runs from the
  `click` event to the DOM commit that shows the new document.
- ZenNotes was not installed on this machine, so there is no same-machine
  comparison. Its 9–22 ms cached figure is from the 2026-10-17 report.

## Results: click to content, ms (min / p50 / p90 / max)

| Scenario | Editor mode (prod) | Preview mode (prod) | Editor mode (dev, 8 docs) |
|---|---|---|---|
| Cold click, no hover dwell | 58 / 89 / 108 / 122 | 41 / 73 / 93 / 106 | 134 / 148 / 185 / 185 |
| Cold, 150 ms hover before click | 19 / 25 / 30 / 33 | 15 / 24 / 30 / 50 | 47 / 70 / 98 / 98 |
| Warm re-open, same session | 18 / 24 / 30 / 31 | 17 / 25 / 43 / 44 | 47 / 62 / 67 / 67 |
| After reload (HTTP cache, 304) | 25 / 40 / 45 / 45 | 23 / 33 / 41 / 44 | 57 / 91 / 122 / 122 |

Per click (prod, Editor): 2 React commits to content when cached or
hover-prefetched, 7–10 when cold. Cold clicks showed the pending surface 12 of
12 times and made 8 API calls.

API on NTFS (p50, 60 docs): `read` 18.2 ms, `read` with a matching ETag
3.3 ms, `files/content` 4.2, `annotations` 7.3, `bookmarks` 7.2, `backlinks`
2.8, scan 3.4 s cold and 89 ms warm.

## Findings

1. **The read path writes to disk.** `record_recent` takes 16.7 ms p50 in
   isolation, about 90% of the 18 ms `/api/read` request
   (`apps/api/docs_workbench_api/main.py:951`, `recents.py:58`). The server's
   own read work is about 1 ms.
2. **Prefetch pollutes Recents.** After the runs, `recents.json` held
   documents that were never clicked (neighbour prefetches). This is a
   correctness bug, not only a cost.
3. **Hover prefetch works.** 150 ms of hover takes a cold open from 89 ms to
   25 ms. It does not help keyboard navigation or a fast click.
4. **Neighbour prefetch runs on every switch**, including warm ones (2 `read`
   calls), and on a cold switch brings 2 `annotations` and 2 `bookmarks`
   calls with it.
5. **A cold click starts its first request about 45 ms after the click** and
   swaps the body for `ReaderSwitchPendingSurface` (`ReaderPage.tsx:291`).
6. **Still open from the November report:** a new `EditorView` per file
   (`EditorPane.tsx:199`), and `openEditorTab` runs in Preview mode
   (`EditableDocumentBody.tsx:71`).
7. **Cold Preview opens produce 54–77 ms long tasks** (markdown render on the
   main thread).
8. **The dev build costs about 2.5× here, not 15×.** `GOALS.md` guard rail 3
   ("dev ~750 ms") no longer matches this machine. The selection store
   (Track A) removed most of the dev-only cost. Daily launchers still run dev.
9. Not present: tree virtualization (297 rows in the DOM), visible-row
   prefetch, a persisted content store, push file watching, Web Workers, CI,
   and web unit tests.

## Changed files

- `.agents/rules/coding/RULE.md`: added the owner's "No god files" rule.
- This file.

## Verification

Numbers above come from one run per scenario. `pnpm --dir apps/web run build`
passed. API tests were not run in this session.

## Remaining risk

- Single run, headless, one machine. Use the ratios, and rerun before quoting
  absolute numbers.
- The harness (CDP scripts) lives in a temporary folder and is not in `tools/`.
  A committed `perf:switch` budget check is still missing (ROADMAP fast-path
  step 10).
