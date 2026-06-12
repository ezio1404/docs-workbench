import { useMemo } from "react";

import { useCompare } from "@/features/compare/CompareProvider";
import { useWorkspacePersistence } from "@/features/persistence/useWorkspacePersistence";
import { useReader } from "@/features/reader/ReaderProvider";
import { useTheme } from "@/features/theme/ThemeProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { StoredWorkspaceState } from "@/features/persistence/workspaceStorage";

function uniquePaths(paths: string[], limit = 24) {
  const seen = new Set<string>();
  return paths
    .filter((path) => {
      const clean = path.trim();
      if (!clean || seen.has(clean)) return false;
      seen.add(clean);
      return true;
    })
    .slice(0, limit);
}

export function useWorkspaceSnapshot() {
  const {
    baseCompareSource,
    compareLimit,
    compareMode,
    compareTargetName,
    selectedCompareFiles,
    selectedCompareSources,
    syncScroll,
  } = useCompare();
  const {
    activeDocument,
    openDocumentTabs,
    pinnedDocs,
    readerScrollByPathRef,
    recentFiles,
  } = useReader();
  const { dark } = useTheme();
  const { vaultId } = useVault();
  const {
    activePage,
    currentSubject,
  } = useWorkspace();

  const workspaceSnapshot = useMemo<StoredWorkspaceState>(
    () => ({
      activePage,
      activePath: activeDocument?.path || null,
      currentSubject,
      openTabs: uniquePaths(openDocumentTabs.map((tab) => tab.path)),
      compareLimit,
      compareMode,
      compareTargetName,
      baseCompareSource,
      selectedCompareSources,
      selectedCompareFiles,
      syncScroll,
      // Captured at render time. Scroll mutations between render and effect are
      // persisted via scheduleWorkspaceSave(nextScroll) in handleReaderScroll.
      readerScrollByPath: readerScrollByPathRef.current,
      recentFiles: uniquePaths(recentFiles),
      pinnedDocs: uniquePaths(pinnedDocs, 100),
      dark,
    }),
    [
      activeDocument?.path,
      activePage,
      baseCompareSource,
      compareLimit,
      compareMode,
      compareTargetName,
      currentSubject,
      dark,
      openDocumentTabs,
      pinnedDocs,
      recentFiles,
      selectedCompareFiles,
      selectedCompareSources,
      syncScroll,
    ],
  );

  return useWorkspacePersistence({ vaultId, snapshot: workspaceSnapshot });
}
