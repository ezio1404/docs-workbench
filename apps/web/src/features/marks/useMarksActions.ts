import type { ReaderMarkSaveResult, ReaderSelection } from "@/components/ReaderWorkspace";
import { useMarks, type BookmarkColor } from "@/features/marks/MarksProvider";
import type { FocusReaderMark } from "@/features/marks/useMarkNavigation";
import { useReader } from "@/features/reader/ReaderProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import {
  createAnnotation,
  createBookmark,
  deleteAnnotation,
  deleteBookmark,
  updateAnnotation,
  updateBookmark,
  type Annotation,
  type Bookmark,
} from "@/lib/api";
import { isTextContextDocument } from "@/lib/workbench";

export type UseMarksActionsBindings = {
  focusReaderMark: FocusReaderMark;
};

export type MarksActions = {
  handleDeleteAnnotation: (annotation: Annotation) => Promise<void>;
  handleDeleteBookmark: (bookmark: Bookmark) => Promise<void>;
  handleSaveAnnotation: () => Promise<void>;
  handleSaveBookmark: () => Promise<void>;
  handleToggleAnnotationResolved: (annotation: Annotation) => Promise<void>;
  handleUpdateBookmark: (bookmark: Bookmark, message: string, color: BookmarkColor) => Promise<void>;
  saveAnnotationFromSelection: (selection: ReaderSelection, comment: string) => Promise<ReaderMarkSaveResult>;
  saveBookmarkFromSelection: (
    selection: ReaderSelection,
    message: string,
    color: BookmarkColor,
  ) => Promise<ReaderMarkSaveResult>;
};

export function useMarksActions(bindings: UseMarksActionsBindings): MarksActions {
  const { focusReaderMark } = bindings;
  const { activeDocument, setReaderRightPanelTab } = useReader();
  const { vaultId } = useVault();
  const { activatePage } = useWorkspace();
  const {
    annotationComment,
    bookmarkColor,
    bookmarkMessage,
    markAnnotationSaved,
    markBookmarkSaved,
    pendingSelection,
    setActiveBookmarkId,
    setAnnotationError,
    setAnnotations,
    setAnnotationSaving,
    setBookmarkError,
    setBookmarks,
    setBookmarkSaving,
  } = useMarks();

  const saveAnnotationFromSelection = async (selection: ReaderSelection, comment: string): Promise<ReaderMarkSaveResult> => {
    if (!activeDocument || !vaultId || !isTextContextDocument(activeDocument)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      return { ok: false, error: "Comment is required." };
    }
    setAnnotationSaving(true);
    setAnnotationError("");
    try {
      const result = await createAnnotation(vaultId, {
        ...selection,
        path: activeDocument.path,
        comment: trimmedComment,
      });
      const saved = result.annotations[result.annotations.length - 1];
      markAnnotationSaved(result.annotations, saved?.id || null);
      if (saved) {
        activatePage("reader");
        focusReaderMark("annotation", saved.id);
      }
      return { ok: true };
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save annotation";
      setAnnotationError(message);
      return { ok: false, error: message };
    } finally {
      setAnnotationSaving(false);
    }
  };

  const saveBookmarkFromSelection = async (
    selection: ReaderSelection,
    message: string,
    color: BookmarkColor,
  ): Promise<ReaderMarkSaveResult> => {
    if (!activeDocument || !vaultId || !isTextContextDocument(activeDocument)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return { ok: false, error: "Bookmark message is required." };
    }
    setBookmarkSaving(true);
    setBookmarkError("");
    try {
      const result = await createBookmark(vaultId, {
        ...selection,
        path: activeDocument.path,
        message: trimmedMessage,
        color,
      });
      const saved = result.bookmarks[result.bookmarks.length - 1];
      markBookmarkSaved(result.bookmarks, saved?.id || null);
      if (saved) {
        activatePage("reader");
        focusReaderMark("bookmark", saved.id);
      }
      return { ok: true };
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save bookmark";
      setBookmarkError(message);
      return { ok: false, error: message };
    } finally {
      setBookmarkSaving(false);
    }
  };

  const handleSaveAnnotation = async () => {
    if (!pendingSelection) return;
    const result = await saveAnnotationFromSelection(pendingSelection, annotationComment);
    if (result.ok) {
      setReaderRightPanelTab("annotations");
    }
  };

  const handleSaveBookmark = async () => {
    if (!pendingSelection) return;
    const result = await saveBookmarkFromSelection(pendingSelection, bookmarkMessage, bookmarkColor);
    if (result.ok) {
      setReaderRightPanelTab("bookmarks");
    }
  };

  const handleToggleAnnotationResolved = async (annotation: Annotation) => {
    if (!vaultId) return;
    setAnnotationError("");
    try {
      const result = await updateAnnotation(vaultId, annotation.path, annotation.id, { resolved: !annotation.resolved });
      setAnnotations(result.annotations);
    } catch (updateError) {
      setAnnotationError(updateError instanceof Error ? updateError.message : "Could not update annotation");
    }
  };

  const handleDeleteAnnotation = async (annotation: Annotation) => {
    if (!vaultId) return;
    setAnnotationError("");
    try {
      const result = await deleteAnnotation(vaultId, annotation.path, annotation.id);
      setAnnotations(result.annotations);
    } catch (deleteError) {
      setAnnotationError(deleteError instanceof Error ? deleteError.message : "Could not delete annotation");
    }
  };

  const handleUpdateBookmark = async (bookmark: Bookmark, message: string, color: BookmarkColor) => {
    if (!vaultId) return;
    setBookmarkError("");
    try {
      const result = await updateBookmark(vaultId, bookmark.path, bookmark.id, { message: message.trim(), color });
      setBookmarks(result.bookmarks);
      setActiveBookmarkId(bookmark.id);
    } catch (updateError) {
      setBookmarkError(updateError instanceof Error ? updateError.message : "Could not update bookmark");
    }
  };

  const handleDeleteBookmark = async (bookmark: Bookmark) => {
    if (!vaultId) return;
    setBookmarkError("");
    try {
      const result = await deleteBookmark(vaultId, bookmark.path, bookmark.id);
      setBookmarks(result.bookmarks);
      setActiveBookmarkId((previous) => (previous === bookmark.id ? null : previous));
    } catch (deleteError) {
      setBookmarkError(deleteError instanceof Error ? deleteError.message : "Could not delete bookmark");
    }
  };

  return {
    handleDeleteAnnotation,
    handleDeleteBookmark,
    handleSaveAnnotation,
    handleSaveBookmark,
    handleToggleAnnotationResolved,
    handleUpdateBookmark,
    saveAnnotationFromSelection,
    saveBookmarkFromSelection,
  };
}
