import { clearLastWorkspaceVault } from "@/features/persistence/workspaceStorage";
import { useVault } from "@/features/vault/VaultProvider";
import type { HandleScan } from "@/features/vault/useScanRestore";
import {
  deleteValidPath,
  openFile,
  openFolder,
  pickFolder,
  type PathEntry,
} from "@/lib/api";

export type UseVaultActionsBindings = {
  handleScan: HandleScan;
  setError: (message: string) => void;
};

export type VaultActions = {
  handleOpenFile: (path: string) => Promise<void>;
  handleOpenFolder: (path: string) => Promise<void>;
  handlePickFolder: () => Promise<void>;
  handleRefreshChangedFiles: () => void;
  handleRemoveValidPath: (entry: PathEntry) => Promise<void>;
  handleRevealDocument: (path: string) => void;
};

function absoluteVaultPath(root: string | undefined, path: string) {
  const cleanRoot = (root || "").replace(/[\\/]+$/g, "");
  const cleanPath = path.replace(/^[\\/]+/g, "");
  return cleanRoot && cleanPath ? `${cleanRoot}/${cleanPath}` : cleanRoot || cleanPath;
}

export function useVaultActions(bindings: UseVaultActionsBindings): VaultActions {
  const { handleScan, setError } = bindings;
  const {
    loadValidPaths,
    pathInput,
    preferAiDocs,
    scanResult,
    setOpeningFilePath,
    setOpeningFolderPath,
    setPathInput,
    setPickingFolder,
    vaultId,
  } = useVault();

  const handleRemoveValidPath = async (entry: PathEntry) => {
    setError("");
    try {
      const result = await deleteValidPath(entry.path, entry.vault_root);
      loadValidPaths(result.paths);
      clearLastWorkspaceVault(entry.path);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove saved path");
    }
  };

  const handleOpenFolder = async (path: string) => {
    const targetPath = path.trim();
    if (!targetPath) return;
    setError("");
    setOpeningFolderPath(targetPath);
    try {
      await openFolder(targetPath);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Could not open folder");
    } finally {
      setOpeningFolderPath("");
    }
  };

  const handleRevealDocument = (path: string) => {
    const target = absoluteVaultPath(scanResult?.root, path);
    void handleOpenFolder(target);
  };

  const handleOpenFile = async (path: string) => {
    const targetPath = path.trim();
    if (!vaultId || !targetPath) return;
    setError("");
    setOpeningFilePath(targetPath);
    try {
      await openFile(vaultId, targetPath);
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Could not open file");
    } finally {
      setOpeningFilePath("");
    }
  };

  const handleRefreshChangedFiles = () => {
    if (!pathInput.trim()) return;
    void handleScan(pathInput, { preserveSavedPathOrder: true, preferAiDocs });
  };

  const handlePickFolder = async () => {
    const startPath = (scanResult?.root || pathInput).trim();
    setError("");
    setPickingFolder(true);
    try {
      const result = await pickFolder(startPath);
      setPathInput(result.path);
    } catch (pickError) {
      const message = pickError instanceof Error ? pickError.message : "Could not pick folder";
      if (!/cancelled/i.test(message)) {
        setError(message);
      }
    } finally {
      setPickingFolder(false);
    }
  };

  return {
    handleOpenFile,
    handleOpenFolder,
    handlePickFolder,
    handleRefreshChangedFiles,
    handleRemoveValidPath,
    handleRevealDocument,
  };
}
