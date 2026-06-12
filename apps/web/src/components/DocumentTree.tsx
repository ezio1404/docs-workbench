import { ChevronDown, ChevronRight, FileCode2, FileSpreadsheet, FileText, FileType2, Folder, Minus, Plus } from "lucide-react";
import { useLayoutEffect, useMemo } from "react";

import { DocumentTypePill } from "@/components/DocumentTypePill";
import type { TreeNode } from "@/lib/workbench";
import { folderKey } from "@/lib/workbench";
import { cn } from "@/lib/utils";

function DocumentIcon({ renderer }: { renderer?: string }) {
  if (renderer === "spreadsheet") return <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0" />;
  if (renderer === "docx") return <FileType2 className="mt-0.5 h-4 w-4 shrink-0" />;
  if (renderer === "html") return <FileCode2 className="mt-0.5 h-4 w-4 shrink-0" />;
  return <FileText className="mt-0.5 h-4 w-4 shrink-0" />;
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

export function TreeItems({
  nodes,
  currentPath,
  parentKey,
  closedKeys,
  onToggleFolder,
  onOpen,
  onPrefetch,
  activeAncestorKeys,
}: {
  nodes: TreeNode[];
  currentPath?: string;
  parentKey: string;
  closedKeys: Record<string, boolean>;
  onToggleFolder: (key: string) => void;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  activeAncestorKeys?: Set<string>;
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

  return (
    <div className="space-y-1">
      {nodes.map((node) => {
        if (node.path) {
          const label = node.document?.display_title || node.name;
          const pathLabel = node.document?.path || node.name;
          return (
            <button
              key={node.path}
              className="group flex w-full min-w-0 items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted data-[tree-document-active=true]:bg-primary data-[tree-document-active=true]:text-primary-foreground data-[tree-document-active=true]:hover:bg-primary"
              title={node.document?.path || node.name}
              type="button"
              data-tree-document-path={node.path}
              onClick={(event) => {
                markTreeDocumentActive(event.currentTarget);
                onOpen(node.path as string);
              }}
              onFocus={() => onPrefetch?.(node.path as string)}
              onMouseEnter={() => onPrefetch?.(node.path as string)}
              onPointerDown={(event) => markTreeDocumentActive(event.currentTarget)}
            >
              <DocumentIcon renderer={node.document?.renderer} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{label}</span>
                <span className="mt-1 flex min-w-0 items-center gap-1.5">
                  {node.document && <DocumentTypePill document={node.document} />}
                  <span className="min-w-0 truncate text-xs text-muted-foreground group-data-[tree-document-active=true]:text-white/75">
                    {pathLabel}
                  </span>
                </span>
              </span>
            </button>
          );
        }
        const key = folderKey(parentKey, node.name);
        const isClosed = closedKeys[key];
        const containsActivePath = activeKeys.has(key);
        return (
          <div
            key={key}
            className={cn(
              "rounded-md border border-transparent p-1",
              containsActivePath && "border-primary/20 bg-accent/45",
            )}
          >
            <div
              className={cn(
                "group flex items-center gap-1 rounded-md hover:bg-muted",
                containsActivePath && "border border-primary/20 bg-accent/70 hover:bg-accent",
              )}
            >
              <button
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm font-semibold",
                  containsActivePath && "text-accent-foreground",
                )}
                type="button"
                onClick={() => onToggleFolder(key)}
              >
                {isClosed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                <Folder className={cn("h-4 w-4 shrink-0 text-primary", containsActivePath && "fill-primary/15")} />
                <span className="truncate">{node.name}</span>
              </button>
              <button
                aria-label={isClosed ? `Expand ${node.name}` : `Collapse ${node.name}`}
                className={cn(
                  "mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground",
                  containsActivePath && "text-accent-foreground/70",
                )}
                title={isClosed ? "Expand folder" : "Collapse folder"}
                type="button"
                onClick={() => onToggleFolder(key)}
              >
                {isClosed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
              </button>
            </div>
            {!isClosed && (
              <div className={cn("ml-4 border-l pl-2", containsActivePath && "border-primary/25")}>
                <TreeItems
                  nodes={node.children}
                  currentPath={currentPath}
                  parentKey={key}
                  closedKeys={closedKeys}
                  onToggleFolder={onToggleFolder}
                  onOpen={onOpen}
                  onPrefetch={onPrefetch}
                  activeAncestorKeys={activeKeys}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
