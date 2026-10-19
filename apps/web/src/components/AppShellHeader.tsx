import { Link } from "@tanstack/react-router";
import { FolderOpen, FolderPlus, Presentation, RefreshCw } from "lucide-react";
import { memo } from "react";

import { AddVaultDialog } from "@/components/AddVaultDialog";
import { AIChatTrigger } from "@/components/AIChatProvider";
import { Button } from "@/components/ui/button";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { ThemePicker } from "@/features/theme/ThemePicker";
import { WorkspacePageTabs } from "@/components/WorkspacePageTabs";
import { WorkspaceSwitcher } from "@/components/WorkspaceSwitcher";
import type { PathEntry } from "@/lib/api";
import type { ScanStatus, WorkspacePage } from "@/lib/workbench";

// Memoized: none of its props change on a file switch, and its children
// (WorkspaceSwitcher, ThemePicker, SettingsDialog) were most of the per-click
// render cost in dev.
export const AppShellHeader = memo(function AppShellHeader({
  activePage,
  changedFileCount,
  headerFolderTarget,
  onActivatePage,
  onOpenFolder,
  onPickFolder,
  onPrefetchPage,
  onRefreshChangedFiles,
  onRemoveValidPath,
  onScan,
  openingFolderPath,
  pathInput,
  pickingFolder,
  preferAiDocs,
  scanRoot,
  scanStatus,
  setPathInput,
  setPreferAiDocs,
  setWatchRefresh,
  validPaths,
  vaultId,
  watchRefresh,
}: {
  activePage: WorkspacePage;
  changedFileCount: number;
  headerFolderTarget: string;
  onActivatePage: (page: WorkspacePage) => void;
  onOpenFolder: (path: string) => void;
  onPickFolder: () => void;
  onPrefetchPage: (page: WorkspacePage) => void;
  onRefreshChangedFiles: () => void;
  onRemoveValidPath: (entry: PathEntry) => void;
  onScan: (path?: string, options?: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean }) => void;
  openingFolderPath: string;
  pathInput: string;
  pickingFolder: boolean;
  preferAiDocs: boolean;
  scanRoot?: string;
  scanStatus: ScanStatus;
  setPathInput: (value: string) => void;
  setPreferAiDocs: (value: boolean) => void;
  setWatchRefresh: (value: boolean) => void;
  validPaths: PathEntry[];
  vaultId: string;
  watchRefresh: boolean;
}) {
  return (
    <header className="border-b bg-background">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <WorkspaceSwitcher
          validPaths={validPaths}
          scanRoot={scanRoot}
          onScan={(path, options) => onScan(path, options)}
          onOpenFolder={onOpenFolder}
          onRemoveValidPath={onRemoveValidPath}
          openingFolderPath={openingFolderPath}
          addWorkspaceSlot={
            <AddVaultDialog
              pathInput={pathInput}
              setPathInput={setPathInput}
              onPickFolder={onPickFolder}
              pickingFolder={pickingFolder}
              preferAiDocs={preferAiDocs}
              setPreferAiDocs={setPreferAiDocs}
              onScan={() => onScan()}
              scanStatus={scanStatus}
              validPaths={validPaths}
              trigger={
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <FolderPlus className="h-4 w-4 shrink-0" />
                  Add workspace
                </button>
              }
            />
          }
        />
        <div className="flex-1" />
        <WorkspacePageTabs
          activePage={activePage}
          onActivatePage={onActivatePage}
          onPrefetchPage={onPrefetchPage}
        />
        <Link
          to="/board"
          title="Board — visual source canvas"
          aria-label="Board"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-muted/35 px-3 text-xs font-medium text-muted-foreground hover:bg-background hover:text-foreground"
        >
          <Presentation className="h-4 w-4" />
          Board
        </Link>
        <div className="flex-1" />
        <label className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground">
          <input
            checked={watchRefresh}
            disabled={!vaultId}
            className="h-4 w-4 accent-primary"
            type="checkbox"
            onChange={(event) => setWatchRefresh(event.target.checked)}
          />
          Watch
        </label>
        {changedFileCount > 0 && (
          <Button variant="secondary" disabled={scanStatus === "scanning"} onClick={onRefreshChangedFiles} title="Refresh changed files">
            <RefreshCw className="h-4 w-4" />
            {changedFileCount} changed
          </Button>
        )}
        <Button
          variant="secondary"
          size="icon"
          disabled={!headerFolderTarget || openingFolderPath === headerFolderTarget}
          onClick={() => onOpenFolder(headerFolderTarget)}
          aria-label="Open folder in Explorer"
          title="Open folder in Explorer"
        >
          {openingFolderPath === headerFolderTarget ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <FolderOpen className="h-4 w-4" />
          )}
        </Button>
        <AIChatTrigger />
        <ThemePicker />
        <SettingsDialog />
      </div>
    </header>
  );
});
