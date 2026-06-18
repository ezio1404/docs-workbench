import { Folder, FolderPlus, RefreshCw, ScanLine } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { PathEntry } from "@/lib/api";
import type { ScanStatus } from "@/lib/workbench";

export type AddVaultDialogProps = {
  pathInput: string;
  setPathInput: (value: string) => void;
  onPickFolder: () => void;
  pickingFolder: boolean;
  preferAiDocs: boolean;
  setPreferAiDocs: (value: boolean) => void;
  onScan: () => void;
  scanStatus: ScanStatus;
  validPaths: PathEntry[];
  /** Custom trigger element. Defaults to a compact "Add workspace" button. */
  trigger?: ReactNode;
};

export function AddVaultDialog({
  pathInput,
  setPathInput,
  onPickFolder,
  pickingFolder,
  preferAiDocs,
  setPreferAiDocs,
  onScan,
  scanStatus,
  validPaths,
  trigger,
}: AddVaultDialogProps) {
  const [open, setOpen] = useState(false);
  const scanRequestedRef = useRef(false);
  const prevStatusRef = useRef<ScanStatus>(scanStatus);
  const selected = pathInput.trim();
  const scanning = scanStatus === "scanning";

  // Close the dialog once a scan we started finishes (scanning -> loaded/empty),
  // but keep it open on error so the user can correct the path.
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = scanStatus;
    if (!scanRequestedRef.current) return;
    if (prev === "scanning" && scanStatus !== "scanning") {
      scanRequestedRef.current = false;
      if (scanStatus === "loaded" || scanStatus === "empty") setOpen(false);
    }
  }, [scanStatus]);

  const handleScan = () => {
    if (!selected || scanning) return;
    scanRequestedRef.current = true;
    onScan();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="secondary" title="Add a docs workspace">
            <FolderPlus className="h-4 w-4" />
            Add workspace
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a workspace</DialogTitle>
          <DialogDescription>
            Point to a project folder, a docs folder, or an ai_docs folder. Docs Workbench scans it and keeps it in your
            saved workspaces.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="add-vault-path" className="text-xs font-medium text-muted-foreground">
              Folder path
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="add-vault-path"
                list="add-vault-paths"
                autoFocus
                className="min-w-0 flex-1"
                placeholder="/path/to/project, C:/Users/.../docs, or an ai_docs folder"
                value={pathInput}
                onChange={(event) => setPathInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleScan();
                }}
              />
              <Button
                variant="secondary"
                disabled={pickingFolder || scanning}
                onClick={onPickFolder}
                title="Browse for a folder"
              >
                {pickingFolder ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Folder className="h-4 w-4" />}
                {pickingFolder ? "Browsing..." : "Browse"}
              </Button>
            </div>
            <datalist id="add-vault-paths">
              {validPaths.map((entry) => (
                <option key={`${entry.path}-${entry.vault_root}`} label={entry.vault_root} value={entry.path} />
              ))}
            </datalist>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border bg-muted/30 p-3">
            <input
              checked={preferAiDocs}
              className="mt-0.5 h-4 w-4 accent-primary"
              type="checkbox"
              onChange={(event) => setPreferAiDocs(event.target.checked)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Prefer ai_docs</span>
              <span className="text-xs text-muted-foreground">
                When the folder contains an <code>ai_docs</code> directory, open that as the workspace root instead of the
                whole project.
              </span>
            </span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button disabled={!selected || scanning} onClick={handleScan} title="Scan selected folder">
            {scanning ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
            {scanning ? "Scanning..." : "Scan workspace"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
