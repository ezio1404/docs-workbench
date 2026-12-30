import { useEffect } from "react";

import { RECENT_DOCUMENT_DWELL_MS } from "@/features/reader/readerConstants";
import { recordRecentDocument } from "@/lib/api";

/**
 * Report the open document to the API's recents list once the reader has
 * stayed on it for RECENT_DOCUMENT_DWELL_MS. Reading a document does not record
 * it server-side, because hover and neighbour prefetches read documents the
 * user never opens.
 */
export function useRecordRecentDocument(vaultId: string | null | undefined, path: string | null | undefined) {
  useEffect(() => {
    if (!vaultId || !path) return undefined;
    const timer = window.setTimeout(() => {
      // Bookkeeping only: a vault that cannot be written must still be
      // readable, so a failure is logged and the reader is left alone.
      recordRecentDocument(vaultId, path).catch((recordError) => {
        console.warn("Could not record recent document", recordError);
      });
    }, RECENT_DOCUMENT_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [path, vaultId]);
}
