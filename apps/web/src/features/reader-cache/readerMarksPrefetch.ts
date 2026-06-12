import type { QueryClient } from "@tanstack/react-query";

import type { ReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import type { Annotation, Bookmark } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

const READER_MARKS_STALE_TIME_MS = 30 * 1000;
export const READER_MARKS_PREFETCH_CONCURRENCY = 4;

type MarksOutcome = Awaited<ReturnType<ReaderResourceCache["loadMarks"]>>;

let activeReaderMarksPrefetches = 0;
const readerMarksPrefetchQueue: Array<() => void> = [];

function drainReaderMarksPrefetchQueue() {
  while (activeReaderMarksPrefetches < READER_MARKS_PREFETCH_CONCURRENCY) {
    const run = readerMarksPrefetchQueue.shift();
    if (!run) return;
    activeReaderMarksPrefetches += 1;
    run();
  }
}

function runLimitedReaderMarksPrefetch<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    readerMarksPrefetchQueue.push(() => {
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          activeReaderMarksPrefetches = Math.max(0, activeReaderMarksPrefetches - 1);
          drainReaderMarksPrefetchQueue();
        });
    });
    drainReaderMarksPrefetchQueue();
  });
}

function seedReaderCacheFromQueries(
  queryClient: QueryClient,
  readerCache: ReaderResourceCache,
  vaultId: string,
  path: string,
) {
  const annotations = queryClient.getQueryData<Annotation[]>(qk.reader.annotations(vaultId, path));
  const bookmarks = queryClient.getQueryData<Bookmark[]>(qk.reader.bookmarks(vaultId, path));
  if (annotations !== undefined || bookmarks !== undefined) {
    readerCache.setMarks(vaultId, path, { annotations, bookmarks });
  }
}

export function prefetchReaderMarks(
  queryClient: QueryClient,
  readerCache: ReaderResourceCache,
  vaultId: string,
  path: string,
) {
  seedReaderCacheFromQueries(queryClient, readerCache, vaultId, path);
  let marksPromise: Promise<MarksOutcome> | null = null;
  const loadMarks = () => {
    marksPromise ||= runLimitedReaderMarksPrefetch(() => readerCache.loadMarks(vaultId, path));
    return marksPromise;
  };

  void Promise.all([
    queryClient.prefetchQuery({
      queryKey: qk.reader.annotations(vaultId, path),
      queryFn: async () => {
        const outcome = await loadMarks();
        if (outcome.annotations.error) throw outcome.annotations.error;
        return outcome.annotations.data;
      },
      staleTime: READER_MARKS_STALE_TIME_MS,
    }),
    queryClient.prefetchQuery({
      queryKey: qk.reader.bookmarks(vaultId, path),
      queryFn: async () => {
        const outcome = await loadMarks();
        if (outcome.bookmarks.error) throw outcome.bookmarks.error;
        return outcome.bookmarks.data;
      },
      staleTime: READER_MARKS_STALE_TIME_MS,
    }),
  ]).catch(() => undefined);
}
