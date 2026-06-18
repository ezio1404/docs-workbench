import { useCallback } from "react";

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
  const { vaultId, reloadTree, closeReaderTab, closeEditorTab, openTabPaths, reveal, openInOsEditor, setError } = deps;

  const run = useCallback(
    async (label: string, work: () => Promise<unknown>) => {
      if (!vaultId) return;
      setError("");
      try {
        await work();
        reloadTree();
      } catch (error) {
        setError(error instanceof Error ? error.message : `Could not ${label}`);
      }
    },
    [reloadTree, setError, vaultId],
  );

  const rename = useCallback(
    (path: string, newName: string) =>
      run("rename", async () => {
        const newPath = joinPath(parentDir(path), newName);
        if (newPath === path) return;
        await renameFile(vaultId, path, newPath);
        closeReaderTab(path);
        closeEditorTab(path);
      }),
    [closeEditorTab, closeReaderTab, run, vaultId],
  );

  const createFile = useCallback(
    (parentPath: string, name: string) =>
      run("create file", () => writeFileContent(vaultId, { path: joinPath(parentPath, withTextExtension(name)), content: "" })),
    [run, vaultId],
  );

  const createFolderAction = useCallback(
    (parentPath: string, name: string) => run("create folder", () => createFolder(vaultId, joinPath(parentPath, name))),
    [run, vaultId],
  );

  const remove = useCallback(
    (path: string, isDirectory: boolean) => {
      const what = isDirectory ? `folder "${path}" and everything in it` : `"${path}"`;
      if (!window.confirm(`Delete ${what}? This cannot be undone.`)) return Promise.resolve();
      return run("delete", async () => {
        await deleteFile(vaultId, path);
        // Close tabs for the file itself or, for a folder, anything beneath it.
        const prefix = `${path}/`;
        for (const open of openTabPaths) {
          if (open === path || open.startsWith(prefix)) {
            closeReaderTab(open);
            closeEditorTab(open);
          }
        }
      });
    },
    [closeEditorTab, closeReaderTab, openTabPaths, run, vaultId],
  );

  const duplicate = useCallback(
    (path: string) =>
      run("duplicate", () => {
        const name = path.split("/").pop() || path;
        const [base, ext] = splitExtension(name);
        return copyFile(vaultId, path, joinPath(parentDir(path), `${base} copy${ext}`));
      }),
    [run, vaultId],
  );

  const copyPath = useCallback(
    (path: string) => {
      void navigator.clipboard?.writeText(path).catch(() => setError("Could not copy path to clipboard"));
    },
    [setError],
  );

  return { rename, createFile, createFolder: createFolderAction, remove, duplicate, copyPath, reveal, openInOsEditor };
}
