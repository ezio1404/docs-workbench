import { ChevronDown, ChevronRight, FileCode2, FileSpreadsheet, FileText, FileType2, Folder } from "lucide-react";
import { memo, useMemo, useState, type ReactNode } from "react";

import { documentTypeMeta } from "@/components/DocumentTypePill";
import { BOARD_DRAG_TYPE } from "@/features/board/citation";
import { selectReaderIntent, selectedReaderPath, useReaderSelection } from "@/features/reader/readerSelectionStore";
import type { DocumentSummary } from "@/lib/api";
import type { ExplorerTarget, TreeEditDraft, TreeNode } from "@/lib/workbench";
import { compactCount, countTreeDocuments, folderKey } from "@/lib/workbench";
import { cn } from "@/lib/utils";

const parentDirOf = (path: string) => path.split("/").slice(0, -1).join("/");

// Inline name editor for rename / new-file / new-folder. Enter commits a
// non-empty name; Escape or blur cancels (you must confirm with Enter).
function TreeEditRow({ mode, initialName, onCommit, onCancel }: {
  mode: TreeEditDraft["mode"];
  initialName: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialName);
  const Icon = mode === "new-folder" ? Folder : FileText;
  return (
    <div className="flex items-center gap-2 rounded-md px-1.5 py-1">
      <Icon className="h-4 w-4 shrink-0 text-primary" />
      {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
      <input
        aria-label={mode === "rename" ? "New name" : mode === "new-folder" ? "New folder name" : "New file name"}
        autoFocus
        className="min-w-0 flex-1 rounded border bg-background px-1 text-sm outline-none ring-1 ring-primary/50"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onBlur={onCancel}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            const next = value.trim();
            if (next) onCommit(next);
            else onCancel();
          } else if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          }
        }}
      />
    </div>
  );
}

