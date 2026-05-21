import {
  ChevronDown,
  ChevronRight,
  Folder,
  Library,
  ListTree,
  Minus,
  Plus,
  X,
} from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

import { TreeItems } from "@/components/DocumentTree";
import { Button } from "@/components/ui/button";
import type { DocumentSummary, ReadResult } from "@/lib/api";
import { compactCount, type ScanStatus, type TreeNode } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export type SourceColumnMode = "tree" | "sources";

export function AppShellSourceColumn({
  activeDocument,
  closedTreeKeys,
  collapseAllFolders,
  documentsBySource,
  error,
  onOpenDocument,
  onPrefetchDocument,
  onToggleFolder,
  openingFilePath,
  readerLayoutFocused,
  scanRoot,
  scanStatus,
  selectedPath,
  selectedSourceFilters,
  selectedSourceSet,
  setSelectedSourceFilters,
  setSourceColumnMode,
  sourceColumnMode,
  sources,
  treeFolderKeys,
  treesBySource,
  visibleSources,
}: {
  activeDocument: ReadResult | null;
  closedTreeKeys: Record<string, boolean>;
  collapseAllFolders: () => void;
  documentsBySource: Record<string, DocumentSummary[]>;
  error: string;
  onOpenDocument: (path: string) => void;
  onPrefetchDocument: (path: string) => void;
  onToggleFolder: (key: string) => void;
  openingFilePath: string;
  readerLayoutFocused: boolean;
  scanRoot?: string;
  scanStatus: ScanStatus;
  selectedPath?: string;
  selectedSourceFilters: string[];
  selectedSourceSet: Set<string>;
  setSelectedSourceFilters: Dispatch<SetStateAction<string[]>>;
  setSourceColumnMode: (mode: SourceColumnMode) => void;
  sourceColumnMode: SourceColumnMode;
  sources: string[];
  treeFolderKeys: string[];
  treesBySource: Record<string, TreeNode[]>;
  visibleSources: string[];
}) {
  return (
    <aside className={cn("reader-main-scroll min-h-0 overflow-auto border-r bg-muted/35 p-3", readerLayoutFocused && "hidden")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Sources</div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {selectedSourceFilters.length > 0
            ? `${compactCount(selectedSourceFilters.length)} selected`
            : `${compactCount(sources.length)} ${sources.length === 1 ? "source" : "sources"}`}
        </span>
      </div>
      <div className="mb-3 flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 rounded-full border bg-background p-0.5" role="group" aria-label="Source column view">
          <button
            aria-pressed={sourceColumnMode === "tree"}
            className={cn(
              "inline-flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground",
              sourceColumnMode === "tree" && "bg-primary text-primary-foreground shadow-sm hover:text-primary-foreground",
            )}
            type="button"
            onClick={() => setSourceColumnMode("tree")}
          >
            <ListTree className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Tree</span>
          </button>
          <button
            aria-pressed={sourceColumnMode === "sources"}
            className={cn(
              "inline-flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground",
              sourceColumnMode === "sources" && "bg-primary text-primary-foreground shadow-sm hover:text-primary-foreground",
            )}
            type="button"
            onClick={() => setSourceColumnMode("sources")}
          >
            <Library className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Sources</span>
          </button>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={sourceColumnMode === "tree" ? treeFolderKeys.length === 0 : selectedSourceFilters.length === 0}
          onClick={sourceColumnMode === "tree" ? collapseAllFolders : () => setSelectedSourceFilters([])}
          title={sourceColumnMode === "tree" ? "Collapse all folders" : "Show all sources"}
          className="h-8 shrink-0"
        >
          {sourceColumnMode === "tree" ? <Minus className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          {sourceColumnMode === "tree" ? "Collapse" : "Clear"}
        </Button>
      </div>
      <div className="mb-3 rounded-md border bg-background p-2 text-xs text-muted-foreground">
        <div>Status: {scanStatus}</div>
        {scanRoot && <div className="truncate">Root: {scanRoot}</div>}
        {openingFilePath && <div className="mt-1 truncate">Opening: {openingFilePath}</div>}
        {error && <div className="mt-1 text-red-600">{error}</div>}
      </div>
      {!scanRoot && <p className="text-sm text-muted-foreground">Scan a docs folder, an ai_docs folder, or a project folder that contains ai_docs.</p>}
      <div className={cn("space-y-4", sourceColumnMode === "sources" && "space-y-2")}>
        {(sourceColumnMode === "sources" ? sources : visibleSources).map((source) => {
          const sourceKey = `source:${source}`;
          const sourceLabel = source === "." ? "root" : source;
          const sourceDocuments = documentsBySource[source] || [];
          const isSourceClosed = closedTreeKeys[sourceKey];
          const isActiveSource = activeDocument?.source === source;
          const isSourceSelected = selectedSourceSet.has(source);
          const isSourceVisible = selectedSourceFilters.length === 0 || isSourceSelected;
          if (sourceColumnMode === "sources") {
            return (
              <button
                key={source}
                aria-pressed={isSourceSelected}
                className={cn(
                  "flex w-full min-w-0 items-center gap-2 rounded-md border bg-background px-2 py-2 text-left text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60",
                  isSourceVisible && selectedSourceFilters.length > 0 && "border-primary/35 bg-accent/70 text-accent-foreground hover:bg-accent",
                  isActiveSource && "ring-1 ring-primary/30",
                )}
                title={`Toggle ${sourceLabel} in the source tree`}
                type="button"
                onClick={() => {
                  setSelectedSourceFilters((previous) =>
                    previous.includes(source) ? previous.filter((value) => value !== source) : [...previous, source],
                  );
                }}
              >
                <Folder className={cn("h-4 w-4 shrink-0 text-primary", isActiveSource && "fill-primary/15")} />
                <span className="min-w-0 flex-1 truncate font-semibold">{sourceLabel}</span>
                {isSourceSelected && (
                  <span className="shrink-0 rounded-full border border-primary/35 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    Selected
                  </span>
                )}
                <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground", isActiveSource && "text-accent-foreground/75")}>
                  {compactCount(sourceDocuments.length)} {sourceDocuments.length === 1 ? "doc" : "docs"}
                </span>
              </button>
            );
          }
          return (
            <section
              key={source}
              className={cn(
                "rounded-md border border-transparent p-1",
                isActiveSource && "border-primary/20 bg-accent/35",
              )}
            >
              <div
                className={cn(
                  "group mb-1 flex items-center gap-1 rounded-md bg-background",
                  isActiveSource && "border border-primary/20 bg-accent/70",
                )}
              >
                <button
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left text-xs font-bold uppercase text-muted-foreground hover:text-foreground",
                    isActiveSource && "text-accent-foreground",
                  )}
                  type="button"
                  onClick={() => onToggleFolder(sourceKey)}
                >
                  {isSourceClosed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                  <Folder className={cn("h-4 w-4 shrink-0 text-primary", isActiveSource && "fill-primary/15")} />
                  <span className="truncate">{sourceLabel}</span>
                </button>
                <button
                  aria-label={isSourceClosed ? `Expand ${sourceLabel}` : `Collapse ${sourceLabel}`}
                  className={cn(
                    "mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground",
                    isActiveSource && "text-accent-foreground/70",
                  )}
                  title={isSourceClosed ? "Expand source" : "Collapse source"}
                  type="button"
                  onClick={() => onToggleFolder(sourceKey)}
                >
                  {isSourceClosed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                </button>
              </div>
              {!isSourceClosed && (
                <TreeItems
                  nodes={treesBySource[source] || []}
                  currentPath={selectedPath}
                  parentKey={sourceKey}
                  closedKeys={closedTreeKeys}
                  onToggleFolder={onToggleFolder}
                  onOpen={onOpenDocument}
                  onPrefetch={onPrefetchDocument}
                />
              )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
