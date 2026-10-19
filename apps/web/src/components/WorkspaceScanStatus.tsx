import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useVault } from "@/features/vault/VaultProvider";
import type { PathEntry } from "@/lib/api";

export function folderLabel(path: string) {
  const clean = path.replaceAll("\\", "/").replace(/\/+$/g, "");
  return clean.split("/").filter(Boolean).pop() || clean;
}

// API scan errors are accurate but terse ("Path does not exist: …"); say what
// happened and what to do about it.
export function explainScanError(message: string) {
  if (/does not exist/i.test(message)) {
    return { title: "Folder not found", hint: "It may have been moved or renamed, or it is on a drive that isn't connected right now." };
  }
  if (/expected an ai_docs folder/i.test(message)) {
    return {
      title: "No readable documents in this folder",
      hint: "Choose a folder with Markdown, office or text files, or a project folder that contains ai_docs/.",
    };
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return { title: "Can't reach the docs server", hint: "Check that the API is running (./docs-workbench-run), then retry." };
  }
  if (/invalid wsl path|path is required|null bytes/i.test(message)) {
    return { title: "That path isn't valid", hint: message };
  }
  return { title: "Couldn't open this workspace", hint: message };
}

// While a workspace scans, the current one stays on screen but dimmed and
// non-interactive, with a clear "opening X" card. Delayed slightly so fast
// (cached) scans don't flash it.
export function WorkspaceScanOverlay() {
  const { scanningPath, scanResult } = useVault();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!scanningPath) {
      setVisible(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setVisible(true), 150);
    return () => window.clearTimeout(timer);
  }, [scanningPath]);

  if (!scanningPath || !visible) return null;
  const label = folderLabel(scanningPath);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
      <div
        role="status"
        aria-live="polite"
        className="flex max-w-sm items-start gap-3 rounded-lg border bg-background px-4 py-3 shadow-lg"
      >
        <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
        <div className="min-w-0 text-sm">
          <div className="truncate font-medium">Opening “{label}”…</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {scanResult
              ? "Scanning documents. If this folder can't be opened, you stay in your current workspace."
              : "Scanning documents."}
          </div>
        </div>
      </div>
    </div>
  );
}

// A failed scan: explain it, say which workspace is still open, and offer the
// next step. Centered over a dimmed workspace (like the loading state) and
// takes focus, so the failure can't be missed; Escape, the backdrop or Dismiss
// closes it and focus returns to where it was.
export function WorkspaceScanErrorNotice({
  onRemoveValidPath,
  onScan,
}: {
  onRemoveValidPath: (entry: PathEntry) => void;
  onScan: (path?: string, options?: { preserveSavedPathOrder?: boolean; preferAiDocs?: boolean }) => void;
}) {
  const { dismissScanError, scanError, scanResult, validPaths } = useVault();
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!scanError) return undefined;
    const previousFocus = document.activeElement as HTMLElement | null;
    retryRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissScanError();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      // The dropdown item that started the scan is gone by now; fall back to
      // the switcher button so keyboard users land somewhere sensible.
      const target = previousFocus?.isConnected && previousFocus !== document.body
        ? previousFocus
        : document.querySelector<HTMLElement>("[data-workspace-switcher-trigger]");
      target?.focus();
    };
  }, [dismissScanError, scanError]);

  if (!scanError) return null;
  const { title, hint } = explainScanError(scanError.message);
  const entry = validPaths.find((item) => item.path === scanError.path);
  const label = folderLabel(scanError.path);
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-background/60 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) dismissScanError();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="workspace-scan-error-title"
        aria-describedby="workspace-scan-error-hint"
        className="w-full max-w-md rounded-lg border border-red-500/40 bg-background p-4 shadow-lg"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="min-w-0 flex-1 text-sm">
            <div id="workspace-scan-error-title" className="font-medium">
              Couldn't open “{label}”: {title}
            </div>
            <div id="workspace-scan-error-hint" className="mt-0.5 break-words text-xs text-muted-foreground">{hint}</div>
            <div className="mt-1 truncate text-xs text-muted-foreground" title={scanError.path}>
              {scanError.path}
            </div>
            {scanResult && (
              <div className="mt-1 text-xs text-muted-foreground">
                You're still in “{folderLabel(scanResult.root)}”.
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                ref={retryRef}
                size="sm"
                variant="secondary"
                onClick={() =>
                  onScan(scanError.path, { preserveSavedPathOrder: true, preferAiDocs: entry?.prefer_ai_docs ?? true })
                }
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
              {entry && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onRemoveValidPath(entry);
                    dismissScanError();
                  }}
                >
                  Remove from list
                </Button>
              )}
            </div>
          </div>
          <button
            aria-label="Dismiss"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Dismiss"
            type="button"
            onClick={dismissScanError}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