// Calm, ZenNotes-style icons: the shape still distinguishes office/web/text
// formats by renderer, but the row stays monochrome (muted) instead of tinting
// per type — color is reserved for selection/active state.
function DocumentIcon({ document }: { document?: DocumentSummary }) {
  const meta = document ? documentTypeMeta(document) : null;
  const renderer = document?.renderer;
  const extension = meta?.extension;

  let Icon = FileText;
  if (renderer === "spreadsheet" || extension === ".csv" || extension === ".xlsx") Icon = FileSpreadsheet;
  else if (renderer === "docx" || extension === ".docx") Icon = FileType2;
  else if (renderer === "html" || extension === ".htm" || extension === ".html") Icon = FileCode2;

  return (
    <span
      className="shrink-0 text-muted-foreground group-data-[tree-document-active=true]:text-primary-foreground"
      title={meta?.title}
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

function collectDocumentPaths(nodes: TreeNode[], paths = new Set<string>()) {
  nodes.forEach((node) => {
    if (node.path) paths.add(node.path);
    else collectDocumentPaths(node.children, paths);
  });
  return paths;
}

// One file row. It subscribes to its own selection in the reader store, so a
// file switch re-renders exactly the old and the new row — never the tree.
const TreeDocumentButton = memo(function TreeDocumentButton({
  node,
  label,
  trackSelection,
  selected,
  onOpen,
  onOpenPinned,
  onPrefetch,
  onContextMenu,
}: {
  node: TreeNode;
  label: string;
  trackSelection: boolean;
  selected: boolean;
  onOpen: (path: string) => void;
  onOpenPinned?: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onContextMenu?: (target: ExplorerTarget, x: number, y: number) => void;
}) {
  const path = node.path as string;
  const active = useReaderSelection((state) => trackSelection && selectedReaderPath(state) === path);
  return (
    // Compact, IDE-style one-line row: the full path lives in the title
    // tooltip rather than a second line, so deep trees stay readable.
    <button
      className={cn(
        "group flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted data-[tree-document-active=true]:bg-primary data-[tree-document-active=true]:text-primary-foreground data-[tree-document-active=true]:hover:bg-primary",
        selected && "bg-accent text-accent-foreground",
      )}
      title={node.document?.path || node.name}
      type="button"
      data-tree-document-path={path}
      data-tree-document-active={active ? "true" : undefined}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "copy";
        event.dataTransfer.setData(BOARD_DRAG_TYPE, path);
      }}
      onClick={() => onOpen(path)}
      onDoubleClick={() => onOpenPinned?.(path)}
      onContextMenu={(event) => {
        event.preventDefault();
        onContextMenu?.({ kind: "file", path, name: node.name, parentPath: parentDirOf(path) }, event.clientX, event.clientY);
      }}
      onFocus={() => onPrefetch?.(path)}
      onMouseEnter={() => onPrefetch?.(path)}
      // Highlight on press (before click) so it paints ahead of the open.
      onPointerDown={(event) => {
        if (trackSelection && event.button === 0) selectReaderIntent(path);
      }}
    >
      {/* spacer aligns the file icon under folder icons (folders have a leading chevron) */}
      <span aria-hidden className="w-4 shrink-0" />
      <DocumentIcon document={node.document} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
});

// Children container of an open folder; its border marks "the selected
// document is somewhere inside". Subscribes with a precomputed path set so only
// the folders whose answer flipped re-render.
function FolderChildren({ nodes, trackSelection, children }: { nodes: TreeNode[]; trackSelection: boolean; children: ReactNode }) {
  const paths = useMemo(() => collectDocumentPaths(nodes), [nodes]);
  const containsSelected = useReaderSelection((state) => {
    const selectedPath = trackSelection ? selectedReaderPath(state) : null;
    return selectedPath !== null && paths.has(selectedPath);
  });
  return <div className={cn("ml-2 border-l pl-1.5", containsSelected && "border-primary/25")}>{children}</div>;
}

// memo matters here: the shell re-renders on every reader state change (e.g.
// the scroll spy's per-section activeHeadingKey update), and re-rendering the
// full recursive tree (~800 nodes on a large vault) was the main source of
// scroll jank. All props are kept referentially stable by the callers; the
// selection highlight comes from the reader store, not from props.
export const TreeItems = memo(function TreeItems({
  nodes,
  trackSelection = true,
  parentKey,
  closedKeys,
  onToggleFolder,
  onOpen,
  onOpenPinned,
  onPrefetch,
  onContextMenu,
  selectedKey,
  editDraft,
  onCommitDraft,
  onCancelDraft,
}: {
  nodes: TreeNode[];
  // Highlight the reader's selected document (off for pickers like Compare's).
  trackSelection?: boolean;
  parentKey: string;
  closedKeys: Record<string, boolean>;
  onToggleFolder: (key: string) => void;
  onOpen: (path: string) => void;
  // Double-click "keep open" gesture: promotes a provisional preview tab.
  onOpenPinned?: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onContextMenu?: (target: ExplorerTarget, x: number, y: number) => void;
  selectedKey?: string;
  editDraft?: TreeEditDraft | null;
  onCommitDraft?: (name: string) => void;
  onCancelDraft?: () => void;
}) {
  // A new-file / new-folder draft renders as an extra row at the top of its
  // target folder's children (targetKey === this level's parentKey).
  const showCreateDraft = editDraft && editDraft.mode !== "rename" && editDraft.targetKey === parentKey;

  return (
    <div className="space-y-0.5">
      {showCreateDraft && editDraft && (
        <TreeEditRow
          mode={editDraft.mode}
          initialName={editDraft.initialName}
          onCommit={(name) => onCommitDraft?.(name)}
          onCancel={() => onCancelDraft?.()}
        />
      )}
      {nodes.map((node) => {
        if (node.path) {
          const label = node.document?.display_title || node.name;
          if (editDraft?.mode === "rename" && editDraft.targetKey === node.path) {
            return (
              <TreeEditRow
                key={node.path}
                mode="rename"
                initialName={node.name}
                onCommit={(name) => onCommitDraft?.(name)}
                onCancel={() => onCancelDraft?.()}
              />
            );
          }
          return (
            <TreeDocumentButton
              key={node.path}
              node={node}
              label={label}
              trackSelection={trackSelection}
              selected={selectedKey === node.path}
              onOpen={onOpen}
              onOpenPinned={onOpenPinned}
              onPrefetch={onPrefetch}
              onContextMenu={onContextMenu}
            />
          );
        }
        const key = folderKey(parentKey, node.name);
        const folderPath = key.replace(/^source:/, "");
        const isClosed = closedKeys[key];
        const folderCount = countTreeDocuments(node.children);
        if (editDraft?.mode === "rename" && editDraft.targetKey === key) {
          return (
            <div key={key} className="rounded-md border border-transparent p-0.5">
              <TreeEditRow
                mode="rename"
                initialName={node.name}
                onCommit={(name) => onCommitDraft?.(name)}
                onCancel={() => onCancelDraft?.()}
              />
            </div>
          );
        }
        return (
          <div key={key}>
            <button
              className={cn(
                "group flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm font-medium text-foreground hover:bg-muted",
                selectedKey === key && "bg-accent text-accent-foreground",
              )}
              type="button"
              onClick={() => onToggleFolder(key)}
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu?.(
                  { kind: "folder", path: folderPath, name: node.name, parentPath: parentDirOf(folderPath), folderKey: key },
                  event.clientX,
                  event.clientY,
                );
              }}
            >
              {isClosed ? (
                <ChevronRight className="tree-disclosure-arrow h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronDown className="tree-disclosure-arrow h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{node.name}</span>
              {folderCount > 0 && (
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{compactCount(folderCount)}</span>
              )}
            </button>
            {!isClosed && (
              <FolderChildren nodes={node.children} trackSelection={trackSelection}>
                <TreeItems
                  nodes={node.children}
                  trackSelection={trackSelection}
                  parentKey={key}
                  closedKeys={closedKeys}
                  onToggleFolder={onToggleFolder}
                  onOpen={onOpen}
                  onOpenPinned={onOpenPinned}
                  onPrefetch={onPrefetch}
                  onContextMenu={onContextMenu}
                  selectedKey={selectedKey}
                  editDraft={editDraft}
                  onCommitDraft={onCommitDraft}
                  onCancelDraft={onCancelDraft}
                />
              </FolderChildren>
            )}
          </div>
        );
      })}
    </div>
  );
});
