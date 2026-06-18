import {
  ArrowDownAZ,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  Clock,
  FilePlus,
  FolderPlus,
  Hash,
  Library,
  ListTree,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";

import type { SourceColumnMode } from "@/components/AppShellSourceColumn";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TreeSortDir, TreeSortMode } from "@/lib/workbench";
import { cn } from "@/lib/utils";

const VIEW_MODES: { mode: SourceColumnMode; label: string; Icon: typeof ListTree }[] = [
  { mode: "tree", label: "Tree", Icon: ListTree },
  { mode: "sources", label: "Sources", Icon: Library },
  { mode: "tags", label: "Tags", Icon: Hash },
  { mode: "facets", label: "Facets", Icon: SlidersHorizontal },
];

const SORT_MODES: { mode: TreeSortMode; label: string; Icon: typeof Clock }[] = [
  { mode: "name", label: "Name (A–Z)", Icon: ArrowDownAZ },
  { mode: "modified", label: "Recently modified", Icon: Clock },
];

const iconButton = "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

export function SourceColumnToolbar({
  sourceColumnMode,
  onSelectMode,
  isMetadataView,
  inNotes,
  scanRoot,
  treeSortMode,
  setTreeSortMode,
  treeSortDir,
  setTreeSortDir,
  onOpenSearch,
  onNewFile,
  onNewFolder,
}: {
  sourceColumnMode: SourceColumnMode;
  onSelectMode: (mode: SourceColumnMode) => void;
  isMetadataView: boolean;
  inNotes: boolean;
  scanRoot?: string;
  treeSortMode: TreeSortMode;
  setTreeSortMode: (mode: TreeSortMode) => void;
  treeSortDir: TreeSortDir;
  setTreeSortDir: (dir: TreeSortDir) => void;
  onOpenSearch: () => void;
  onNewFile: () => void;
  onNewFolder: () => void;
}) {
  const showTreeControls = inNotes && sourceColumnMode === "tree" && Boolean(scanRoot);
  const showCreate = inNotes && Boolean(scanRoot) && !isMetadataView;
  const SortIcon = SORT_MODES.find((entry) => entry.mode === treeSortMode)?.Icon ?? ArrowDownAZ;
  const [sortOpen, setSortOpen] = useState(false);
  return (
    <div className="mb-3 space-y-2">
      <div className="flex items-center gap-1.5">
        <button
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          title="Search (⌘P)"
          type="button"
          onClick={onOpenSearch}
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 truncate text-left">Search</span>
          <kbd className="shrink-0 rounded border px-1 text-[10px] font-medium">⌘P</kbd>
        </button>
        {showTreeControls && (
          <Popover open={sortOpen} onOpenChange={setSortOpen}>
            <PopoverTrigger asChild>
              <button aria-label="Sort order" className={iconButton} title="Sort order" type="button">
                <SortIcon className="h-3.5 w-3.5" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 space-y-1 p-1.5">
              {SORT_MODES.map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  aria-checked={treeSortMode === mode}
                  role="menuitemradio"
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted",
                    treeSortMode === mode && "font-medium",
                  )}
                  onClick={() => setTreeSortMode(mode)}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {treeSortMode === mode && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                </button>
              ))}
              <div className="my-1 h-px bg-border" />
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                onClick={() => setTreeSortDir(treeSortDir === "asc" ? "desc" : "asc")}
              >
                {treeSortDir === "asc" ? (
                  <ArrowUpNarrowWide className="h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ArrowDownWideNarrow className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate">{treeSortDir === "asc" ? "Ascending" : "Descending"}</span>
              </button>
            </PopoverContent>
          </Popover>
        )}
        {showCreate && (
          <>
            <button aria-label="New file" className={iconButton} title="New file" type="button" onClick={onNewFile}>
              <FilePlus className="h-3.5 w-3.5" />
            </button>
            <button aria-label="New folder" className={iconButton} title="New folder" type="button" onClick={onNewFolder}>
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
      <div className="grid grid-cols-4 rounded-full border bg-background p-0.5" role="group" aria-label="Source column view">
        {VIEW_MODES.map(({ mode, label, Icon }) => (
          <button
            key={mode}
            aria-label={label}
            aria-pressed={inNotes && sourceColumnMode === mode}
            className={cn(
              "inline-flex h-7 min-w-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground",
              inNotes && sourceColumnMode === mode && "bg-primary text-primary-foreground shadow-sm hover:text-primary-foreground",
            )}
            title={label}
            type="button"
            onClick={() => onSelectMode(mode)}
          >
            <Icon className="h-4 w-4 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}
