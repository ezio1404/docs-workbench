import {
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FolderTree,
  Folder,
  GripVertical,
  Hash,
  Library,
  ListTree,
  Minus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { memo, useState, type Dispatch, type SetStateAction } from "react";

import { TreeItems } from "@/components/DocumentTree";
import { EmptyState } from "@/components/EmptyState";
import { useCommandPalette } from "@/features/command-palette/CommandPaletteProvider";
import { TagsView } from "@/features/connections/TagsView";
import { FacetsView } from "@/features/connections/FacetsView";
import { SourceColumnNav, type SidebarSection } from "@/features/explorer/SourceColumnNav";
import { SourceColumnToolbar } from "@/features/explorer/SourceColumnToolbar";
import { TreeContextMenu } from "@/features/explorer/TreeContextMenu";
import { useExplorer } from "@/features/explorer/useExplorer";
import type { ExplorerActions } from "@/features/explorer/useExplorerActions";
import { selectedReaderPath, useReaderSelection } from "@/features/reader/readerSelectionStore";
import type { DocumentSummary } from "@/lib/api";
import {
  compactCount,
  type ScanStatus,
  type TreeNode,
  type TreeSortDir,
  type TreeSortMode,
} from "@/lib/workbench";
import { cn } from "@/lib/utils";

export type SourceColumnMode = "tree" | "sources" | "tags" | "facets";

// One source of truth for the four views so the icon-only switcher and the
// collapsed rail render the same icon + label set.
const VIEW_MODES: { mode: SourceColumnMode; label: string; Icon: typeof ListTree }[] = [
  { mode: "tree", label: "Tree", Icon: ListTree },
  { mode: "sources", label: "Sources", Icon: Library },
  { mode: "tags", label: "Tags", Icon: Hash },
  { mode: "facets", label: "Facets", Icon: SlidersHorizontal },
];

// Memoized: a file switch changes none of these props (selection is read from
// the store), so clicking a tree row no longer re-renders the whole column.
export const AppShellSourceColumn = memo(function AppShellSourceColumn({
  activeSource,
  closedTreeKeys,
  collapseAllFolders,
  documentsByPath,
  documentsBySource,
  error,
  explorerActions,
  onEditInWorkbench,
  onOpenDocument,
  onOpenDocumentPinned,
  onPrefetchDocument,
  onReorderSource,
  onToggleFolder,
  openingFilePath,
  readerLayoutFocused,
  scanRoot,
  scanStatus,
  selectedSourceFilters,
  selectedSourceSet,
  setSelectedSourceFilters,
  setSourceColumnMode,
  setTreeSortDir,
  setTreeSortMode,
  sourceColumnCollapsed,
  sourceColumnMode,
  sources,
  toggleSourceColumn,
  treeFolderKeys,
  treeSortDir,
  treeSortMode,
  treesBySource,
  vaultId,
  visibleSources,
}: {
  activeSource?: string;
  closedTreeKeys: Record<string, boolean>;
  collapseAllFolders: () => void;
  documentsByPath: Record<string, DocumentSummary>;
  documentsBySource: Record<string, DocumentSummary[]>;
  error: string;
  explorerActions: ExplorerActions;
  onEditInWorkbench: (path: string) => void;
  onOpenDocument: (path: string) => void;
  onOpenDocumentPinned: (path: string) => void;
  onPrefetchDocument: (path: string) => void;
  onReorderSource: (dragSource: string, dropSource: string) => void;
  onToggleFolder: (key: string) => void;
  openingFilePath: string;
  readerLayoutFocused: boolean;
  scanRoot?: string;
  scanStatus: ScanStatus;
  selectedSourceFilters: string[];
  selectedSourceSet: Set<string>;
  setSelectedSourceFilters: Dispatch<SetStateAction<string[]>>;
  setSourceColumnMode: (mode: SourceColumnMode) => void;
  setTreeSortDir: (dir: TreeSortDir) => void;
  setTreeSortMode: (mode: TreeSortMode) => void;
  sourceColumnCollapsed: boolean;
  sourceColumnMode: SourceColumnMode;
  sources: string[];
  toggleSourceColumn: () => void;
  treeFolderKeys: string[];
  treeSortDir: TreeSortDir;
  treeSortMode: TreeSortMode;
  treesBySource: Record<string, TreeNode[]>;
  vaultId: string;
  visibleSources: string[];
}) {
  const [dragSource, setDragSource] = useState<string | null>(null);
  const [dragOverSource, setDragOverSource] = useState<string | null>(null);
  // Top-nav section. "notes" shows the document tree; the others are scaffolded
  // placeholders for now.
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>("notes");
  const { toggleCommandPalette } = useCommandPalette();

  // The explorer hook owns the right-click menu, inline create/rename drafts,
  // selection, and IDE keyboard navigation; the column just wires its output
  // into the tree rows, source headers, and the menu element.
  const explorer = useExplorer({
    actions: explorerActions,
    onEditInWorkbench,
    onOpenDocument,
    onToggleFolder,
    visibleSources,
    treesBySource,
    closedTreeKeys,
  });

  // Tags and Facets are both flat metadata browsers, not the source tree, so
  // they share the tree-gating logic (hide the source tree, the Sort row, and
  // the Collapse/Clear button).
  const isMetadataView = sourceColumnMode === "tags" || sourceColumnMode === "facets";
  const inNotes = sidebarSection === "notes";
  // Only the flat Tags/Facets lists highlight the selection here; in tree mode
  // the rows subscribe themselves, so the column stays out of the switch.
  const selectedPath = useReaderSelection((state) => (isMetadataView ? selectedReaderPath(state) ?? undefined : undefined));

  // Switching view also returns to the notes tree (the way back from a
  // scaffolded section placeholder).
  const selectMode = (mode: SourceColumnMode) => {
    setSourceColumnMode(mode);
    setSidebarSection("notes");
  };

  // Toolbar create opens an inline draft row (confirm the name first), like the
  // right-click menu, targeting the selected folder/source or the root.
  const handleNewFile = () => explorer.beginCreate("new-file", selectedReaderPath(useReaderSelection.getState()) ?? undefined);
  const handleNewFolder = () => explorer.beginCreate("new-folder", selectedReaderPath(useReaderSelection.getState()) ?? undefined);
  const handleQuickNote = () => {
    // Create at root and let it surface in the tree on the rescan; opening it
    // immediately would race the scan that makes the new doc known.
    void explorerActions.createFile("", `quick-note-${Date.now().toString().slice(-6)}`);
  };

  // Collapsed: a thin rail with an expand button and the four view icons. Tapping
  // a view icon both expands the column and selects that view.
  if (sourceColumnCollapsed) {
    return (
      <aside
        className={cn(
          "app-chrome-sidebar flex min-h-0 flex-col items-center gap-1 overflow-y-auto border-r bg-muted/35 py-2 max-lg:shrink-0 max-lg:flex-row max-lg:border-b max-lg:px-3 max-lg:py-1 max-lg:border-r-0",
          readerLayoutFocused && "hidden",
        )}
      >
        <button
          aria-label="Expand sources"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
          title="Expand sources"
          type="button"
          onClick={toggleSourceColumn}
        >
          <ChevronsRight className="h-4 w-4" />
        </button>
        <div className="my-1 h-px w-6 bg-border max-lg:mx-1 max-lg:my-0 max-lg:h-6 max-lg:w-px" />
        {VIEW_MODES.map(({ mode, label, Icon }) => (
          <button
            key={mode}
            aria-label={label}
            aria-pressed={sourceColumnMode === mode}
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground",
              sourceColumnMode === mode && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
            )}
            title={label}
            type="button"
            onClick={() => {
              selectMode(mode);
              toggleSourceColumn();
            }}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </aside>
    );
  }

  return (
    <aside
      className={cn("app-chrome-sidebar reader-main-scroll min-h-0 overflow-auto border-r bg-muted/35 p-3 outline-none max-lg:absolute max-lg:inset-0 max-lg:z-30 max-lg:bg-background", readerLayoutFocused && "hidden")}
      tabIndex={0}
      onKeyDown={explorer.onContainerKeyDown}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            aria-label="Collapse sources"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
            title="Collapse sources"
            type="button"
            onClick={toggleSourceColumn}
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-semibold uppercase text-muted-foreground">Sources</span>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {selectedSourceFilters.length > 0
            ? `${compactCount(selectedSourceFilters.length)} selected`
            : `${compactCount(sources.length)} ${sources.length === 1 ? "source" : "sources"}`}
        </span>
      </div>
      <SourceColumnToolbar
        sourceColumnMode={sourceColumnMode}
        onSelectMode={selectMode}
        isMetadataView={isMetadataView}
        inNotes={inNotes}
        scanRoot={scanRoot}
        treeSortMode={treeSortMode}
        setTreeSortMode={setTreeSortMode}
        treeSortDir={treeSortDir}
        setTreeSortDir={setTreeSortDir}
        onOpenSearch={toggleCommandPalette}
        onNewFile={handleNewFile}
        onNewFolder={handleNewFolder}
      />
      <SourceColumnNav activeSection={sidebarSection} onSelectSection={setSidebarSection} onQuickNote={handleQuickNote} />
      {(error || openingFilePath || !scanRoot) && (
        <div className="mb-3 rounded-md border bg-background p-2 text-xs text-muted-foreground">
          <div>Status: {scanStatus}</div>
          {scanRoot && <div className="truncate">Root: {scanRoot}</div>}
          {openingFilePath && <div className="mt-1 truncate">Opening: {openingFilePath}</div>}
          {error && <div className="mt-1 text-red-600">{error}</div>}
        </div>
      )}
      {!scanRoot && <p className="text-sm text-muted-foreground">Scan a docs folder, an ai_docs folder, or a project folder that contains ai_docs.</p>}
      {!inNotes ? (
        <EmptyState
          icon={FolderTree}
          title={`${sidebarSection === "tasks" ? "Tasks" : sidebarSection === "archive" ? "Archive" : "Trash"} — coming soon`}
          hint="This area is scaffolded. Pick a view (Tree / Sources / Tags / Facets) to return to your notes."
        />
      ) : (
        <>
          {!isMetadataView && scanRoot && (
            <div className="mb-1 flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notes</span>
              {sourceColumnMode === "tree" ? (
                <button
                  aria-label="Collapse all folders"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={treeFolderKeys.length === 0}
                  title="Collapse all folders"
                  type="button"
                  onClick={collapseAllFolders}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  aria-label="Clear selection"
                  className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={selectedSourceFilters.length === 0}
                  title="Clear selection"
                  type="button"
                  onClick={() => setSelectedSourceFilters([])}
                >
                  <X className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          )}
          {sourceColumnMode === "tags" && scanRoot && (
            <TagsView documentsByPath={documentsByPath} selectedPath={selectedPath} vaultId={vaultId} onOpen={onOpenDocument} onPrefetch={onPrefetchDocument} />
          )}
          {sourceColumnMode === "facets" && scanRoot && (
            <FacetsView documentsByPath={documentsByPath} selectedPath={selectedPath} vaultId={vaultId} onOpen={onOpenDocument} onPrefetch={onPrefetchDocument} />
          )}
          {!isMetadataView && scanRoot && (sourceColumnMode === "sources" ? sources : visibleSources).length === 0 && (
            <EmptyState
              icon={FolderTree}
              title={selectedSourceFilters.length > 0 ? "No sources match this filter" : "No documents found"}
              hint={
                selectedSourceFilters.length > 0
                  ? "Clear the source filter to see the full tree."
                  : "This folder has no Markdown, office, or text documents the workbench can read."
              }
            />
          )}
          <div className={cn("space-y-1", sourceColumnMode === "sources" && "space-y-1.5", isMetadataView && "hidden")}>
            {(sourceColumnMode === "sources" ? sources : visibleSources).map((source) => {
              const sourceKey = `source:${source}`;
              const sourceLabel = source === "." ? "root" : source;
              const sourceDocuments = documentsBySource[source] || [];
              const isSourceClosed = closedTreeKeys[sourceKey];
              const isActiveSource = activeSource === source;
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
                    <Folder className={cn("h-4 w-4 shrink-0 text-muted-foreground", isActiveSource && "text-primary")} />
                    <span className="min-w-0 flex-1 truncate font-medium">{sourceLabel}</span>
                    {isSourceSelected && <span className="shrink-0 text-xs font-semibold text-primary">selected</span>}
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{compactCount(sourceDocuments.length)}</span>
                  </button>
                );
              }
              // The "." source is the loose scan-root files: no "root" header,
              // no drag/reorder — its files/folders render straight at the top.
              if (source === ".") {
                return (
                  <TreeItems
                    key={source}
                    nodes={treesBySource[source] || []}
                    parentKey={sourceKey}
                    closedKeys={closedTreeKeys}
                    onToggleFolder={onToggleFolder}
                    onOpen={onOpenDocument}
                    onOpenPinned={onOpenDocumentPinned}
                    onPrefetch={onPrefetchDocument}
                    onContextMenu={explorer.onTreeContextMenu}
                    {...explorer.treeProps}
                  />
                );
              }
              const isDropTarget = dragOverSource === source && dragSource !== null && dragSource !== source;
              return (
                <section
                  key={source}
                  className={cn(
                    "rounded-md",
                    isDropTarget && "bg-primary/5 ring-1 ring-dashed ring-primary/60",
                    dragSource === source && "opacity-50",
                  )}
                  onDragOver={(event) => {
                    if (dragSource === null) return;
                    event.preventDefault();
                    if (dragOverSource !== source) setDragOverSource(source);
                  }}
                  onDragLeave={() => {
                    if (dragOverSource === source) setDragOverSource(null);
                  }}
                  onDrop={(event) => {
                    if (dragSource === null) return;
                    event.preventDefault();
                    onReorderSource(dragSource, source);
                    setDragSource(null);
                    setDragOverSource(null);
                  }}
                >
                  <div
                    className="group flex items-center"
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", source);
                      setDragSource(source);
                    }}
                    onDragEnd={() => {
                      setDragSource(null);
                      setDragOverSource(null);
                    }}
                  >
                    <span
                      aria-hidden
                      className="-ml-0.5 cursor-grab text-muted-foreground/40 opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
                      title="Drag to reorder source"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </span>
                    <button
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-1 text-left text-sm font-semibold text-foreground hover:bg-muted",
                        explorer.selectedKey === sourceKey && "bg-accent text-accent-foreground",
                      )}
                      type="button"
                      onClick={() => onToggleFolder(sourceKey)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        explorer.onTreeContextMenu(
                          { kind: "folder", path: source === "." ? "" : source, name: sourceLabel, parentPath: "", folderKey: sourceKey },
                          event.clientX,
                          event.clientY,
                        );
                      }}
                    >
                      {isSourceClosed ? (
                        <ChevronRight className="tree-disclosure-arrow h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="tree-disclosure-arrow h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{sourceLabel}</span>
                      {sourceDocuments.length > 0 && (
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{compactCount(sourceDocuments.length)}</span>
                      )}
                    </button>
                  </div>
                  {!isSourceClosed && (
                    <div className="ml-2 border-l pl-1.5">
                      <TreeItems
                        nodes={treesBySource[source] || []}
                        parentKey={sourceKey}
                        closedKeys={closedTreeKeys}
                        onToggleFolder={onToggleFolder}
                        onOpen={onOpenDocument}
                        onOpenPinned={onOpenDocumentPinned}
                        onPrefetch={onPrefetchDocument}
                        onContextMenu={explorer.onTreeContextMenu}
                        {...explorer.treeProps}
                      />
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
      {explorer.menu && <TreeContextMenu menu={explorer.menu} onAction={explorer.onMenuAction} />}
    </aside>
  );
});
