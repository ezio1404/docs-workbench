import { ChevronRight, FolderOpen, Maximize2, Minimize2, Pencil, Pin, PinOff } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";

import { ReaderStatusBar } from "@/components/reader/ReaderStatusBar";
import { ReaderSwitchPendingSurface } from "@/components/reader/ReaderSwitchPendingSurface";
import { Button } from "@/components/ui/button";
import { EditableDocumentBody } from "@/features/editor/EditableDocumentBody";
import { READER_PENDING_SURFACE_DELAY_MS } from "@/features/reader/readerConstants";
import { useDelayedFlag } from "@/features/reader/useDelayedFlag";
import { EditableDocumentToolbar } from "@/features/editor/EditableDocumentToolbar";
import { EditorModeSwitch } from "@/features/editor/EditorModeSwitch";
import { useEditor } from "@/features/editor/EditorProvider";
import { Reader } from "@/components/reader/ReaderDocumentSurface";
import { ReaderEdgeNav, ReaderPagination } from "@/components/reader/ReaderPagination";
import type { BookmarkColor, ReaderMarkSaveResult, ReaderSearchHighlight, ReaderSelection } from "@/components/reader/readerMarks";
import type { Annotation, Bookmark, DocumentSummary, ReadResult } from "@/lib/api";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import { type MarkdownClickHandler, type ReaderPaginationState, isEditablePath, isViewOnlyDocument } from "@/lib/workbench";
import { cn } from "@/lib/utils";

function fallbackNameFromPath(path: string) {
  return path.split(/[\\/]/).pop() || path;
}

