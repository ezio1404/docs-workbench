#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

const cacheStore = read("apps/web/src/features/reader-cache/readerResourceCacheStore.ts");
const perfModule = read("apps/web/src/features/reader-cache/readerPerf.ts");
const perfCollector = read("apps/web/src/features/reader-cache/readerPerfCollector.ts");
const documentTree = read("apps/web/src/components/DocumentTree.tsx");
const readerPrefetchHook = read("apps/web/src/features/reader/useReaderPrefetch.ts");
const readerLifecycle = read("apps/web/src/features/reader/useReaderLifecycle.ts");

const required = [
  [perfModule, '"prefetch_hit"', "reader perf union must include prefetch_hit"],
  [perfModule, '"prefetch_waste"', "reader perf union must include prefetch_waste"],
  [perfModule, '"prefetch_cancelled"', "reader perf union must include prefetch_cancelled"],
  [perfModule, '"markdown_render_ms"', "reader perf union must include markdown_render_ms"],
  [perfModule, '"markdown_dom_commit_ms"', "reader perf union must include markdown_dom_commit_ms"],
  [perfModule, '"highlight_repaint_ms"', "reader perf union must include highlight_repaint_ms"],
  [perfCollector, "prefetchByReason", "reader perf summary must aggregate prefetch outcomes by reason"],
  [perfCollector, "wasteRate", "reader perf summary must expose a prefetch waste rate"],
  [perfCollector, "markdownRender", "reader perf summary must expose markdown render timing"],
  [perfCollector, "markdownDomCommit", "reader perf summary must expose Markdown DOM commit timing"],
  [perfCollector, "highlightRepaint", "reader perf summary must expose highlight repaint timing"],
  [
    cacheStore,
    'emitDocumentPrefetchEvent(activeDocumentPrefetch, "prefetch_hit", "in-flight")',
    "in-flight prefetch consumption must emit prefetch_hit",
  ],
  [
    cacheStore,
    'emitDocumentPrefetchEvent({ path, reason: completedPrefetchReason, vaultId }, "prefetch_hit", "cache")',
    "cache-resident prefetch consumption must emit prefetch_hit from getDocument",
  ],
  [
    cacheStore,
    "completedDocumentPrefetches.set(job.cacheKey, job.reason)",
    "completed prefetches must record their originating reason for hit-rate attribution",
  ],
  [
    documentTree,
    "onMouseEnter={() => onPrefetch?.(node.path as string)}",
    "document tree row hover must trigger the prefetch intent callback",
  ],
  [
    documentTree,
    "onFocus={() => onPrefetch?.(node.path as string)}",
    "document tree row focus must trigger the prefetch intent callback",
  ],
  [
    readerPrefetchHook,
    "readerCache.prefetchDocument(vaultId, path, { priority, reason })",
    "useReaderPrefetch must forward intent to the reader cache prefetch surface",
  ],
  [
    readerPrefetchHook,
    "scheduleMarkdownPrerender(path)",
    "intent prefetch must schedule idle Markdown prerender",
  ],
  [
    readerLifecycle,
    "readerCache.getDocument(selectedVaultId, path)",
    "reader open path must read through readerCache.getDocument so cache-resident prefetches emit prefetch_hit",
  ],
];

const failures = [];

for (const [source, token, message] of required) {
  if (!source.includes(token)) failures.push(`missing required token: ${token} (${message})`);
}

if (failures.length > 0) {
  console.error("Reader prefetch hit-rate policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Reader prefetch hit-rate policy check passed.");
