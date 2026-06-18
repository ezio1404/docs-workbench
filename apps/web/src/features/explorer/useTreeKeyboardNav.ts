import { useCallback, useRef, useState, type KeyboardEvent } from "react";

export type NavRow = {
  key: string;
  kind: "source" | "folder" | "file";
  name: string;
  path: string;
  parentPath: string;
  folderKey?: string;
};

function parentKeyOf(row: NavRow): string | null {
  if (row.kind === "source") return null;
  const segments = row.path.split("/");
  return segments.length > 1 ? `source:${segments.slice(0, -1).join("/")}` : "source:.";
}

// IDE-style keyboard navigation over the flat, currently-visible tree rows.
export function useTreeKeyboardNav(deps: {
  rows: NavRow[];
  closedKeys: Record<string, boolean>;
  onToggleFolder: (key: string) => void;
  onOpen: (path: string) => void;
  onRename: (row: NavRow) => void;
  onDelete: (row: NavRow) => void;
}) {
  const { rows, closedKeys, onToggleFolder, onOpen, onRename, onDelete } = deps;
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined);
  const typeahead = useRef<{ buffer: string; at: number }>({ buffer: "", at: 0 });

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (!rows.length) return;
      const index = rows.findIndex((row) => row.key === selectedKey);
      const select = (next: number) => setSelectedKey(rows[Math.max(0, Math.min(rows.length - 1, next))].key);
      const row = index >= 0 ? rows[index] : undefined;
      const isContainer = row && row.kind !== "file";
      const isOpen = (key?: string) => Boolean(key) && !closedKeys[key as string];

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          select(index < 0 ? 0 : index + 1);
          return;
        case "ArrowUp":
          event.preventDefault();
          select(index < 0 ? rows.length - 1 : index - 1);
          return;
        case "ArrowRight":
          event.preventDefault();
          if (isContainer && !isOpen(row?.folderKey)) onToggleFolder(row!.folderKey!);
          else if (index >= 0) select(index + 1);
          return;
        case "ArrowLeft": {
          event.preventDefault();
          if (isContainer && isOpen(row?.folderKey)) {
            onToggleFolder(row!.folderKey!);
          } else if (row) {
            const parent = parentKeyOf(row);
            if (parent && rows.some((candidate) => candidate.key === parent)) setSelectedKey(parent);
          }
          return;
        }
        case "Enter":
          if (!row) return;
          event.preventDefault();
          if (row.kind === "file") onOpen(row.path);
          else onToggleFolder(row.folderKey!);
          return;
        case "F2":
          if (!row) return;
          event.preventDefault();
          onRename(row);
          return;
        case "Delete":
        case "Backspace":
          if (!row) return;
          event.preventDefault();
          onDelete(row);
          return;
        default:
          break;
      }

      // Type-ahead: jump to the next row whose name starts with the typed prefix.
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now = Date.now();
        const state = typeahead.current;
        state.buffer = now - state.at > 800 ? event.key : state.buffer + event.key;
        state.at = now;
        const prefix = state.buffer.toLowerCase();
        const start = index < 0 ? 0 : index + (state.buffer.length === 1 ? 1 : 0);
        for (let offset = 0; offset < rows.length; offset += 1) {
          const candidate = rows[(start + offset) % rows.length];
          if (candidate.name.toLowerCase().startsWith(prefix)) {
            setSelectedKey(candidate.key);
            return;
          }
        }
      }
    },
    [closedKeys, onDelete, onOpen, onRename, onToggleFolder, rows, selectedKey],
  );

  return { selectedKey, setSelectedKey, onKeyDown };
}