function ReaderBreadcrumb({ path }: { path: string }) {
  const segments = path.split(/[\\/]/).filter(Boolean);
  const file = segments.pop() ?? path;
  return (
    <nav
      aria-label="Document location"
      className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground"
      data-reader-display-path={path}
    >
      {segments.map((segment, index) => (
        <span key={`${index}-${segment}`} className="flex min-w-0 items-center gap-1">
          <span className="truncate">{segment}</span>
          <ChevronRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
        </span>
      ))}
      <span className="truncate font-medium text-foreground">{file}</span>
    </nav>
  );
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
  onAskSelection,
  onOpenDocument,
  onOpenFile,
  onPrefetchDocument,
  onMarkdownClick,
  onRevealDocument,
  onSearchSelection,
  onSelectTag,
  onTogglePin,
  pinned,
  vaultId,
  scrollRef,
  onScroll,
  capped,
  focusMode,
  onToggleFocusMode,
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
  onSelectTag?: (tag: string) => void;
  onTogglePin: (path: string) => void;
  pinned: boolean;
  vaultId: string;
  // The reader column now owns its scroll region: the body div below carries
  // this ref + onScroll (read by useReaderScroll / mark-nav / search-jump),
  // while the header and status-bar footer stay pinned. `capped` mirrors the old
  // readerMainCapped centering, applied to the whole column so header/body/footer
  // stay aligned.
  scrollRef: RefObject<HTMLElement | null>;
  onScroll: () => void;
  capped: boolean;
  // Focus/zen mode: hide every header control except the mode switch + exit.
  focusMode: boolean;
  onToggleFocusMode: () => void;
}) {
  const loadingNextDocument = Boolean(activePath && activePath !== document?.path);
  // Keep the current document on screen while the next one loads; the loading
  // surface takes over only for a slow load, or when nothing is open yet.
  // Swapping it in at once unmounted the body (and its editor) on every
  // uncached open and shifted the layout.
  const loadingIsSlow = useDelayedFlag(loadingNextDocument, READER_PENDING_SURFACE_DELAY_MS);
  const openingNextDocument = loadingNextDocument && (loadingIsSlow || !document);
  const displayPath = openingNextDocument ? activePath : document?.path;
  const displayName = openingNextDocument
    ? activeDocumentSummary?.name || fallbackNameFromPath(activePath as string)
    : document?.name;
  const activeLoadedDocument = openingNextDocument ? null : document;
  const viewOnly = isViewOnlyDocument(activeLoadedDocument);
  // The read-only Reader surface is the canonical Preview; an editable (.md/.txt)
  // doc instead gets the unified Editor/Split/Preview workspace (ADR-010). When
  // editable, the mode switch + Save live in the fixed header toolbar below.
  const editable = Boolean(activeLoadedDocument && !viewOnly && isEditablePath(activeLoadedDocument.path));
  // In Editor/Split the CM panes scroll internally, so the outer file body never
  // scrolls — it must NOT reserve a scrollbar gutter (a phantom ~10px gutter left
  // a gap between the preview pane and the right rail). Preview / read-only docs
  // flow, so the body scrolls and keeps `reader-main-scroll` (styling + stable
  // gutter so its scrollbar sits flush against the next column).
  const { getMode } = useEditor();
  const editorMode = editable && activeLoadedDocument ? getMode(activeLoadedDocument.path) : null;
  const bodyFillsViewport = editorMode === "source" || editorMode === "split";

  // Keyboard handoff: entering focus mode unmounts the tab-strip toggle that had
  // DOM focus, so move focus to the Exit button; leaving restores it to the
  // re-mounted tab-strip toggle. Covers both the button and the Esc/f shortcuts.
  const exitFocusButtonRef = useRef<HTMLButtonElement>(null);
  const wasFocusMode = useRef(focusMode);
  useEffect(() => {
    if (focusMode) {
      exitFocusButtonRef.current?.focus();
    } else if (wasFocusMode.current) {
      // ponytail: query the remounted toggle by label rather than threading a ref across components.
      requestAnimationFrame(() => window.document.querySelector<HTMLElement>('[aria-label="Toggle reader focus mode"]')?.focus());
    }
    wasFocusMode.current = focusMode;
  }, [focusMode]);

  return (
    <div
      className={cn(
        "group/reader relative flex min-h-0 flex-1 flex-col",
        // Editor/Split scroll the CM pane internally, so nothing slides under the
        // reader-edge veils — they'd read as flat grey bands on the flat editor
        // surface (esp. on white themes). This flag suppresses them so the surface
        // color flows cohesively from header through editor into the footer.
        bodyFillsViewport && "reader-fills-viewport",
      )}
    >
      {activeLoadedDocument && !bodyFillsViewport && (
        <ReaderEdgeNav pagination={pagination} onOpen={onOpenDocument} onPrefetch={onPrefetchDocument} />
      )}
      <div
        className={cn(
          "reader-edge-header -mx-4 mt-4 mb-3 max-sm:mt-2 max-sm:mb-1 flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pb-3",
          // Zen mode fades the last chrome away; hovering the top strip or
          // keyboard-focusing a control (e.g. on entry) brings it back.
          focusMode && "opacity-0 hover:opacity-100 focus-within:opacity-100 motion-safe:transition-opacity",
        )}
      >
        {/* On a phone the tab above already names the file. */}
        <div className="min-w-0 max-sm:sr-only">
          <h1 className="truncate text-lg font-semibold">{displayName || "No file selected"}</h1>
          {displayPath ? (
            <ReaderBreadcrumb path={displayPath} />
          ) : (
            <p className="truncate text-sm text-muted-foreground">
              Reader renders selected md, Obsidian md, or txt content.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {editable && activeLoadedDocument && (
            <>
              <EditorModeSwitch path={activeLoadedDocument.path} />
              {!focusMode && (
                <>
                  <EditableDocumentToolbar document={activeLoadedDocument} />
                  <span className="mx-1 h-6 w-px shrink-0 bg-border" aria-hidden="true" />
                </>
              )}
            </>
          )}
          {focusMode ? (
            <Button
              ref={exitFocusButtonRef}
              size="icon-sm"
              variant="secondary"
              title="Exit focus mode (Esc)"
              aria-label="Exit focus mode"
              onClick={onToggleFocusMode}
            >
              <Minimize2 className="h-4 w-4" />
            </Button>
          ) : (
            <>
              <Button
                size="icon-sm"
                variant="secondary"
                title="Focus mode"
                aria-label="Enter focus mode"
                onClick={onToggleFocusMode}
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
              <Button
                className="max-sm:hidden"
                size="icon-sm"
                variant={pinned && activeLoadedDocument ? "default" : "secondary"}
                disabled={!activeLoadedDocument}
                title={pinned ? "Unpin document" : "Pin document"}
                onClick={() => activeLoadedDocument && onTogglePin(activeLoadedDocument.path)}
              >
                {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              </Button>
              <Button
                className="max-sm:hidden"
                size="icon-sm"
                variant="secondary"
                disabled={!activeLoadedDocument}
                title="Open in OS editor"
                onClick={() => activeLoadedDocument && onOpenFile(activeLoadedDocument.path)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                className="max-sm:hidden"
                size="icon-sm"
                variant="secondary"
                disabled={!activeLoadedDocument}
                title="Reveal file"
                onClick={() => activeLoadedDocument && onRevealDocument(activeLoadedDocument.path)}
              >
                <FolderOpen className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>
      {viewOnly && (
        <div className="mb-3 shrink-0 rounded-md border bg-muted/45 px-3 py-2 text-sm text-muted-foreground">
          View-only files are excluded from annotations, search, AI context, and compare.
        </div>
      )}
      <div
        ref={(node) => {
          scrollRef.current = node;
        }}
        // Full-bleed file body: break out of the `<main>` px-4 (via -mx-4) so the
        // editor/split/preview surface spans the whole middle column edge-to-edge,
        // while the header/tabs/footer outside this div keep their padding.
        // When `capped` (right rail hidden) only the prose body centers to a
        // comfortable reading width — the header + status-bar footer stay full
        // width — so drop the bleed and cap here instead of on the whole column.
        className={cn(
          "flex min-h-0 flex-1 flex-col pb-4",
          bodyFillsViewport
            ? "overflow-hidden"
            : "reader-main-scroll overflow-y-auto overflow-x-hidden",
          // Zen mode also caps the source/split editor so long lines stay readable.
          capped && (!bodyFillsViewport || focusMode) ? "lg:mx-auto lg:w-full lg:max-w-4xl 2xl:max-w-5xl" : "-mx-4",
        )}
        onScroll={onScroll}
      >
        <div
          aria-busy={loadingNextDocument}
          className="reader-content-stability flex min-h-0 flex-1 flex-col"
          data-reader-loading={openingNextDocument ? "true" : undefined}
        >
        {openingNextDocument && displayPath ? (
          <ReaderSwitchPendingSurface
            loadingName={displayName || fallbackNameFromPath(displayPath)}
            loadingPath={displayPath}
          />
        ) : (
          (() => {
            // Pagination is no longer part of this surface; it is pinned in the
            // footer below so prev/next stay visible without scrolling.
            const readerSurface = (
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
                  onSelectTag={onSelectTag}
                  vaultId={vaultId}
                />
              </>
            );
            return editable && activeLoadedDocument ? (
              <EditableDocumentBody
                document={activeLoadedDocument}
                preview={readerSurface}
                markdownContext={markdownContext}
                splitHighlights={{
                  annotations,
                  bookmarks,
                  activeAnnotationId,
                  activeBookmarkId,
                  onAnnotationSelect,
                  onBookmarkSelect,
                }}
              />
            ) : (
              readerSurface
            );
          })()
        )}
        </div>
      </div>
      {activeLoadedDocument && (
        <div className="reader-edge-footer -mx-4 shrink-0 border-t border-border/70 px-4 pt-2">
          <ReaderPagination pagination={pagination} onOpen={onOpenDocument} onPrefetch={onPrefetchDocument} />
          {!viewOnly && (
            <ReaderStatusBar content={activeLoadedDocument.content} path={activeLoadedDocument.path} vaultId={vaultId} />
          )}
        </div>
      )}
    </div>
  );
}
