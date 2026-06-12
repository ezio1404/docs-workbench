import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { getReaderResourceCache } from "@/features/reader-cache/readerResourceCacheSingleton";
import type { ReaderResourceCache } from "@/features/reader-cache/readerResourceCacheStore";

export { readerResourceKey } from "@/features/reader-cache/readerResourceCacheStore";
export type {
  DocumentPrefetchPriority,
  MarksCachePatch,
  MarksLoadOutcome,
  ReaderResourceCache,
  ReferrerEntry,
} from "@/features/reader-cache/readerResourceCacheStore";

const ReaderResourceCacheContext = createContext<ReaderResourceCache | null>(null);

export function ReaderResourceCacheProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const cache = useMemo(() => getReaderResourceCache(queryClient), [queryClient]);
  return <ReaderResourceCacheContext.Provider value={cache}>{children}</ReaderResourceCacheContext.Provider>;
}

export function useReaderResourceCache() {
  const context = useContext(ReaderResourceCacheContext);
  if (!context) {
    throw new Error("useReaderResourceCache must be used inside ReaderResourceCacheProvider");
  }
  return context;
}
