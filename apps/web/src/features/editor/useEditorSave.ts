import { useCallback, useRef, useState } from "react";

import { useEditor } from "@/features/editor/EditorProvider";
import { useReaderResourceCache } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { FileWriteConflictError, writeFileContent, type FileWriteConflict } from "@/lib/api";

export type EditorConflictState = {
  path: string;
  conflict: FileWriteConflict;
  // The buffer content captured at the conflicting save, so "overwrite with
  // mine" writes exactly what the user saw when the dialog appeared.
  content: string;
};

export function useEditorSave() {
  const { vaultId } = useVault();
  const { activeDocument, openDocumentInReader } = useReader();
  const readerCache = useReaderResourceCache();
  const { activePath, tabs, getSession, markTabSaved, reloadTab } = useEditor();
  const [conflict, setConflict] = useState<EditorConflictState | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // Editor → Reader/Search freshness: drop the cached reader entry and, when
  // the saved file is the active reader document, refresh it in place so
  // switching back to Reader shows the new content without a reopen. Search
  // is already fresh via Phase 2 incremental indexing on the write endpoint.
  const refreshReaderAfterSave = useCallback(
    (path: string) => {
      if (!vaultId) return;
      readerCache.invalidatePaths(vaultId, [path]);
      if (activeDocument?.path !== path) return;
      readerCache
        .loadDocument(vaultId, path, { referrer: "editor-save-refresh" })
        .then((fresh) => {
          openDocumentInReader(fresh);
          readerCache.releaseInFlight("document", vaultId, path, "editor-save-refresh");
        })
        .catch(() => undefined);
    },
    [activeDocument?.path, openDocumentInReader, readerCache, vaultId],
  );

  const writeTab = useCallback(
    async (path: string, content: string, expectedMtimeNs: string | null) => {
      if (!vaultId || savingRef.current) return;
      savingRef.current = true;
      setSaving(true);
      setSaveError("");
      try {
        const result = await writeFileContent(vaultId, {
          path,
          content,
          expected_mtime_ns: expectedMtimeNs,
        });
        markTabSaved(path, result.mtime_ns, content);
        refreshReaderAfterSave(path);
      } catch (error) {
        if (error instanceof FileWriteConflictError) {
          setConflict({ path, conflict: error.conflict, content });
        } else {
          setSaveError(error instanceof Error ? error.message : "Save failed");
        }
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [markTabSaved, refreshReaderAfterSave, vaultId],
  );

  const saveActiveTab = useCallback(() => {
    if (!activePath) return;
    const tab = tabs.find((item) => item.path === activePath);
    const view = getSession(activePath)?.view;
    if (!tab || tab.status !== "ready" || !view) return;
    void writeTab(activePath, view.state.doc.toString(), tab.mtimeNs);
  }, [activePath, getSession, tabs, writeTab]);

  const resolveConflictReloadTheirs = useCallback(() => {
    if (!conflict) return;
    const { path } = conflict;
    setConflict(null);
    reloadTab(path).catch((error) => {
      setSaveError(error instanceof Error ? error.message : "Could not reload file");
    });
  }, [conflict, reloadTab]);

  const resolveConflictKeepMine = useCallback(() => {
    if (!conflict) return;
    const { path, content, conflict: detail } = conflict;
    setConflict(null);
    if (detail.conflict_kind === "file_missing") {
      // File vanished on disk: a create-mode write (no expected mtime) restores it.
      void writeTab(path, content, null);
      return;
    }
    // Make the buffer authoritative again before overwriting at the server's
    // current mtime, in case the user kept typing while the dialog was open.
    const view = getSession(path)?.view;
    if (view && view.state.doc.toString() !== content) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } });
    }
    void writeTab(path, content, detail.current_mtime_ns);
  }, [conflict, getSession, writeTab]);

  return {
    conflict,
    dismissConflict: () => setConflict(null),
    resolveConflictKeepMine,
    resolveConflictReloadTheirs,
    saveActiveTab,
    saveError,
    saving,
  };
}
