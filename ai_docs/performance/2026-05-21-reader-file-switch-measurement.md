# Reader File Switch Measurement

Date: 2026-05-21T13:18:02.904Z
App: `http://127.0.0.1:5173/reader`
Fixture: `/home/ejanton/personal/projects/finance-suite/ai_docs`
Sample: 14 requested, 14 measured
Requested click delay: 200 ms
Prefetch intent simulation: hover/focus before click
Target filter: all files
Matching targets available: 96

## Summary

Note: this report captured the first-viewport Markdown mounting experiment.
That experiment was later reverted because it appeared to break reader
scrolling. The active reader keeps the rendered Markdown cache and deferred
highlight pass, but no longer uses progressive Markdown mounting or CSS
containment.

| Metric | Count | Avg ms | Min ms | P50 ms | P95 ms | Max ms |
|---|---:|---:|---:|---:|---:|---:|
| Click to active-row ack | 14 | 1.7 | 1.2 | 1.7 | 1.9 | 1.9 |
| Click to URL update | 14 | 0.8 | 0.6 | 0.7 | 1 | 1 |
| Click to document commit | 14 | 0.3 | 0.2 | 0.3 | 0.4 | 0.4 |
| Click to document paint | 14 | 89.2 | 35.8 | 52.3 | 202.7 | 202.7 |
| Markdown render/cache | 7 | 0.5 | 0.1 | 0.1 | 3 | 3 |
| Highlight paint | 7 | 0.5 | 0.1 | 0.3 | 1.5 | 1.5 |
| Read Server-Timing | 15 | 0.5 | 0.3 | 0.4 | 1.8 | 1.8 |
| Annotations Server-Timing | 13 | 2.3 | 1.7 | 2.3 | 3.1 | 3.1 |
| Bookmarks Server-Timing | 13 | 2.5 | 2 | 2.6 | 3 | 3 |
| AI sessions Chrome total | 0 |  |  |  |  |  |

## Per File

| Index | Path | Result | Ack ms | URL ms | Commit ms | Paint ms | Markdown render ms | Highlight ms | Read server ms | Sidecar server ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `ocr-service-ports-inventory.md` | ok | 1.3 | 0.8 | 0.4 | 58.2 | 3 | 0.9 | 0.4 | 4.9 |
| 2 | `paddleocr-lab-ui-pipeline-review-2026-05-14.md` | ok | 1.6 | 0.7 | 0.3 | 54.4 | 0.2 | 0.3 |  | 4.6 |
| 3 | `reader-plan.md` | ok | 1.7 | 0.8 | 0.3 | 193.7 |  | 0.7 |  | 5.1 |
| 4 | `README.md` | ok | 1.6 | 0.7 | 0.3 | 49.7 | 0.1 | 1.5 | 0.3 |  |
| 5 | `00_paddleocr-lab-blueprint/flow-visualization/index.html` | ok | 1.2 | 0.7 | 0.2 | 52.3 |  |  | 0.4 |  |
| 6 | `00_paddleocr-lab-blueprint/01-product-flow.md` | ok | 1.7 | 0.9 | 0.4 | 202.7 | 0.1 |  |  | 4.9 |
| 7 | `00_paddleocr-lab-blueprint/02-tabs-and-columns.md` | ok | 1.6 | 0.7 | 0.3 | 35.8 |  | 0.1 |  | 4.4 |
| 8 | `00_paddleocr-lab-blueprint/03-tab-relationships.md` | ok | 1.9 | 1 | 0.4 | 39.1 | 0.1 |  |  | 4.8 |
| 9 | `00_paddleocr-lab-blueprint/04-extraction-accuracy.md` | ok | 1.8 | 0.7 | 0.3 | 198.6 | 0.1 | 0.1 |  | 4.5 |
| 10 | `00_paddleocr-lab-blueprint/05-local-parse-vs-ai-extraction.md` | ok | 1.7 | 0.8 | 0.3 | 52.8 |  |  |  | 4.8 |
| 11 | `00_paddleocr-lab-blueprint/06-parsed-data-utilization.md` | ok | 1.7 | 0.6 | 0.2 | 40 |  |  |  | 4.7 |
| 12 | `00_paddleocr-lab-blueprint/07-layout-vs-chunks.md` | ok | 1.9 | 0.8 | 0.3 | 195 |  |  |  | 4.9 |
| 13 | `00_paddleocr-lab-blueprint/08-production-blueprint.md` | ok | 1.7 | 0.7 | 0.2 | 39.1 |  | 0.2 |  | 5.5 |
| 14 | `00_paddleocr-lab-blueprint/README.md` | ok | 1.8 | 0.8 | 0.3 | 37.1 | 0.2 |  |  | 5.1 |

## Gates

- clickToAckMs.p95 < 50ms: 1.9ms
- clickToUrlMs.p95 < 50ms: 1ms
- clickToDocumentCommitMs.p95 < 100ms: 0.4ms
- read/annotations/bookmarks Server-Timing p95 < 200ms: read 1.8ms, annotations 3.1ms, bookmarks 3ms
- Console hook-order errors observed: 0

## Interpretation

- The critical intent path passes: active row, URL, and document commit all
  remain under the target.
- API cost is not the bottleneck; read, annotations, and bookmarks
  `Server-Timing` p95 values are all below 4 ms.
- Render-side work is reduced: Markdown render/cache p95 is 3 ms and highlight
  paint p95 is 1.5 ms.
- The strict document-paint gate still fails. Rows 3, 6, 9, and 12 show
  periodic headless frame outliers around 194-203 ms even though markdown render
  and sidecar work stay low.

## Notes

- Ack is the clicked source-tree row becoming active.
- URL and document commit are observed from the browser history/header mutations so delayed polling continuations do not inflate the synchronous intent path.
- Document commit is the reader header path changing to the target document; the old reader body may stay mounted until this point.
- Paint uses the reader runtime document-paint event when available, with the raw next-frame-after-header value retained in JSON as `rawNextPaintAfterHeaderMs`.
- Markdown render/cache and highlight paint rows come from reader runtime perf events observed during hover/focus and click handling for each target.
- Request details include CDP start/response/finish timing plus response-header Server-Timing where the API returned it.
