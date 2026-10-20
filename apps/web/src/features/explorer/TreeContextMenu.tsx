import {
  Clipboard,
  Copy,
  FilePen,
  FilePlus,
  FolderOpen,
  FolderPlus,
  LayoutDashboard,
  Pencil,
  PencilLine,
  Trash2,
} from "lucide-react";

import type { ExplorerTarget } from "@/lib/workbench";
import { isEditablePath } from "@/lib/workbench";

export type ExplorerAction =
  | "new-file"
  | "new-folder"
  | "rename"
  | "duplicate"
  | "delete"
  | "copy-path"
  | "reveal"
  | "open-os"
  | "edit-workbench"
  | "send-to-board";

export type ContextMenuRequest = { target: ExplorerTarget; x: number; y: number };

type Item =
  | { kind: "separator" }
  | { kind: "item"; action: ExplorerAction; label: string; Icon: typeof FilePlus; hint?: string; danger?: boolean };

function itemsFor(target: ExplorerTarget): Item[] {
  const isFile = target.kind === "file";
  const items: Item[] = [
    { kind: "item", action: "new-file", label: "New File", Icon: FilePlus },
    { kind: "item", action: "new-folder", label: "New Folder", Icon: FolderPlus },
    { kind: "separator" },
    { kind: "item", action: "rename", label: "Rename", Icon: PencilLine, hint: "F2" },
  ];
  if (isFile) items.push({ kind: "item", action: "duplicate", label: "Duplicate", Icon: Copy });
  items.push({ kind: "item", action: "delete", label: "Delete", Icon: Trash2, hint: "Del", danger: true });
  items.push({ kind: "separator" });
  items.push({ kind: "item", action: "copy-path", label: "Copy Path", Icon: Clipboard });
  items.push({ kind: "item", action: "reveal", label: "Reveal in File Explorer", Icon: FolderOpen });
  if (isFile) {
    items.push({ kind: "item", action: "open-os", label: "Open in OS Editor", Icon: Pencil });
    if (isEditablePath(target.path)) {
      items.push({ kind: "item", action: "edit-workbench", label: "Edit in Workbench", Icon: FilePen });
    }
    items.push({ kind: "item", action: "send-to-board", label: "Send to Board", Icon: LayoutDashboard });
  }
  return items;
}

export function TreeContextMenu({ menu, onAction }: {
  menu: ContextMenuRequest;
  onAction: (action: ExplorerAction, target: ExplorerTarget) => void;
}) {
  return (
    <div
      aria-label={`${menu.target.kind === "folder" ? "Folder" : "File"} actions`}
      className="fixed z-50 min-w-[200px] overflow-hidden rounded-md border bg-background py-1 text-sm text-foreground shadow-lg"
      role="menu"
      style={{ top: menu.y, left: menu.x }}
    >
      <div className="truncate px-3 py-1 text-xs font-medium text-muted-foreground" title={menu.target.path}>
        {menu.target.name}
      </div>
      {itemsFor(menu.target).map((item, index) =>
        item.kind === "separator" ? (
          <div key={`sep-${index}`} className="my-1 border-t" />
        ) : (
          <button
            key={item.action}
            className={cnItem(item.danger)}
            role="menuitem"
            type="button"
            onClick={() => onAction(item.action, menu.target)}
          >
            <item.Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{item.label}</span>
            {item.hint && <span className="text-xs text-muted-foreground">{item.hint}</span>}
          </button>
        ),
      )}
    </div>
  );
}

function cnItem(danger?: boolean): string {
  const base = "flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-muted";
  return danger ? `${base} text-red-600 dark:text-red-400` : base;
}
