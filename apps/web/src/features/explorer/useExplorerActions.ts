import { useMemo, useRef } from "react";

import { copyFile, createFolder, deleteFile, renameFile, writeFileContent } from "@/lib/api";

export type ExplorerActionsDeps = {
  vaultId: string;
  // Re-scan the vault so the tree reflects the new file system state.
  reloadTree: () => void;
  // Close any open reader/editor tab for a path that was renamed or deleted.
  closeReaderTab: (path: string) => void;
  closeEditorTab: (path: string) => void;
  // Paths currently open in reader/editor tabs (for folder-delete reconciliation).
  openTabPaths: string[];
  // Reuse the existing OS handlers.
  reveal: (path: string) => void;
  openInOsEditor: (path: string) => void;
  setError: (message: string) => void;
};

export type ExplorerActions = {
  rename: (path: string, newName: string) => Promise<void>;
  createFile: (parentPath: string, name: string) => Promise<void>;
  createFolder: (parentPath: string, name: string) => Promise<void>;
  remove: (path: string, isDirectory: boolean) => Promise<void>;
  duplicate: (path: string) => Promise<void>;
  copyPath: (path: string) => void;
  reveal: (path: string) => void;
  openInOsEditor: (path: string) => void;
};

const TEXT_EXTENSIONS = new Set([".md", ".markdown", ".mdx", ".txt", ".text"]);

function parentDir(path: string): string {
  return path.split("/").slice(0, -1).join("/");
}

function joinPath(parent: string, name: string): string {
  const clean = name.trim().replace(/^\/+|\/+$/g, "");
  return parent ? `${parent}/${clean}` : clean;
}

function splitExtension(name: string): [string, string] {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}

// New text files default to .md when the typed name has no recognized extension,
// since the write endpoint only accepts Markdown/text.
function withTextExtension(name: string): string {
  const [, ext] = splitExtension(name);
  return TEXT_EXTENSIONS.has(ext.toLowerCase()) ? name : `${name}.md`;
}

export function useExplorerActions(deps: ExplorerActionsDeps): ExplorerActions {
  // Latest-ref pattern: callers pass fresh arrays/closures every render
  // (openTabPaths, reloadTree), so dep-based useCallback would churn identity
  // each render and defeat memo(TreeItems) downstream. Actions read the
  // current deps through the ref instead and stay referentially stable.
  const depsRef = useRef(deps);
  depsRef.current = deps;

  return useMemo<ExplorerActions>(() => {
    const run = async (label: string, work: (vaultId: string) => Promise<unknown>) => {
      const { vaultId, reloadTree, setError } = depsRef.current;
      if (!vaultId) return;
      setError("");
      try {
        await work(vaultId);
        reloadTree();
      } catch (error) {
        setError(error instanceof Error ? error.message : `Could not ${label}`);
      }
    };

    return {
      rename: (path, newName) =>
        run("rename", async (vaultId) => {
          const newPath = joinPath(parentDir(path), newName);
          if (newPath === path) return;
          await renameFile(vaultId, path, newPath);
          depsRef.current.closeReaderTab(path);
          depsRef.current.closeEditorTab(path);
        }),
      createFile: (parentPath, name) =>
        run("create file", (vaultId) =>
          writeFileContent(vaultId, { path: joinPath(parentPath, withTextExtension(name)), content: "" }),
        ),
      createFolder: (parentPath, name) =>
        run("create folder", (vaultId) => createFolder(vaultId, joinPath(parentPath, name))),
      remove: (path, isDirectory) => {
        const what = isDirectory ? `folder "${path}" and everything in it` : `"${path}"`;
        if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return Promise.resolve();
        return run("delete", async (vaultId) => {
          await deleteFile(vaultId, path);
          // Close tabs for the file itself or, for a folder, anything beneath it.
          const prefix = `${path}/`;
          for (const open of depsRef.current.openTabPaths) {
            if (open === path || open.startsWith(prefix)) {
              depsRef.current.closeReaderTab(open);
              depsRef.current.closeEditorTab(open);
            }
          }
        });
      },
      duplicate: (path) =>
        run("duplicate", (vaultId) => {
          const name = path.split("/").pop() || path;
          const [base, ext] = splitExtension(name);
          return copyFile(vaultId, path, joinPath(parentDir(path), `${base} copy${ext}`));
        }),
      copyPath: (path) => {
        void navigator.clipboard
          ?.writeText(path)
          .catch(() => depsRef.current.setError("Could not copy path to clipboard"));
      },
      reveal: (path) => depsRef.current.reveal(path),
      openInOsEditor: (path) => depsRef.current.openInOsEditor(path),
    };
  }, []);
}
