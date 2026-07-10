import { Loader2, MessageSquareText } from "lucide-react";
import { useEffect, useState } from "react";

import { Reader } from "@/components/reader/ReaderDocumentSurface";
import { AnnotationsPanel } from "@/components/reader/ReaderMarksPanels";
import { useComparePaneMarks } from "@/features/compare/useComparePaneMarks";
import { MarksProvider, useMarks } from "@/features/marks/MarksProvider";
import { readDocument, type AssetSummary, type DocumentSummary, type ReadResult } from "@/lib/api";
import type { MarkdownClickHandler } from "@/lib/workbench";

type ComparePaneProps = {
  path: string;
  isBase: boolean;
  vaultId: string;
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  onMarkdownClick: MarkdownClickHandler;
  onScroll: () => void;
  scrollRef: (element: HTMLDivElement | null) => void;
};

// One annotatable Reader pane in the Compare study-desk (P-e). Self-contained:
// loads its own doc (same useEffect+readDocument pattern as SearchPreviewPane)
// and wraps its own MarksProvider so highlights/notes are per-path and fully
// independent of the main Reader page — nearest-provider-wins over the app-level
// MarksProvider. Save wiring uses useComparePaneMarks (no reader-page nav).
export function ComparePane({ path, isBase, vaultId, ...rest }: ComparePaneProps) {
  const [document, setDocument] = useState<ReadResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!vaultId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setDocument(null);
    readDocument(vaultId, path)
      .then((result) => {
        if (!cancelled) setDocument(result);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Could not load file");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vaultId, path]);

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-background">
      <header className="flex items-center gap-2 border-b px-3 py-2 text-sm">
        {isBase && (
          <span className="shrink-0 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-foreground">Base</span>
        )}
        <span className="min-w-0 truncate font-medium" title={path}>
          {path}
        </span>
      </header>
      {loading && (
        <div className="flex h-[calc(100vh-260px)] items-center justify-center p-8 text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
        </div>
      )}
      {error && <div className="p-4 text-sm text-destructive">{error}</div>}
      {document && !loading && (
        <MarksProvider activeDocument={document} vaultId={vaultId}>
          <ComparePaneBody document={document} path={path} vaultId={vaultId} {...rest} />
        </MarksProvider>
      )}
    </section>
  );
}

function ComparePaneBody({
  document,
  path,
  vaultId,
  assetsByPath,
  documentsByPath,
  onMarkdownClick,
  onScroll,
  scrollRef,
}: Omit<ComparePaneProps, "isBase"> & { document: ReadResult }) {
  const marks = useMarks();
  const { saveAnnotationFromSelection, saveBookmarkFromSelection, handleDeleteAnnotation, handleToggleAnnotationResolved } =
    useComparePaneMarks(document);
  const [notesOpen, setNotesOpen] = useState(false);

  return (
    <>
      <div ref={scrollRef} onScroll={onScroll} className="h-[calc(100vh-300px)] overflow-auto">
        <Reader
          activeAnnotationId={marks.activeAnnotationId}
          activeBookmarkId={marks.activeBookmarkId}
          annotationSaving={marks.annotationSaving}
          annotations={marks.annotations}
          bookmarkSaving={marks.bookmarkSaving}
          bookmarks={marks.bookmarks}
          document={document}
          markdownContext={{ assetsByPath, currentPath: path, documentsByPath, vaultId }}
          pendingSelection={marks.pendingSelection}
          activeSearchHighlight={null}
          onCreateAnnotation={saveAnnotationFromSelection}
          onCreateBookmark={saveBookmarkFromSelection}
          onAnnotationSelect={(id) => marks.setActiveAnnotationId(id)}
          onOpenDocument={() => {}}
          onBookmarkSelect={(id) => marks.setActiveBookmarkId(id)}
          onCancelPendingSelection={marks.cancelPendingSelection}
          onHighlightDeselect={marks.clearActiveHighlight}
          onMarkdownClick={onMarkdownClick}
          vaultId={vaultId}
        />
      </div>
      {/* Notes drawer (slice 2): reuses the pure-props AnnotationsPanel — its save
          form only renders on a provider pendingSelection, which a pane never sets
          (it annotates via the surface's own selection menu), so it shows a
          read/delete/resolve list. Anchored annotations = the note store (2A). */}
      <div className="border-t">
        <button
          type="button"
          onClick={() => setNotesOpen((open) => !open)}
          className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted"
        >
          <MessageSquareText className="h-3.5 w-3.5" />
          Notes ({marks.annotations.length}) {notesOpen ? "▾" : "▸"}
        </button>
        {notesOpen && (
          <div className="max-h-64 overflow-auto border-t p-2">
            <AnnotationsPanel
              activeAnnotationId={marks.activeAnnotationId}
              annotations={marks.annotations}
              comment=""
              document={document}
              isSaving={marks.annotationSaving}
              pendingSelection={null}
              onCancelPending={() => {}}
              onCommentChange={() => {}}
              onDelete={handleDeleteAnnotation}
              onSave={() => {}}
              onSelect={(annotation) => marks.setActiveAnnotationId(annotation.id)}
              onToggleResolved={handleToggleAnnotationResolved}
            />
          </div>
        )}
      </div>
    </>
  );
}
