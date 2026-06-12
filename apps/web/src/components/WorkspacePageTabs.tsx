import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  GitCompare,
  MessageSquareText,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import type { RefObject } from "react";

import type { PathEntry } from "@/lib/api";
import type { WorkspacePage } from "@/lib/workbench";
import { cn } from "@/lib/utils";

function quickAccessLabel(entry: PathEntry) {
  const clean = (entry.normalized_path || entry.path).replaceAll("\\", "/").replace(/\/+$/g, "");
  return clean.split("/").filter(Boolean).pop() || clean || "ai_docs";
}

const workspacePages = [
  { id: "reader" as const, label: "Reader", icon: BookOpen },
  { id: "compare" as const, label: "Compare", icon: GitCompare },
  { id: "search" as const, label: "Search", icon: Search },
  { id: "ask" as const, label: "Ask", icon: MessageSquareText },
];

export function WorkspacePageTabs({
  activePage,
  onActivatePage,
  onOpenFolder,
  onPrefetchPage,
  onRemoveValidPath,
  onScan,
  onScrollSavedPathTabs,
  openingFolderPath,
  savedPathsRef,
  scanRoot,
  validPaths,
}: {
  activePage: WorkspacePage;
  onActivatePage: (page: WorkspacePage) => void;
  onOpenFolder: (path: string) => void;
  onPrefetchPage: (page: WorkspacePage) => void;
  onRemoveValidPath: (entry: PathEntry) => void;
  onScan: (path: string, options: { preserveSavedPathOrder: boolean; preferAiDocs: boolean }) => void;
  onScrollSavedPathTabs: (direction: "left" | "right") => void;
  openingFolderPath: string;
  savedPathsRef: RefObject<HTMLDivElement | null>;
  scanRoot?: string;
  validPaths: PathEntry[];
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1 border-t bg-background px-3 py-1.5 sm:flex-row sm:items-center">
      <div
        className={cn(
          "grid h-9 min-w-0 grid-cols-4 gap-1 rounded-md border bg-muted/35 p-1",
          validPaths.length > 0 ? "sm:flex-[0_0_40%]" : "w-full",
        )}
        role="tablist"
        aria-label="Workspace pages"
      >
        {workspacePages.map((page) => {
          const Icon = page.icon;
          const active = activePage === page.id;
          return (
            <button
              key={page.id}
              className={cn(
                "inline-flex h-7 min-w-0 items-center justify-center gap-1.5 rounded px-2 text-xs font-medium text-muted-foreground hover:bg-background hover:text-foreground",
                active && "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground",
              )}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => onActivatePage(page.id)}
              onFocus={() => onPrefetchPage(page.id)}
              onMouseEnter={() => onPrefetchPage(page.id)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{page.label}</span>
            </button>
          );
        })}
      </div>
      {validPaths.length > 0 && (
        <div className="flex min-w-0 flex-[1_1_60%] items-center gap-1 overflow-hidden">
          <div
            className="flex h-7 shrink-0 items-center rounded-md border bg-background px-2 text-xs font-semibold text-muted-foreground"
            aria-label={`${validPaths.length} saved scan folders`}
          >
            Folders {validPaths.length}
          </div>
          <button
            aria-label="Scroll saved folders left"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Scroll saved folders left"
            type="button"
            onClick={() => onScrollSavedPathTabs("left")}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <div
            ref={savedPathsRef}
            className="flex w-0 min-w-0 flex-1 items-end gap-1 overflow-x-auto overscroll-x-contain pt-1"
            role="group"
            aria-label="Saved scan paths"
          >
            {validPaths.map((entry) => {
              const active = scanRoot === entry.vault_root;
              const entryPrefersAiDocs = entry.prefer_ai_docs ?? true;
              const label = quickAccessLabel(entry);
              return (
                <div
                  key={`${entry.path}-${entry.vault_root}`}
                  className={cn(
                    "flex h-8 shrink-0 items-center overflow-hidden rounded-t-md border border-b-0 text-xs font-medium",
                    active
                      ? "border-primary border-t-2 bg-background text-foreground shadow-sm"
                      : "bg-muted/60 text-muted-foreground hover:bg-background hover:text-foreground",
                  )}
                >
                  <button
                    className="h-full max-w-[220px] truncate px-3"
                    title={entry.vault_root}
                    type="button"
                    onClick={() => onScan(entry.path, { preserveSavedPathOrder: true, preferAiDocs: entryPrefersAiDocs })}
                  >
                    {label}
                  </button>
                  <button
                    aria-label={`${entryPrefersAiDocs ? "Disable" : "Enable"} ai_docs preference for ${label}`}
                    aria-pressed={entryPrefersAiDocs}
                    className={cn(
                      "flex h-full items-center border-l border-border px-2 text-[11px] hover:bg-muted",
                      entryPrefersAiDocs ? "bg-primary/10 text-primary" : "text-muted-foreground",
                    )}
                    title={entryPrefersAiDocs ? "ai_docs preferred for this path" : "selected folder preferred for this path"}
                    type="button"
                    onClick={() =>
                      onScan(entry.path, {
                        preserveSavedPathOrder: true,
                        preferAiDocs: !entryPrefersAiDocs,
                      })
                    }
                  >
                    ai_docs
                  </button>
                  <button
                    aria-label={`Open saved path ${label} in Explorer`}
                    className="flex h-full w-7 items-center justify-center border-l border-border hover:bg-muted"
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
                    aria-label={`Remove saved path ${label}`}
                    className="flex h-full w-6 items-center justify-center border-l border-border hover:bg-muted"
                    title="Remove saved path"
                    type="button"
                    onClick={() => onRemoveValidPath(entry)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          <button
            aria-label="Scroll saved folders right"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Scroll saved folders right"
            type="button"
            onClick={() => onScrollSavedPathTabs("right")}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
