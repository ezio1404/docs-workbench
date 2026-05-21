# Reader File Switch Measurement

Date: 2026-05-21T13:18:33.303Z
App: `http://127.0.0.1:5173/reader`
Fixture: `/home/ejanton/personal/projects/finance-suite/ai_docs`
Sample: 10 requested, 4 measured
Requested click delay: 200 ms
Prefetch intent simulation: hover/focus before click
Target filter: root files only
Matching targets available: 4

## Summary

Note: this report captured the first-viewport Markdown mounting experiment.
That experiment was later reverted because it appeared to break reader
scrolling. The active reader keeps the rendered Markdown cache and deferred
highlight pass, but no longer uses progressive Markdown mounting or CSS
containment.

| Metric | Count | Avg ms | Min ms | P50 ms | P95 ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|
| Click to active-row ack | 4 | 1.6 | 1.3 | 1.5 | 1.9 | 1.9 |
| Click to URL update | 4 | 0.7 | 0.6 | 0.7 | 0.8 | 0.8 |
| Click to document commit | 4 | 0.3 | 0.2 | 0.3 | 0.4 | 0.4 |
| Click to document paint | 4 | 81.3 | 39.3 | 41.3 | 187 | 187 |
| Markdown render/cache | 3 | 1 | 0.1 | 0.1 | 2.8 | 2.8 |
| Highlight paint | 4 | 0.8 | 0.2 | 0.7 | 1.7 | 1.7 |
| Read Server-Timing | 5 | 0.7 | 0.3 | 0.4 | 2.2 | 2.2 |
| Annotations Server-Timing | 4 | 2.4 | 2 | 2.2 | 3 | 3 |
| Bookmarks Server-Timing | 4 | 2.2 | 1.9 | 2.1 | 2.4 | 2.4 |
| AI sessions Chrome total | 0 |  |  |  |  |  |

## Per File

| Index | Path | Result | Ack ms | URL ms | Commit ms | Paint ms | Markdown render ms | Highlight ms | Read server ms | Sidecar server ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `ocr-service-ports-inventory.md` | ok | 1.3 | 0.7 | 0.4 | 57.7 | 2.8 | 0.7 | 0.4 | 4.6 |
| 2 | `paddleocr-lab-ui-pipeline-review-2026-05-14.md` | ok | 1.5 | 0.6 | 0.2 | 41.3 | 0.1 | 0.2 |  | 4.4 |
| 3 | `reader-plan.md` | ok | 1.7 | 0.8 | 0.3 | 187 | 0.1 | 0.7 |  | 4.9 |
| 4 | `README.md` | ok | 1.9 | 0.8 | 0.3 | 39.3 |  | 1.7 | 0.3 |  |

## Gates

- clickToAckMs.p95 < 50ms: 1.9ms
- clickToUrlMs.p95 < 50ms: 0.8ms
- clickToDocumentCommitMs.p95 < 100ms: 0.4ms
- read/annotations/bookmarks Server-Timing p95 < 200ms: read 2.2ms, annotations 3ms, bookmarks 2.4ms
- Console hook-order errors observed: 0

## Interpretation

- The intent and commit path is fast: active row, URL, and reader header commit
  are all under the target by a wide margin.
- Backend resources are not the limiting factor; read, annotations, and
  bookmarks `Server-Timing` p95 values are all below 4 ms.
- Markdown render/cache and highlight paint were low in this experimental run.
- The strict document-paint gate still failed because one headless frame
  callback outlier on `reader-plan.md` pushed root-file p95 to 187 ms.

## Notes

- Ack is the clicked source-tree row becoming active.
- URL and document commit are observed from the browser history/header mutations so delayed polling continuations do not inflate the synchronous intent path.
- Document commit is the reader header path changing to the target document; the old reader body may stay mounted until this point.
- Paint uses the reader runtime document-paint event when available, with the raw next-frame-after-header value retained in JSON as `rawNextPaintAfterHeaderMs`.
- Markdown render/cache and highlight paint rows come from reader runtime perf events observed during hover/focus and click handling for each target.
- Request details include CDP start/response/finish timing plus response-header Server-Timing where the API returned it.
