import { AlertTriangle, Check, ChevronDown, FolderOpen, Library, RefreshCw, Sparkles, X } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { folderLabel } from "@/components/WorkspaceScanStatus";
import { useVault } from "@/features/vault/VaultProvider";
import type { PathEntry } from "@/lib/api";
import { cn } from "@/lib/utils";

function workspaceLabel(entry: PathEntry) {
  const clean = (entry.normalized_path || entry.path).replaceAll("\\", "/").replace(/\/+$/g, "");
  return clean.split("/").filter(Boolean).pop() || clean || "ai_docs";
}

// Header workspace picker. Replaces the always-visible saved-path tab strip so a
// stray click can no longer trigger a rescan: switching only happens when the
// user deliberately selects a *different* workspace from this dropdown. Selecting
// the workspace that's already active is a no-op (it never re-scans).
export function WorkspaceSwitcher({
  validPaths,
  scanRoot,
  onScan,
  onOpenFolder,
  onRemoveValidPath,
  openingFolderPath,
  addWorkspaceSlot,
}: {
  validPaths: PathEntry[];
  scanRoot?: string;
  onScan: (path: string, options: { preserveSavedPathOrder: boolean; preferAiDocs: boolean }) => void;
  onOpenFolder: (path: string) => void;
  onRemoveValidPath: (entry: PathEntry) => void;
  openingFolderPath: string;
  addWorkspaceSlot?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // While a workspace opens, the switcher shows which one and is locked: a
  // second switch mid-scan would race the first.
  const { scanError, scanningPath } = useVault();
  const scanning = Boolean(scanningPath);

  const activeEntry = validPaths.find((entry) => entry.vault_root === scanRoot);
  const triggerLabel = activeEntry ? workspaceLabel(activeEntry) : validPaths.length > 0 ? "Select workspace" : "No workspace";
  const triggerIsAiDocs =
    !!activeEntry &&
    ((activeEntry.prefer_ai_docs ?? true) || activeEntry.vault_root.replaceAll("\\", "/").endsWith("/ai_docs"));

  return (
    <Popover open={open && !scanning} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="secondary"
          className={cn("w-72 justify-start max-sm:w-auto max-sm:min-w-0 max-sm:flex-1", triggerIsAiDocs && !scanning && "text-primary")}
          disabled={scanning}
          title={scanning ? `Opening ${folderLabel(scanningPath)}… wait for it to finish` : "Switch workspace"}
          aria-label={scanning ? `Opening workspace ${folderLabel(scanningPath)}` : "Switch workspace"}
          aria-busy={scanning}
          data-workspace-switcher-trigger
        >
          {scanning ? (
            <RefreshCw className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />
          ) : triggerIsAiDocs ? (
            <Sparkles className="h-4 w-4 shrink-0" />
          ) : (
            <Library className="h-4 w-4 shrink-0" />
          )}
          <span className="flex-1 truncate text-left">{scanning ? `Opening ${folderLabel(scanningPath)}…` : triggerLabel}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-1.5">
        <div className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Workspaces {validPaths.length}
        </div>
        <div className="max-h-80 space-y-0.5 overflow-y-auto">
          {validPaths.map((entry) => {
            const active = scanRoot === entry.vault_root;
            const entryPrefersAiDocs = entry.prefer_ai_docs ?? true;
            const label = workspaceLabel(entry);
            return (
              <div
                key={`${entry.path}-${entry.vault_root}`}
                className={cn(
                  "flex items-center gap-1 rounded-md border border-transparent",
                  active && "border-primary/30 bg-accent/60",
                )}
              >
                <button
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  title={entry.vault_root}
                  type="button"
                  onClick={() => {
                    // Selecting the active workspace must not re-scan — just close.
                    if (!active) onScan(entry.path, { preserveSavedPathOrder: true, preferAiDocs: entryPrefersAiDocs });
                    setOpen(false);
                  }}
                >
                  <Check className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "opacity-0")} />
                  <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
                  {scanError?.path === entry.path && (
                    <span title={`Last open failed: ${scanError.message}`}>
                      <AlertTriangle aria-label="Last open failed" className="h-3.5 w-3.5 shrink-0 text-red-600" />
                    </span>
                  )}
                </button>
                <button
                  aria-label={`${entryPrefersAiDocs ? "Disable" : "Enable"} ai_docs preference for ${label}`}
                  aria-pressed={entryPrefersAiDocs}
                  className={cn(
                    "shrink-0 rounded px-1.5 py-1 text-[11px] font-medium hover:bg-muted",
                    entryPrefersAiDocs ? "text-primary" : "text-muted-foreground",
                  )}
                  title={entryPrefersAiDocs ? "ai_docs preferred for this path" : "selected folder preferred for this path"}
                  type="button"
                  onClick={() => onScan(entry.path, { preserveSavedPathOrder: true, preferAiDocs: !entryPrefersAiDocs })}
                >
                  ai_docs
                </button>
                <button
                  aria-label={`Open ${label} in Explorer`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Open folder in Explorer"
                  type="button"
                  onClick={() => onOpenFolder(entry.vault_root)}
                >
                  {openingFolderPath === entry.vault_root ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FolderOpen className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  aria-label={`Remove ${label}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Remove workspace"
                  type="button"
                  onClick={() => onRemoveValidPath(entry)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
          {validPaths.length === 0 && (
            <div className="px-2 py-3 text-xs text-muted-foreground">
              No saved workspaces yet. Use “Add workspace” to scan a folder.
            </div>
          )}
        </div>
        {addWorkspaceSlot && <div className="mt-1 border-t pt-1">{addWorkspaceSlot}</div>}
      </PopoverContent>
    </Popover>
  );
}
