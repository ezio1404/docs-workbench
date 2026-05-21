import {
  Folder,
  FolderOpen,
  Moon,
  RefreshCw,
  ScanLine,
  Sun,
} from "lucide-react";
import type { RefObject } from "react";

import { AIChatTrigger } from "@/components/AIChatProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkspacePageTabs } from "@/components/WorkspacePageTabs";
import type { PathEntry } from "@/lib/api";
import type { ScanStatus, WorkspacePage } from "@/lib/workbench";

export function AppShellHeader({
  activePage,
  changedFileCount,
  dark,
  headerFolderTarget,
  onActivatePage,
  onOpenFolder,
  onPickFolder,
  onPrefetchPage,
  onRefreshChangedFiles,
  onRemoveValidPath,
  onScan,
  onScrollSavedPathTabs,
  openingFolderPath,
  pathInput,
  pickingFolder,
  preferAiDocs,
  savedPathsRef,
  scanRoot,
  scanStatus,
  setPathInput,
  setPreferAiDocs,
  setWatchRefresh,
  toggleTheme,
  validPaths,
  vaultId,
  watchRefresh,
}: {
  activePage: WorkspacePage;
  changedFileCount: number;
  dark: boolean;
  headerFolderTarget: string;
  onActivatePage: (page: WorkspacePage) => void;
  onOpenFolder: (path: string) => void;
  onPickFolder: () => void;
  onPrefetchPage: (page: WorkspacePage) => void;
  onRefreshChangedFiles: () => void;
  onRemoveValidPath: (entry: PathEntry) => void;
  onScan: (path?: string, options?: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean }) => void;
  onScrollSavedPathTabs: (direction: "left" | "right") => void;
  openingFolderPath: string;
  pathInput: string;
  pickingFolder: boolean;
  preferAiDocs: boolean;
  savedPathsRef: RefObject<HTMLDivElement | null>;
  scanRoot?: string;
  scanStatus: ScanStatus;
  setPathInput: (value: string) => void;
  setPreferAiDocs: (value: boolean) => void;
  setWatchRefresh: (value: boolean) => void;
  toggleTheme: () => void;
  validPaths: PathEntry[];
  vaultId: string;
  watchRefresh: boolean;
}) {
  return (
    <header className="border-b bg-background">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <div className="mr-2 whitespace-nowrap text-sm font-bold">Docs Workbench</div>
        <div className="flex min-w-[280px] flex-1 items-center gap-2">
          <Input
            list="valid-scan-paths"
            className="min-w-0 flex-1"
            placeholder="/path/to/project, C:/Users/.../docs, or an ai_docs folder"
            value={pathInput}
            onChange={(event) => setPathInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onScan();
            }}
          />
          <Button
            variant="secondary"
            disabled={pickingFolder || scanStatus === "scanning"}
            onClick={onPickFolder}
            title="Get folder path"
          >
            {pickingFolder ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Folder className="h-4 w-4" />}
            {pickingFolder ? "Getting path..." : "Get folder path"}
          </Button>
        </div>
        <datalist id="valid-scan-paths">
          {validPaths.map((entry) => (
            <option key={`${entry.path}-${entry.vault_root}`} label={entry.vault_root} value={entry.path} />
          ))}
        </datalist>
        <label className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground">
          <input
            checked={preferAiDocs}
            className="h-4 w-4 accent-primary"
            type="checkbox"
            onChange={(event) => setPreferAiDocs(event.target.checked)}
          />
          Prefer ai_docs
        </label>
        <Button disabled={scanStatus === "scanning" || !pathInput.trim()} onClick={() => onScan()} title="Scan selected folder">
          {scanStatus === "scanning" ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          Scan
        </Button>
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
          <Button variant="secondary" onClick={onRefreshChangedFiles} title="Refresh changed files">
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
        <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
      <WorkspacePageTabs
        activePage={activePage}
        onActivatePage={onActivatePage}
        onOpenFolder={onOpenFolder}
        onPrefetchPage={onPrefetchPage}
        onRemoveValidPath={onRemoveValidPath}
        onScan={(path, options) => onScan(path, options)}
        onScrollSavedPathTabs={onScrollSavedPathTabs}
        openingFolderPath={openingFolderPath}
        savedPathsRef={savedPathsRef}
        scanRoot={scanRoot}
        validPaths={validPaths}
      />
    </header>
  );
}
