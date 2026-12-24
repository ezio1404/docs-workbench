#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8").replace(/\r\n/g, "\n");
}

const marksProvider = read("apps/web/src/features/marks/MarksProvider.tsx");
const aiChatProvider = read("apps/web/src/features/ai/AIChatProvider.tsx");
const readerLifecycle = read("apps/web/src/features/reader/useReaderLifecycle.ts");
const readerRoute = read("apps/web/src/routes/ReaderRoute.tsx");
const readerRouteLoader = read("apps/web/src/routes/readerRouteLoader.ts");
const readerCacheStore = read("apps/web/src/features/reader-cache/readerResourceCacheStore.ts");
const readerSidecarQueryBridge = read("apps/web/src/features/reader-cache/readerSidecarQueryBridge.ts");
const readerPerf = read("apps/web/src/features/reader-cache/readerPerf.ts");
const readerPerfCollector = read("apps/web/src/features/reader-cache/readerPerfCollector.ts");

const required = [
  [marksProvider, ".loadMarks(", "MarksProvider must keep marks loading in the deferred provider lane"],
  [marksProvider, "qk.reader.annotations", "MarksProvider must consume reader annotation Query data when seeded"],
  [marksProvider, "qk.reader.bookmarks", "MarksProvider must consume reader bookmark Query data when seeded"],
  [marksProvider, "queryClient.getQueryData<Annotation[]>", "MarksProvider must read loader-seeded annotation Query data"],
  [marksProvider, "queryClient.getQueryData<Bookmark[]>", "MarksProvider must read loader-seeded bookmark Query data"],
  [marksProvider, "sidecar_hydration_started", "MarksProvider must emit sidecar hydration start metrics"],
  [marksProvider, "marks_hydration_ms", "MarksProvider must preserve marks hydration duration metrics"],
  [aiChatProvider, "qk.reader.memory", "AIChatProvider must consume reader memory Query data when seeded"],
  [aiChatProvider, "queryClient.getQueryData<AIMemoryReadResult | null>", "AIChatProvider must read loader-seeded memory Query data"],
  [readerCacheStore, "removeReaderSidecarQueries", "reader cache invalidation must clear mirrored sidecar Query keys"],
  [readerSidecarQueryBridge, "qk.reader.annotations", "reader cache sidecar Query bridge must know the annotation Query key it invalidates"],
  [readerSidecarQueryBridge, "qk.reader.bookmarks", "reader cache sidecar Query bridge must know the bookmark Query key it invalidates"],
  [readerSidecarQueryBridge, "qk.reader.memory", "reader cache sidecar Query bridge must know the memory Query key it invalidates"],
  [readerPerf, '"sidecar_hydration_started"', "reader perf event union must include sidecar hydration start"],
  [readerPerfCollector, "sidecarHydrationStarted", "reader perf summary must expose sidecar hydration starts"],
];

const forbidden = [
  [readerLifecycle, "loadMarks", "reader document open path must not block on marks"],
  [readerLifecycle, "loadMemory", "reader document open path must not block on memory"],
  [readerRoute, "getAnnotations", "ReaderRoute must not fetch annotations directly"],
  [readerRoute, "getBookmarks", "ReaderRoute must not fetch bookmarks directly"],
  [readerRoute, "getAiMemory", "ReaderRoute must not fetch AI memory directly"],
  [readerRoute, "loadMarks", "ReaderRoute must not block on marks"],
  [readerRoute, "loadMemory", "ReaderRoute must not block on memory"],
  [readerRouteLoader, "getAnnotations", "reader route loader must not fetch annotations directly"],
  [readerRouteLoader, "getBookmarks", "reader route loader must not fetch bookmarks directly"],
  [readerRouteLoader, "getAiMemory", "reader route loader must not fetch AI memory directly"],
  [readerRouteLoader, "loadMarks", "reader route loader must not block on marks"],
  [readerRouteLoader, "loadMemory", "reader route loader must not block on memory"],
];

const failures = [];

for (const [source, token, message] of required) {
  if (!source.includes(token)) failures.push(`missing required token: ${token} (${message})`);
}

for (const [source, token, message] of forbidden) {
  if (source.includes(token)) failures.push(`forbidden token present: ${token} (${message})`);
}

if (failures.length > 0) {
  console.error("Reader sidecar deferred policy check failed:");
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log("Reader sidecar deferred policy check passed.");
