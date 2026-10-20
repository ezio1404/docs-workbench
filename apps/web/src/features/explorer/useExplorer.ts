import { useCallback, useEffect, useMemo, useState } from "react";

import { useSendToBoard } from "@/features/board/citation";
import type { ExplorerTarget, TreeEditDraft, TreeNode } from "@/lib/workbench";
import { folderKey } from "@/lib/workbench";

import type { ContextMenuRequest, ExplorerAction } from "./TreeContextMenu";
import type { ExplorerActions } from "./useExplorerActions";
import { useTreeKeyboardNav, type NavRow } from "./useTreeKeyboardNav";

type Draft = TreeEditDraft & { path?: string; parentPath: string };

const parentDir = (path: string) => path.split("/").slice(0, -1).join("/");

// Builds the flat, depth-first list of currently-visible rows (sources →
// folders → files, respecting collapsed state) that keyboard nav walks.
function buildRows(visibleSources: string[], treesBySource: Record<string, TreeNode[]>, closedKeys: Record<string, boolean>): NavRow[] {
  const rows: NavRow[] = [];
  const walk = (nodes: TreeNode[], parentKey: string) => {
    nodes.forEach((node) => {
      if (node.path) {
        rows.push({ key: node.path, kind: "file", name: node.document?.display_title || node.name, path: node.path, parentPath: parentDir(node.path) });
        return;
      }
      const key = folderKey(parentKey, node.name);
      const path = key.replace(/^source:/, "");
      rows.push({ key, kind: "folder", name: node.name, path, parentPath: parentDir(path), folderKey: key });
      if (!closedKeys[key]) walk(node.children, key);
    });
  };
  visibleSources.forEach((source) => {
    const sourceKey = `source:${source}`;
    // The "." source is the loose scan-root files: render no header row, walk its
    // children straight into the top level (parentKey stays "source:.").
    if (source === ".") {
      walk(treesBySource[source] || [], sourceKey);
      return;
    }
    rows.push({ key: sourceKey, kind: "source", name: source, path: source, parentPath: "", folderKey: sourceKey });
    if (!closedKeys[sourceKey]) walk(treesBySource[source] || [], sourceKey);
  });
  return rows;
}

export function useExplorer(deps: {
  actions: ExplorerActions;
  onEditInWorkbench: (path: string) => void;
  onOpenDocument: (path: string) => void;
  onToggleFolder: (key: string) => void;
  visibleSources: string[];
  treesBySource: Record<string, TreeNode[]>;
  closedTreeKeys: Record<string, boolean>;
}) {
  const { actions, onEditInWorkbench, onOpenDocument, onToggleFolder, visibleSources, treesBySource, closedTreeKeys } = deps;
  const [menu, setMenu] = useState<ContextMenuRequest | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const rows = useMemo(
    () => buildRows(visibleSources, treesBySource, closedTreeKeys),
    [visibleSources, treesBySource, closedTreeKeys],
  );

  // Dismiss the context menu on any outside click, scroll, or Escape.
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const startCreate = useCallback(
    (target: ExplorerTarget, mode: "new-file" | "new-folder") => {
      const insideFolder = target.kind === "folder";
      const parentKey = insideFolder ? target.folderKey! : `source:${target.parentPath || "."}`;
      const parentPath = insideFolder ? target.path : target.parentPath;
      if (insideFolder && closedTreeKeys[parentKey]) onToggleFolder(parentKey); // reveal so the draft row shows
      setDraft({ mode, targetKey: parentKey, initialName: "", parentPath });
    },
    [closedTreeKeys, onToggleFolder],
  );

  const startRename = useCallback((target: ExplorerTarget) => {
    if (!target.path) return; // the "." root source has no rename target
    const targetKey = target.kind === "file" ? target.path : target.folderKey!;
    setDraft({ mode: "rename", targetKey, initialName: target.name, path: target.path, parentPath: target.parentPath });
  }, []);

  const sendToBoard = useSendToBoard();
  const onMenuAction = useCallback(
    (action: ExplorerAction, target: ExplorerTarget) => {
      setMenu(null);
      if (action === "new-file" || action === "new-folder") startCreate(target, action);
      else if (action === "rename") startRename(target);
      else if (action === "duplicate") void actions.duplicate(target.path);
      else if (action === "delete") void actions.remove(target.path, target.kind === "folder");
      else if (action === "copy-path") actions.copyPath(target.path);
      else if (action === "reveal") actions.reveal(target.path);
      else if (action === "open-os") actions.openInOsEditor(target.path);
      else if (action === "edit-workbench") onEditInWorkbench(target.path);
      else if (action === "send-to-board") sendToBoard({ citations: [{ kind: "doc", path: target.path, origin: "reader" }] });
    },
    [actions, onEditInWorkbench, sendToBoard, startCreate, startRename],
  );

  const onCommitDraft = useCallback(
    (name: string) => {
      if (!draft) return;
      if (draft.mode === "rename" && draft.path) void actions.rename(draft.path, name);
      else if (draft.mode === "new-file") void actions.createFile(draft.parentPath, name);
      else if (draft.mode === "new-folder") void actions.createFolder(draft.parentPath, name);
      setDraft(null);
    },
    [actions, draft],
  );

  const rowToTarget = (row: NavRow): ExplorerTarget => ({
    kind: row.kind === "file" ? "file" : "folder",
    path: row.path,
    name: row.name,
    parentPath: row.parentPath,
    folderKey: row.folderKey,
  });

  const keyboard = useTreeKeyboardNav({
    rows,
    closedKeys: closedTreeKeys,
    onToggleFolder,
    onOpen: onOpenDocument,
    onRename: (row) => startRename(rowToTarget(row)),
    onDelete: (row) => {
      if (row.path) void actions.remove(row.path, row.kind !== "file");
    },
  });

  // Toolbar create: open a draft row (confirm the name first). Target priority:
  // an explicit tree selection, else the open file's folder, else the root.
  const beginCreate = useCallback(
    (mode: "new-file" | "new-folder", openFilePath?: string) => {
      const selected = rows.find((row) => row.key === keyboard.selectedKey);
      if (selected) {
        startCreate(rowToTarget(selected), mode);
        return;
      }
      const folder = openFilePath ? parentDir(openFilePath) : "";
      startCreate({ kind: "folder", path: folder, name: "", parentPath: parentDir(folder), folderKey: `source:${folder || "."}` }, mode);
    },
    [rows, keyboard.selectedKey, startCreate],
  );

  // Stable identities: these become props of memo(TreeItems), so inline
  // arrows here would re-render the whole tree on every shell render.
  const onTreeContextMenu = useCallback((target: ExplorerTarget, x: number, y: number) => setMenu({ target, x, y }), []);
  const onCancelDraft = useCallback(() => setDraft(null), []);

  return {
    menu,
    onMenuAction,
    beginCreate,
    onTreeContextMenu,
    selectedKey: keyboard.selectedKey,
    onContainerKeyDown: keyboard.onKeyDown,
    treeProps: {
      selectedKey: keyboard.selectedKey,
      editDraft: draft ? { mode: draft.mode, targetKey: draft.targetKey, initialName: draft.initialName } : null,
      onCommitDraft,
      onCancelDraft,
    },
  };
}
