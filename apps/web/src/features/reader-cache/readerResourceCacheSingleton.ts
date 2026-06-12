import type { QueryClient } from "@tanstack/react-query";

import {
  createReaderResourceCache,
  type ReaderResourceCache,
} from "@/features/reader-cache/readerResourceCacheStore";

// Process-level reader resource cache. One ETag table, one in-flight map, one
// prefetch scheduler. The React provider was the only constructor before
// Phase 6.3; this singleton accessor lets non-React callers (router loaders)
// read the same instance through the existing peek methods
// (`getDocument`, `getMarks`, `getMemory`) — those do not acquire referrers.
// Referrer-acquiring reads (`loadDocument`, `loadMarks`) remain reserved for
// React consumers mounted under `ReaderResourceCacheProvider`.
let singleton: ReaderResourceCache | null = null;

export function getReaderResourceCache(queryClient: QueryClient): ReaderResourceCache {
  if (!singleton) singleton = createReaderResourceCache(queryClient);
  return singleton;
}

// Test escape hatch. Production code must not call this.
export function resetReaderResourceCacheForTests() {
  singleton = null;
}
