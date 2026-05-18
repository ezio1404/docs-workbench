import { useCallback, useEffect, useRef } from "react";

import { saveWorkspaceState, type StoredWorkspaceState } from "./workspaceStorage";

export function useWorkspacePersistence({
  vaultId,
  snapshot,
}: {
  vaultId: string;
  snapshot: StoredWorkspaceState;
}) {
  const hydratedRef = useRef(false);
  const frameRef = useRef<number | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    if (!vaultId || !hydratedRef.current) return;
    saveWorkspaceState(vaultId, snapshot);
  }, [vaultId, snapshot]);

  const scheduleSave = useCallback(
    (readerScrollOverride?: Record<string, number>) => {
      if (frameRef.current !== null) return;
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        if (!vaultId || !hydratedRef.current) return;
        const current = snapshotRef.current;
        saveWorkspaceState(
          vaultId,
          readerScrollOverride
            ? { ...current, readerScrollByPath: readerScrollOverride }
            : current,
        );
      });
    },
    [vaultId],
  );

  const setHydrated = useCallback((value: boolean) => {
    hydratedRef.current = value;
  }, []);

  return { scheduleSave, setHydrated };
}
