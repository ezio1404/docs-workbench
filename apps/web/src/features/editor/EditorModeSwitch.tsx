import { Columns2, Eye, FileText } from "lucide-react";

import { useEditor } from "@/features/editor/EditorProvider";
import type { EditorLayout } from "@/features/editor/editorPersistence";
import { cn } from "@/lib/utils";

const MODES: { value: EditorLayout; label: string; icon: typeof FileText }[] = [
  { value: "source", label: "Editor", icon: FileText },
  { value: "split", label: "Split", icon: Columns2 },
  { value: "preview", label: "Preview", icon: Eye },
];

// Editor/Split/Preview switch. Lives on the left of the Reader header next to the
// filename (stable home, always visible for editable docs) — separated from the
// Save button + conflict wiring in EditableDocumentToolbar.
export function EditorModeSwitch({ path }: { path: string }) {
  const { getMode, setMode } = useEditor();
  const mode = getMode(path);
  return (
    <div className="flex h-9 shrink-0 items-center rounded-md border bg-muted/35 p-0.5" role="group" aria-label="Document mode">
      {MODES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          aria-pressed={mode === value}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded px-2 text-xs font-medium",
            mode === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
          type="button"
          onClick={() => setMode(path, value)}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}
