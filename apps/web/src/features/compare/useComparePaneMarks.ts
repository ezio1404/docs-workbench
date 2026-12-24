import type { ReaderMarkSaveResult, ReaderSelection } from "@/components/ReaderWorkspace";
import { useMarks, type BookmarkColor } from "@/features/marks/MarksProvider";
import { useVault } from "@/features/vault/VaultProvider";
import {
  createAnnotation,
  createBookmark,
  deleteAnnotation,
  updateAnnotation,
  type Annotation,
  type ReadResult,
} from "@/lib/api";
import { isTextContextDocument } from "@/lib/workbench";

// Per-pane save wiring for the Compare study-desk (P-e). Forked from
// useMarksActions minus the reader-page navigation (activatePage /
// focusReaderMark / setReaderRightPanelTab) — a pane saves in place. The doc is
// an explicit arg instead of useReader().activeDocument, and marks come from the
// pane's own MarksProvider. Decision 1A —
// ai_docs/discussions/2026-07-01-compare-annotatable-panes-decision.md.
// ponytail: ~40 lines duplicated with useMarksActions; collapse into a
// parametrized hook only if a second real divergence appears.
export function useComparePaneMarks(doc: ReadResult | null) {
  const { vaultId } = useVault();
  const {
    markAnnotationSaved,
    markBookmarkSaved,
    setAnnotationError,
    setAnnotations,
    setAnnotationSaving,
    setBookmarkError,
    setBookmarkSaving,
  } = useMarks();

  const saveAnnotationFromSelection = async (selection: ReaderSelection, comment: string): Promise<ReaderMarkSaveResult> => {
    if (!doc || !vaultId || !isTextContextDocument(doc)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      return { ok: false, error: "Comment is required." };
    }
    setAnnotationSaving(true);
    setAnnotationError("");
    try {
      const result = await createAnnotation(vaultId, { ...selection, path: doc.path, comment: trimmedComment });
      const saved = result.annotations[result.annotations.length - 1];
      markAnnotationSaved(result.annotations, saved?.id || null);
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
    if (!doc || !vaultId || !isTextContextDocument(doc)) {
      return { ok: false, error: "Open a Markdown or text file first." };
    }
    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      return { ok: false, error: "Bookmark message is required." };
    }
    setBookmarkSaving(true);
    setBookmarkError("");
    try {
      const result = await createBookmark(vaultId, { ...selection, path: doc.path, message: trimmedMessage, color });
      const saved = result.bookmarks[result.bookmarks.length - 1];
      markBookmarkSaved(result.bookmarks, saved?.id || null);
      return { ok: true };
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Could not save bookmark";
      setBookmarkError(message);
      return { ok: false, error: message };
    } finally {
      setBookmarkSaving(false);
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

  return { saveAnnotationFromSelection, saveBookmarkFromSelection, handleDeleteAnnotation, handleToggleAnnotationResolved };
}
