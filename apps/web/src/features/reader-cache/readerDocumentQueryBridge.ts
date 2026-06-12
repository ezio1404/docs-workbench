import type { QueryClient } from "@tanstack/react-query";

import { readDocumentConditional, type ReadResult } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

const READER_DOCUMENT_STALE_TIME_MS = 30 * 1000;

export type ReaderDocumentFetchResult =
  | { status: "fresh"; value: ReadResult; etag: string | null }
  | { status: "not_modified"; etag: string | null };

type ReaderDocumentQueryBridgeOptions = {
  getCachedDocument: (vaultId: string, path: string) => ReadResult | undefined;
  queryClient: QueryClient;
};

function mergedAbortSignal(left: AbortSignal, right: AbortSignal) {
  if (left.aborted) return left;
  if (right.aborted) return right;
  const controller = new AbortController();
  const abort = () => controller.abort();
  left.addEventListener("abort", abort, { once: true });
  right.addEventListener("abort", abort, { once: true });
  return controller.signal;
}

export function createReaderDocumentQueryBridge({
  getCachedDocument,
  queryClient,
}: ReaderDocumentQueryBridgeOptions) {
  const fetchDocumentResource = (
    vaultId: string,
    path: string,
    signal: AbortSignal,
    etag?: string,
    forceNetwork = false,
  ): Promise<ReaderDocumentFetchResult> => {
    const queryKey = qk.reader.document(vaultId, path);
    let fetchOutcome: ReaderDocumentFetchResult | null = null;
    if (forceNetwork) {
      queryClient.invalidateQueries({ exact: true, queryKey, refetchType: "none" });
    }
    return queryClient
      .fetchQuery({
        queryKey,
        queryFn: async ({ signal: querySignal }) => {
          const result = await readDocumentConditional(vaultId, path, {
            etag,
            signal: mergedAbortSignal(signal, querySignal),
          });
          if (result.status === "not_modified") {
            const cached = getCachedDocument(vaultId, path) || queryClient.getQueryData<ReadResult>(queryKey);
            if (!cached) {
              throw new DOMException("Conditional response had no cached value", "AbortError");
            }
            fetchOutcome = { status: "not_modified", etag: result.etag };
            return cached;
          }
          fetchOutcome = { status: "fresh", value: result.data, etag: result.etag };
          return result.data;
        },
        staleTime: forceNetwork ? 0 : READER_DOCUMENT_STALE_TIME_MS,
      })
      .then((value) => fetchOutcome || { status: "fresh", value, etag: etag ?? null });
  };

  return {
    clearReaderQueries: () => queryClient.removeQueries({ queryKey: ["reader"] }),
    fetchDocumentResource,
    removeDocumentQuery: (vaultId: string, path: string) =>
      queryClient.removeQueries({ exact: true, queryKey: qk.reader.document(vaultId, path) }),
    setDocumentQueryData: (vaultId: string, path: string, document: ReadResult) =>
      queryClient.setQueryData(qk.reader.document(vaultId, path), document),
  };
}
