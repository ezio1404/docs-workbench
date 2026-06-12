import { Bot, FolderOpen, GitCompare, Pencil, Pin, PinOff, Search } from "lucide-react";

import { ReaderSwitchPendingSurface } from "@/components/reader/ReaderSwitchPendingSurface";
import { Button } from "@/components/ui/button";
import { Reader } from "@/components/reader/ReaderDocumentSurface";
import { ReaderPagination } from "@/components/reader/ReaderPagination";
import type { BookmarkColor, ReaderMarkSaveResult, ReaderSearchHighlight, ReaderSelection } from "@/components/reader/readerMarks";
import type { Annotation, Bookmark, DocumentSummary, ReadResult } from "@/lib/api";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import { type MarkdownClickHandler, type ReaderPaginationState, isViewOnlyDocument } from "@/lib/workbench";

function fallbackNameFromPath(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

export function ReaderPage({
  activeDocumentSummary,
  activePath,
  activeAnnotationId,
  activeBookmarkId,
  annotationSaving,
  annotations,
  bookmarkSaving,
  bookmarks,
  document,
  markdownContext,
  pendingSelection,
  activeSearchHighlight,
  onCreateAnnotation,
  onCreateBookmark,
  onAnnotationSelect,
  onBookmarkSelect,
  onCancelPendingSelection,
  onHighlightDeselect,
  pagination,
  onAsk,
  onAskSelection,
  onCompare,
  onOpenDocument,
  onOpenFile,
  onPrefetchAsk,
  onPrefetchCompare,
  onPrefetchDocument,
  onPrefetchSearch,
  onMarkdownClick,
  onRevealDocument,
  onSearch,
  onSearchSelection,
  onTogglePin,
  pinned,
  vaultId,
}: {
  activeDocumentSummary?: DocumentSummary;
  activePath?: string;
  activeAnnotationId: string | null;
  activeBookmarkId: string | null;
  annotationSaving: boolean;
  annotations: Annotation[];
  bookmarkSaving: boolean;
  bookmarks: Bookmark[];
  document: ReadResult | null;
  markdownContext?: MarkdownRenderContext;
  pendingSelection: ReaderSelection | null;
  activeSearchHighlight: ReaderSearchHighlight | null;
  onCreateAnnotation: (selection: ReaderSelection, comment: string) => Promise<ReaderMarkSaveResult>;
  onCreateBookmark: (selection: ReaderSelection, message: string, color: BookmarkColor) => Promise<ReaderMarkSaveResult>;
  onAnnotationSelect: (id: string) => void;
  onBookmarkSelect: (id: string) => void;
  onCancelPendingSelection: () => void;
  onHighlightDeselect: () => void;
  pagination: ReaderPaginationState;
  onAsk: () => void;
  onAskSelection: (selection: ReaderSelection) => void;
  onCompare: () => void;
  onOpenDocument: (path: string) => void;
  onOpenFile: (path: string) => void;
  onPrefetchAsk?: () => void;
  onPrefetchCompare?: () => void;
  onPrefetchDocument?: (path: string) => void;
  onPrefetchSearch?: () => void;
  onMarkdownClick: MarkdownClickHandler;
  onRevealDocument: (path: string) => void;
  onSearch: () => void;
  onSearchSelection: (selection: ReaderSelection) => void;
  onTogglePin: (path: string) => void;
  pinned: boolean;
  vaultId: string;
}) {
  const openingNextDocument = Boolean(activePath && activePath !== document?.path);
  const displayPath = openingNextDocument ? activePath : document?.path;
  const displayName = openingNextDocument
    ? activeDocumentSummary?.name || fallbackNameFromPath(activePath as string)
    : document?.name;
  const activeLoadedDocument = openingNextDocument ? null : document;
  const viewOnly = isViewOnlyDocument(activeLoadedDocument);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 mt-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{displayName || "No file selected"}</h1>
          <p
            className="truncate text-sm text-muted-foreground"
            data-reader-display-path={displayPath || undefined}
          >
            {displayPath || "Reader renders selected md, Obsidian md, or txt content."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={pinned && activeLoadedDocument ? "default" : "secondary"}
            disabled={!activeLoadedDocument}
            title={pinned ? "Unpin document" : "Pin document"}
            onClick={() => activeLoadedDocument && onTogglePin(activeLoadedDocument.path)}
          >
            {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            {pinned ? "Pinned" : "Pin"}
          </Button>
          <Button
            variant="secondary"
            disabled={!activeLoadedDocument}
            title="Open in editor"
            onClick={() => activeLoadedDocument && onOpenFile(activeLoadedDocument.path)}
          >
            <Pencil className="h-4 w-4" />
            Editor
          </Button>
          <Button
            variant="secondary"
            disabled={!activeLoadedDocument}
            title="Reveal file"
            onClick={() => activeLoadedDocument && onRevealDocument(activeLoadedDocument.path)}
          >
            <FolderOpen className="h-4 w-4" />
            Reveal
          </Button>
          <Button
            variant="secondary"
            disabled={!activeLoadedDocument || viewOnly}
            title={viewOnly ? "Compare is available for Markdown and text files" : "Compare sibling files"}
            onClick={onCompare}
            onFocus={onPrefetchCompare}
            onMouseEnter={onPrefetchCompare}
          >
            <GitCompare className="h-4 w-4" />
            Compare
          </Button>
          <Button
            variant="secondary"
            disabled={!activeLoadedDocument || viewOnly}
            title={viewOnly ? "Search handoff is available for Markdown and text files" : "Search this file"}
            onClick={onSearch}
            onFocus={onPrefetchSearch}
            onMouseEnter={onPrefetchSearch}
          >
            <Search className="h-4 w-4" />
            Search
          </Button>
          <Button
            variant="secondary"
            disabled={!activeLoadedDocument || viewOnly}
            title={viewOnly ? "Ask context is available for Markdown and text files" : "Ask about this file"}
            onClick={onAsk}
            onFocus={onPrefetchAsk}
            onMouseEnter={onPrefetchAsk}
          >
            <Bot className="h-4 w-4" />
            Ask
          </Button>
        </div>
      </div>
      {viewOnly && (
        <div className="mb-3 rounded-md border bg-muted/45 px-3 py-2 text-sm text-muted-foreground">
          View-only files are excluded from annotations, search, AI context, and compare.
        </div>
      )}
      <div
        aria-busy={openingNextDocument}
        className="reader-content-stability"
        data-reader-loading={openingNextDocument ? "true" : undefined}
      >
        {openingNextDocument && displayPath ? (
          <ReaderSwitchPendingSurface
            loadingName={displayName || fallbackNameFromPath(displayPath)}
            loadingPath={displayPath}
          />
        ) : (
          <>
            <Reader
              activeAnnotationId={activeAnnotationId}
              activeBookmarkId={activeBookmarkId}
              annotationSaving={annotationSaving}
              annotations={annotations}
              bookmarkSaving={bookmarkSaving}
              bookmarks={bookmarks}
              document={document}
              markdownContext={markdownContext}
              pendingSelection={pendingSelection}
              activeSearchHighlight={activeSearchHighlight}
              onCreateAnnotation={onCreateAnnotation}
              onCreateBookmark={onCreateBookmark}
              onAnnotationSelect={onAnnotationSelect}
              onOpenDocument={onOpenDocument}
              onAskSelection={onAskSelection}
              onBookmarkSelect={onBookmarkSelect}
              onCancelPendingSelection={onCancelPendingSelection}
              onHighlightDeselect={onHighlightDeselect}
              onMarkdownClick={onMarkdownClick}
              onSearchSelection={onSearchSelection}
              vaultId={vaultId}
            />
            <ReaderPagination pagination={pagination} onOpen={onOpenDocument} onPrefetch={onPrefetchDocument} />
          </>
        )}
      </div>
    </>
  );
}
