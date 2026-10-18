import { ChevronDown, ChevronRight, FileCode2, FileSpreadsheet, FileText, FileType2, Folder } from "lucide-react";
import { memo, useLayoutEffect, useMemo, useState } from "react";

import { documentTypeMeta } from "@/components/DocumentTypePill";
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

function markTreeDocumentActive(button: HTMLButtonElement) {
  document.querySelectorAll<HTMLElement>('[data-tree-document-active="true"]').forEach((activeButton) => {
    if (activeButton !== button) activeButton.removeAttribute("data-tree-document-active");
  });
  button.setAttribute("data-tree-document-active", "true");
}

function collectActiveAncestorKeys(nodes: TreeNode[], currentPath: string, parentKey: string, keys: Set<string>): boolean {
  let containsPath = false;
  nodes.forEach((node) => {
    if (node.path === currentPath) {
      containsPath = true;
      return;
    }
    if (node.path) return;
    const key = folderKey(parentKey, node.name);
    if (collectActiveAncestorKeys(node.children, currentPath, key, keys)) {
      keys.add(key);
      containsPath = true;
    }
  });
  return containsPath;
}

// memo matters here: the shell re-renders on every reader state change (e.g.
// the scroll spy's per-section activeHeadingKey update), and re-rendering the
// full recursive tree (~800 nodes on a large vault) was the main source of
// scroll jank. All props are kept referentially stable by the callers.
export const TreeItems = memo(function TreeItems({
  nodes,
  currentPath,
  parentKey,
  closedKeys,
  onToggleFolder,
  onOpen,
  onOpenPinned,
  onPrefetch,
  onContextMenu,
  activeAncestorKeys,
  selectedKey,
  editDraft,
  onCommitDraft,
  onCancelDraft,
}: {
  nodes: TreeNode[];
  currentPath?: string;
  parentKey: string;
  closedKeys: Record<string, boolean>;
  onToggleFolder: (key: string) => void;
  onOpen: (path: string) => void;
  // Double-click "keep open" gesture: promotes a provisional preview tab.
  onOpenPinned?: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onContextMenu?: (target: ExplorerTarget, x: number, y: number) => void;
  activeAncestorKeys?: Set<string>;
  selectedKey?: string;
  editDraft?: TreeEditDraft | null;
  onCommitDraft?: (name: string) => void;
  onCancelDraft?: () => void;
}) {
  const activeKeys = useMemo(() => {
    if (activeAncestorKeys) return activeAncestorKeys;
    const keys = new Set<string>();
    if (currentPath) collectActiveAncestorKeys(nodes, currentPath, parentKey, keys);
    return keys;
  }, [activeAncestorKeys, currentPath, nodes, parentKey]);

  // Sync DOM data attribute to currentPath for non-click activations (URL deep link,
  // command palette). Click-driven activation is handled imperatively in onPointerDown
  // so the highlight commits within the click frame, before React rerenders.
  useLayoutEffect(() => {
    document.querySelectorAll<HTMLElement>("[data-tree-document-path]").forEach((button) => {
      const isActive = button.getAttribute("data-tree-document-path") === currentPath;
      if (isActive) {
        button.setAttribute("data-tree-document-active", "true");
      } else if (button.hasAttribute("data-tree-document-active")) {
        button.removeAttribute("data-tree-document-active");
      }
    });
  }, [currentPath]);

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
            // Compact, IDE-style one-line row: the full path lives in the title
            // tooltip rather than a second line, so deep trees stay readable.
            <button
              key={node.path}
              className={cn(
                "group flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted data-[tree-document-active=true]:bg-primary data-[tree-document-active=true]:text-primary-foreground data-[tree-document-active=true]:hover:bg-primary",
                selectedKey === node.path && "bg-accent text-accent-foreground",
              )}
              title={node.document?.path || node.name}
              type="button"
              data-tree-document-path={node.path}
              onClick={(event) => {
                markTreeDocumentActive(event.currentTarget);
                onOpen(node.path as string);
              }}
              onDoubleClick={() => onOpenPinned?.(node.path as string)}
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu?.(
                  { kind: "file", path: node.path as string, name: node.name, parentPath: parentDirOf(node.path as string) },
                  event.clientX,
                  event.clientY,
                );
              }}
              onFocus={() => onPrefetch?.(node.path as string)}
              onMouseEnter={() => onPrefetch?.(node.path as string)}
              onPointerDown={(event) => markTreeDocumentActive(event.currentTarget)}
            >
              {/* spacer aligns the file icon under folder icons (folders have a leading chevron) */}
              <span aria-hidden className="w-4 shrink-0" />
              <DocumentIcon document={node.document} />
              <span className="min-w-0 flex-1 truncate">{label}</span>
            </button>
          );
        }
        const key = folderKey(parentKey, node.name);
        const folderPath = key.replace(/^source:/, "");
        const isClosed = closedKeys[key];
        const containsActivePath = activeKeys.has(key);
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
              <div className={cn("ml-2 border-l pl-1.5", containsActivePath && "border-primary/25")}>
                <TreeItems
                  nodes={node.children}
                  currentPath={currentPath}
                  parentKey={key}
                  closedKeys={closedKeys}
                  onToggleFolder={onToggleFolder}
                  onOpen={onOpen}
                  onOpenPinned={onOpenPinned}
                  onPrefetch={onPrefetch}
                  onContextMenu={onContextMenu}
                  activeAncestorKeys={activeKeys}
                  selectedKey={selectedKey}
                  editDraft={editDraft}
                  onCommitDraft={onCommitDraft}
                  onCancelDraft={onCancelDraft}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
