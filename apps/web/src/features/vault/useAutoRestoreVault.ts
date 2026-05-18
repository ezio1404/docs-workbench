import { useEffect, useRef } from "react";

import { getValidPaths, type PathEntry } from "@/lib/api";
import { restoreCandidateFromPaths } from "@/features/persistence/workspaceStorage";

export type AutoRestoreCandidate = { path: string; preferAiDocs: boolean };

export function useAutoRestoreVault({
  onPathsLoaded,
  onRestore,
}: {
  onPathsLoaded: (paths: PathEntry[]) => void;
  onRestore: (candidate: AutoRestoreCandidate) => void;
}) {
  const onPathsLoadedRef = useRef(onPathsLoaded);
  const onRestoreRef = useRef(onRestore);
  onPathsLoadedRef.current = onPathsLoaded;
  onRestoreRef.current = onRestore;
  const attemptedRef = useRef(false);

  useEffect(() => {
    const tryRestore = (entries: PathEntry[]) => {
      if (attemptedRef.current) return;
      attemptedRef.current = true;
      const candidate = restoreCandidateFromPaths(entries);
      if (candidate) onRestoreRef.current(candidate);
    };

    getValidPaths()
      .then((result) => {
        onPathsLoadedRef.current(result.paths);
        tryRestore(result.paths);
      })
      .catch(() => {
        onPathsLoadedRef.current([]);
        tryRestore([]);
      });
  }, []);
}
