#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "apps/web/src/features/reader-cache/readerMarksPrefetch.ts"), "utf8").replace(/\r\n/g, "\n");

const required = [
  [
    "export const READER_MARKS_PREFETCH_CONCURRENCY = 4",
    "reader marks prefetches must stay below the browser HTTP/1.1 socket pool width",
  ],
  [
    "const readerMarksPrefetchQueue:",
    "reader marks prefetches must use a shared queue rather than per-call fan-out",
  ],
  [
    "function runLimitedReaderMarksPrefetch",
    "reader marks prefetches must pass through the shared concurrency limiter",
  ],
  [
    "activeReaderMarksPrefetches < READER_MARKS_PREFETCH_CONCURRENCY",
    "the limiter must compare active work with the configured cap",
  ],
  [
    "marksPromise ||= runLimitedReaderMarksPrefetch",
    "each document's annotations/bookmarks query pair must share one limited marks load",
  ],
];

const failures = [];

for (const [token, message] of required) {
  if (!source.includes(token)) failures.push(`missing required token: ${token} (${message})`);
}

if (failures.length > 0) {
  console.error("Reader marks prefetch concurrency policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Reader marks prefetch concurrency policy check passed.");
