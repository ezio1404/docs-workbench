import { useEffect, useMemo } from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import {
  readerResourceKey,
  useReaderResourceCache,
} from "@/features/reader-cache/ReaderResourceCacheProvider";
import {
  ACTIVE_READER_REFERRER,
  COMPARE_PANE_REFERRER_PREFIX,
  READER_TAB_REFERRER_PREFIX,
} from "@/features/reader/readerConstants";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";

export function useReaderReferrers(): void {
  const { vaultId } = useVault();
  const { activeDocument, openDocumentTabs } = useReader();
  const { compareResult } = useCompare();
  const readerCache = useReaderResourceCache();

  const activeReaderReferrers = useMemo(
    () =>
      vaultId && activeDocument
        ? [{ cacheKey: readerResourceKey(vaultId, activeDocument.path), referrer: ACTIVE_READER_REFERRER }]
        : [],
    [activeDocument?.path, vaultId],
  );
  const readerTabReferrers = useMemo(
    () =>
      vaultId
        ? openDocumentTabs.map((tab) => ({
            cacheKey: readerResourceKey(vaultId, tab.path),
            referrer: `${READER_TAB_REFERRER_PREFIX}:${tab.path}`,
          }))
        : [],
    [openDocumentTabs, vaultId],
  );
  const comparePaneReferrers = useMemo(
    () =>
      vaultId && compareResult
        ? compareResult.panes.map((pane) => ({
            cacheKey: readerResourceKey(vaultId, pane.path),
            referrer: `${COMPARE_PANE_REFERRER_PREFIX}:${pane.path}`,
          }))
        : [],
    [compareResult, vaultId],
  );

  useEffect(() => {
    readerCache.replaceReferrerScope("reader-active-document", activeReaderReferrers);
    return () => readerCache.clearReferrerScope("reader-active-document");
  }, [activeReaderReferrers, readerCache]);

  useEffect(() => {
    readerCache.replaceReferrerScope("reader-open-tabs", readerTabReferrers);
    return () => readerCache.clearReferrerScope("reader-open-tabs");
  }, [readerCache, readerTabReferrers]);

  useEffect(() => {
    readerCache.replaceReferrerScope("compare-panes", comparePaneReferrers);
    return () => readerCache.clearReferrerScope("compare-panes");
  }, [comparePaneReferrers, readerCache]);
}
