import type { QueryClient } from "@tanstack/react-query";

import { qk } from "@/lib/queryKeys";

export type ReaderSidecarQueryKind = "annotations" | "bookmarks" | "memory";

export function isReaderMarksQueryKey(queryKey: readonly unknown[]) {
  return queryKey[0] === "reader" && (queryKey[2] === "annotations" || queryKey[2] === "bookmarks");
}

export function clearMarksQueries(queryClient: QueryClient) {
  queryClient.removeQueries({
    predicate: (query) => isReaderMarksQueryKey(query.queryKey),
  });
}

export function removeReaderSidecarQueries(
  queryClient: QueryClient,
  vaultId: string,
  path: string,
  kinds: readonly ReaderSidecarQueryKind[],
) {
  kinds.forEach((kind) => {
    if (kind === "annotations") queryClient.removeQueries({ exact: true, queryKey: qk.reader.annotations(vaultId, path) });
    if (kind === "bookmarks") queryClient.removeQueries({ exact: true, queryKey: qk.reader.bookmarks(vaultId, path) });
    if (kind === "memory") queryClient.removeQueries({ exact: true, queryKey: qk.reader.memory(vaultId, path) });
  });
}
