import { Button } from "@/components/ui/button";
import type { EditorConflictState } from "@/features/editor/useEditorSave";

function conflictMessage(conflict: EditorConflictState) {
  if (conflict.conflict.conflict_kind === "file_missing") {
    return "This file no longer exists on disk. You can recreate it with your version or cancel.";
  }
  if (conflict.conflict.conflict_kind === "file_exists") {
    return "A file already exists at this path.";
  }
  return "This file changed on disk since you opened it. Saving now would overwrite those changes.";
}

// Save-conflict resolver shared by every editing surface: reload theirs,
// overwrite with mine, or cancel. No silent overwrite (ADR-010 / ADR-005).
export function EditorConflictDialog({
  conflict,
  onCancel,
  onKeepMine,
  onReloadTheirs,
}: {
  conflict: EditorConflictState;
  onCancel: () => void;
  onKeepMine: () => void;
  onReloadTheirs: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation">
      <div
        className="w-full max-w-md rounded-lg border bg-background p-4 shadow-lg"
        role="alertdialog"
        aria-modal="true"
        aria-label="Save conflict"
      >
        <div className="text-sm font-semibold">Save conflict</div>
        <p className="mt-1 truncate text-xs text-muted-foreground">{conflict.path}</p>
        <p className="mt-3 text-sm">{conflictMessage(conflict)}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="secondary" size="sm" onClick={onReloadTheirs}>
            Reload theirs
          </Button>
          <Button size="sm" onClick={onKeepMine}>
            Overwrite with mine
          </Button>
        </div>
      </div>
    </div>
  );
}
