import { Save } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { EditorConflictDialog } from "@/features/editor/EditorConflictDialog";
import { useEditor } from "@/features/editor/EditorProvider";
import { useEditorSave } from "@/features/editor/useEditorSave";
import type { ReadResult } from "@/lib/api";

// Save button + conflict wiring, hoisted into the Reader header action row so it
// stays fixed and out of the scrolling document body. Owns the save/conflict
// wiring (useEditorSave) and registers the app-wide save handler; the mode switch
// lives separately in EditorModeSwitch on the left of the header. EditableDocumentBody
// reads mode from context and routes its CM6 Ctrl/Cmd+S through the registered handler.
export function EditableDocumentToolbar({ document }: { document: ReadResult }) {
  const path = document.path;
  const { tabs, registerSaveHandler } = useEditor();
  const {
    conflict,
    dismissConflict,
    resolveConflictKeepMine,
    resolveConflictReloadTheirs,
    saveActiveTab,
    saveError,
    saving,
  } = useEditorSave();

  useEffect(() => {
    registerSaveHandler(saveActiveTab);
    return () => registerSaveHandler(null);
  }, [registerSaveHandler, saveActiveTab]);

  const tab = tabs.find((item) => item.path === path);
  const dirty = Boolean(tab?.dirty);

  return (
    <>
      <Button
        size="icon-sm"
        disabled={!tab || tab.status !== "ready" || saving || !dirty}
        title={saving ? "Saving…" : dirty ? "Save (Ctrl/Cmd+S)" : "Saved"}
        onClick={saveActiveTab}
      >
        <Save className="h-4 w-4" />
      </Button>
      {saveError && (
        <span className="max-w-[180px] truncate text-xs text-red-600 dark:text-red-400" title={saveError}>
          {saveError}
        </span>
      )}
      {conflict && (
        <EditorConflictDialog
          conflict={conflict}
          onCancel={dismissConflict}
          onKeepMine={resolveConflictKeepMine}
          onReloadTheirs={resolveConflictReloadTheirs}
        />
      )}
    </>
  );
}
