import { useCallback, useEffect, useState } from "react";

import {
  loadSourceColumnCollapsed,
  loadSourceOrder,
  loadTreeSortDir,
  loadTreeSortMode,
  saveSourceColumnCollapsed,
  saveSourceOrder,
  saveTreeSortDir,
  saveTreeSortMode,
} from "@/features/persistence/workspaceStorage";
import { useSideColumnOpen } from "@/features/workspace/useSideColumnOpen";
import type { TreeSortDir, TreeSortMode } from "@/lib/workbench";

const loadSourceColumnOpen = () => !loadSourceColumnCollapsed();
const saveSourceColumnOpen = (open: boolean) => saveSourceColumnCollapsed(!open);

// Per-device Sources-column preferences (collapse, sort mode/direction) plus the
// per-vault top-level source order. Split out of useAppShellController to keep
// that file under its line budget and these reading prefs cohesive.
export function useSourceColumnPrefs(vaultId: string) {
  const [treeSortMode, setTreeSortModeState] = useState<TreeSortMode>(() => loadTreeSortMode());
  const [treeSortDir, setTreeSortDirState] = useState<TreeSortDir>(() => loadTreeSortDir());
  const { open, setOpen, closeIfNarrow } = useSideColumnOpen(loadSourceColumnOpen, saveSourceColumnOpen);
  const [sourceOrder, setSourceOrder] = useState<string[]>([]);

  const setTreeSortMode = useCallback((mode: TreeSortMode) => {
    setTreeSortModeState(mode);
    saveTreeSortMode(mode);
    // "Recent" reads best newest-first; flip to desc the first time a user picks
    // it so the default matches intuition (they can still toggle direction).
    if (mode === "modified") {
      setTreeSortDirState("desc");
      saveTreeSortDir("desc");
    }
  }, []);

  const setTreeSortDir = useCallback((dir: TreeSortDir) => {
    setTreeSortDirState(dir);
    saveTreeSortDir(dir);
  }, []);

  const toggleSourceColumn = useCallback(() => setOpen(!open), [open, setOpen]);

  // Load the saved top-level source order whenever the active vault changes; a
  // missing entry simply leaves the scan order untouched.
  useEffect(() => {
    setSourceOrder(vaultId ? loadSourceOrder(vaultId) : []);
  }, [vaultId]);

  // Move dragSource to dropSource's slot within the currently displayed order
  // (passed in, since `sources` is derived downstream) and persist per vault.
  const reorderSource = useCallback(
    (currentOrder: string[], dragSource: string, dropSource: string) => {
      if (dragSource === dropSource) return;
      setSourceOrder(() => {
        const base = [...currentOrder];
        const from = base.indexOf(dragSource);
        const to = base.indexOf(dropSource);
        if (from < 0 || to < 0) return base;
        base.splice(to, 0, base.splice(from, 1)[0]);
        if (vaultId) saveSourceOrder(vaultId, base);
        return base;
      });
    },
    [vaultId],
  );

  return {
    reorderSource,
    setSourceOrder,
    setTreeSortDir,
    setTreeSortMode,
    closeSourcesIfNarrow: closeIfNarrow,
    sourceColumnCollapsed: !open,
    sourceOrder,
    toggleSourceColumn,
    treeSortDir,
    treeSortMode,
  };
}
