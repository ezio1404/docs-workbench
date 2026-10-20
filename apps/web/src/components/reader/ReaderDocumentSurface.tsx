import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";

import { DocxViewer, HtmlViewer, PdfViewer, SpreadsheetViewer, UnsupportedViewOnlyViewer } from "@/components/ViewOnlyReaders";
import { ReaderHighlightContextMenu, ReaderSelectionContextMenu } from "@/components/reader/ReaderMenus";
import { AboutPanel } from "@/components/reader/ReaderAboutPanel";
import {
  applyReaderHighlights,
  captureSelection,
  contextMenuPosition,
  hasPaintedHighlightIds,
  hasSelectionInRoot,
  highlightSignaturePart,
  readerHighlights,
  restoreNativeSelection,
  textFingerprint,
  type BookmarkColor,
  type ReaderHighlightMenuState,
  type ReaderMarkSaveResult,
  type ReaderSearchHighlight,
  type ReaderSelection,
  type ReaderSelectionMenuState,
} from "@/components/reader/readerMarks";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import { useDiagramRendering } from "@/features/reader/useDiagramRendering";
import { useReaderHighlightObserver } from "@/features/reader/useReaderHighlightObserver";
import { useReaderMarkdownRender } from "@/features/reader/useReaderMarkdownRender";
import { useTheme } from "@/features/theme/ThemeProvider";
import type { Annotation, Bookmark, ReadResult } from "@/lib/api";
import { documentFileUrl } from "@/lib/api";
import { handleMarkdownCopyClick, hasMermaidFence, type MarkdownRenderContext } from "@/lib/markdown/shared";
import { type MarkdownClickHandler, isViewOnlyDocument } from "@/lib/workbench";

export function ReaderSwitchLoadingOverlay({ loadingPath }: { loadingPath: string }) {
  return (
    <div className="reader-loading-overlay" role="status" aria-live="polite" aria-label={`Opening reader file ${loadingPath}`}>
      <span className="reader-loading-spinner" aria-hidden="true" />
      <span className="sr-only">Opening reader file {loadingPath}</span>
    </div>
  );
}

export function Reader({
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
  onOpenDocument,
  onAskSelection,
  onBookmarkSelect,
  onCancelPendingSelection,
  onHighlightDeselect,
  onMarkdownClick,
  onSearchSelection,
  onSelectTag,
  vaultId,
}: {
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
  onOpenDocument: (path: string) => void;
  onAskSelection?: (selection: ReaderSelection) => void; // optional: panes omit Ask/Search (no cross-route target)
  onBookmarkSelect: (id: string) => void;
  onCancelPendingSelection: () => void;
  onHighlightDeselect: () => void;
  onMarkdownClick: MarkdownClickHandler;
  onSearchSelection?: (selection: ReaderSelection) => void;
  onSelectTag?: (tag: string) => void;
  vaultId: string;
}) {
  const contentRef = useRef<HTMLElement | null>(null), menuRef = useRef<HTMLDivElement | null>(null);
  const selectionBlockedRepaintRef = useRef(false), selectionRepaintTimersRef = useRef<number[]>([]);
  const suppressNextMarkdownClickRef = useRef(false), suppressClickResetRef = useRef<number | null>(null);
  const lastCapturedSelectionRef = useRef<ReaderSelection | null>(null), lastCapturedSelectionAtRef = useRef(0);
  const lastHighlightSignatureRef = useRef(""), lastPaintedHighlightIdsRef = useRef<Set<string>>(new Set());
  const [selectionMenu, setSelectionMenu] = useState<ReaderSelectionMenuState | null>(null);
  const [highlightMenu, setHighlightMenu] = useState<ReaderHighlightMenuState | null>(null);
  const menuFormSelection = selectionMenu && selectionMenu.mode !== "choose" ? selectionMenu.selection : null;
  const activeSelection = activeAnnotationId || activeBookmarkId ? null : menuFormSelection || pendingSelection;
  const documentPath = document?.path || "", documentIsViewOnly = Boolean(document && isViewOnlyDocument(document));
  const diagramControls = Boolean(document && !documentIsViewOnly && document.renderer !== "text" && hasMermaidFence(document.content)), bionicReading = useTheme().chrome.bionicReading;
  // mermaid renders diagrams on load (not click-to-render) so toggling never shifts content (zennotes parity); "Code" toggle still reveals source.
  const markdownRenderOptions = useMemo(() => ({ diagramControls, mermaid: diagramControls, bionicReading }), [diagramControls, bionicReading]);
  const renderedMarkdown = useReaderMarkdownRender(document, markdownContext, markdownRenderOptions);
  const handleDiagramModeClick = useDiagramRendering(contentRef, diagramControls, renderedMarkdown);
  // Memoized for stable identity: React 19 re-sets innerHTML on any new
  // dangerouslySetInnerHTML object (ignoring __html), which otherwise rebuilds the
  // whole subtree on every scroll-spy render (see 2026-06-16 scroll-jank case study).
  const renderedMarkdownHtml = useMemo(() => ({ __html: renderedMarkdown }), [renderedMarkdown]);
  const highlightSignature = useMemo(() => {
    if (!document || documentIsViewOnly) return "";
    return [
      document.path,
      document.renderer,
      textFingerprint(document.content),
      ...readerHighlights(annotations, bookmarks, activeAnnotationId, activeBookmarkId, activeSelection, activeSearchHighlight).map(highlightSignaturePart),
    ].join("|");
  }, [activeAnnotationId, activeBookmarkId, activeSearchHighlight, activeSelection, annotations, bookmarks, document, documentIsViewOnly]);

  const clearSelectionRepaintTimers = useCallback(() => {
    selectionRepaintTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    selectionRepaintTimersRef.current = [];
  }, []);

  const repaintHighlights = useCallback(() => {
    const root = contentRef.current;
    if (!root || !documentPath || documentIsViewOnly) return;
    if (
      lastHighlightSignatureRef.current === highlightSignature &&
      hasPaintedHighlightIds(root, lastPaintedHighlightIdsRef.current)
    ) {
      return;
    }
    const startedAt = performance.now();
    lastPaintedHighlightIdsRef.current = applyReaderHighlights(
      root,
      annotations,
      bookmarks,
      activeAnnotationId,
      activeBookmarkId,
      activeSelection,
      activeSearchHighlight,
    );
    lastHighlightSignatureRef.current = highlightSignature;
    emitReaderPerf({ kind: "highlight_repaint_ms", path: documentPath, resource: "highlight", value: performance.now() - startedAt, vaultId });
  }, [activeAnnotationId, activeBookmarkId, activeSearchHighlight, activeSelection, annotations, bookmarks, documentIsViewOnly, documentPath, highlightSignature, vaultId]);

  const repaintWhenSelectionClears = useCallback(() => {
    const root = contentRef.current;
    if (!root) return;
    if (hasSelectionInRoot(root)) {
      selectionBlockedRepaintRef.current = true;
      return;
    }
    selectionBlockedRepaintRef.current = false;
    repaintHighlights();
  }, [repaintHighlights]);

  const queueSelectionClearedRepaint = useCallback(() => {
    selectionBlockedRepaintRef.current = true;
    clearSelectionRepaintTimers();
    [0, 80, 240].forEach((delay) => {
      const timer = window.setTimeout(() => {
        selectionRepaintTimersRef.current = selectionRepaintTimersRef.current.filter((item) => item !== timer);
        window.requestAnimationFrame(repaintWhenSelectionClears);
      }, delay);
      selectionRepaintTimersRef.current.push(timer);
    });
  }, [clearSelectionRepaintTimers, repaintWhenSelectionClears]);

  useEffect(() => {
    selectionBlockedRepaintRef.current = false;
    lastHighlightSignatureRef.current = "";
    lastPaintedHighlightIdsRef.current = new Set();
    clearSelectionRepaintTimers();
    setSelectionMenu(null);
    setHighlightMenu(null);
    lastCapturedSelectionRef.current = null;
    lastCapturedSelectionAtRef.current = 0;
  }, [clearSelectionRepaintTimers, documentPath]);

  useEffect(
    () => () => {
      if (suppressClickResetRef.current !== null) {
        window.clearTimeout(suppressClickResetRef.current);
      }
      clearSelectionRepaintTimers();
    },
    [clearSelectionRepaintTimers],
  );

  useEffect(() => {
    if (!document || documentIsViewOnly) return undefined;
    const handleSelectionChange = () => {
      captureCurrentSelection();
      if (!selectionBlockedRepaintRef.current) return;
      window.requestAnimationFrame(repaintWhenSelectionClears);
    };

    window.document.addEventListener("selectionchange", handleSelectionChange);
    window.addEventListener("mouseup", handleSelectionChange);
    window.addEventListener("keyup", handleSelectionChange);
    return () => {
      window.document.removeEventListener("selectionchange", handleSelectionChange);
      window.removeEventListener("mouseup", handleSelectionChange);
      window.removeEventListener("keyup", handleSelectionChange);
    };
  }, [document, documentIsViewOnly, repaintWhenSelectionClears]);

  useEffect(() => {
    if (!selectionMenu && !highlightMenu && !pendingSelection && !activeAnnotationId && !activeBookmarkId) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && menuRef.current?.contains(target)) return;
      const savedHighlight =
        target instanceof HTMLElement
          ? target.closest<HTMLElement>("[data-annotation-id], [data-bookmark-id]")
          : target?.parentElement?.closest<HTMLElement>("[data-annotation-id], [data-bookmark-id]");
      setSelectionMenu(null);
      setHighlightMenu(null);
      if (!savedHighlight) {
        onCancelPendingSelection();
        onHighlightDeselect();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectionMenu(null);
        setHighlightMenu(null);
        onCancelPendingSelection();
        onHighlightDeselect();
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeAnnotationId, activeBookmarkId, highlightMenu, onCancelPendingSelection, onHighlightDeselect, pendingSelection, selectionMenu]);
  useLayoutEffect(() => {
    const root = contentRef.current;
    if (!root || !documentPath || documentIsViewOnly) return;
    if (hasSelectionInRoot(root)) return queueSelectionClearedRepaint();
    selectionBlockedRepaintRef.current = false;
    clearSelectionRepaintTimers();
    repaintHighlights();
  }, [clearSelectionRepaintTimers, documentIsViewOnly, documentPath, highlightSignature, queueSelectionClearedRepaint, repaintHighlights, renderedMarkdown]);
  useEffect(() => {
    if (!documentPath || documentIsViewOnly || !highlightSignature) return undefined;
    const frame = window.requestAnimationFrame(repaintWhenSelectionClears); return () => window.cancelAnimationFrame(frame);
  }, [documentIsViewOnly, documentPath, highlightSignature, repaintWhenSelectionClears]);
  // Re-apply highlights when the reader re-commits its markdown HTML on scroll (see hook).
  useReaderHighlightObserver(contentRef, Boolean(documentPath) && !documentIsViewOnly, lastPaintedHighlightIdsRef, repaintWhenSelectionClears);
  const suppressNextMarkdownClick = () => {
    suppressNextMarkdownClickRef.current = true;
    if (suppressClickResetRef.current !== null) {
      window.clearTimeout(suppressClickResetRef.current);
    }
    suppressClickResetRef.current = window.setTimeout(() => {
      suppressNextMarkdownClickRef.current = false;
      suppressClickResetRef.current = null;
    }, 350);
  };

  const captureCurrentSelection = () => {
    const root = contentRef.current;
    if (!root || !document || isViewOnlyDocument(document)) return null;
    const selection = captureSelection(root, document.headings);
    if (selection) {
      lastCapturedSelectionRef.current = selection;
      lastCapturedSelectionAtRef.current = Date.now();
    }
    return selection;
  };

  const handleMouseSelectionCapture = () => {
    const root = contentRef.current;
    if (!root || !document || isViewOnlyDocument(document)) {
      lastCapturedSelectionRef.current = null;
      return;
    }
    if (hasSelectionInRoot(root)) {
      if (captureCurrentSelection()) suppressNextMarkdownClick();
      return;
    }
    lastCapturedSelectionRef.current = null;
    lastCapturedSelectionAtRef.current = 0;
  };

  const clearCapturedSelection = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.button === 0) {
      lastCapturedSelectionRef.current = null;
      lastCapturedSelectionAtRef.current = 0;
    }
  };

  const openSelectionMenu = (event: ReactMouseEvent<HTMLElement>, selection: ReaderSelection) => {
    lastCapturedSelectionRef.current = selection;
    lastCapturedSelectionAtRef.current = Date.now();
    onCancelPendingSelection();
    onHighlightDeselect();
    setSelectionMenu({ selection, ...contextMenuPosition(event), mode: "choose", comment: "", message: "", color: "yellow", error: "" });
    setHighlightMenu(null);
    restoreNativeSelection(() => contentRef.current, selection);
  };

  const updateSelectionMenu = (next: Partial<ReaderSelectionMenuState>) => {
    setSelectionMenu((current) => (current ? { ...current, ...next } : current));
  };

  const closeSelectionMenu = () => setSelectionMenu(null);

  const openHighlightMenu = (event: ReactMouseEvent<HTMLElement>, mark: HTMLElement) => {
    const annotationId = mark.dataset.annotationId;
    const bookmarkId = mark.dataset.bookmarkId;
    const next =
      annotationId
        ? ({ id: annotationId, kind: "annotation" as const, ...contextMenuPosition(event) })
        : bookmarkId
          ? ({ id: bookmarkId, kind: "bookmark" as const, ...contextMenuPosition(event) })
          : null;
    if (!next) return;
    setSelectionMenu(null);
    setHighlightMenu(next);
  };

  const handleSelectionContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    if (!document || isViewOnlyDocument(document)) return;
    const root = contentRef.current;
    if (!root) return;
    const recentSelection = Date.now() - lastCapturedSelectionAtRef.current < 5000 ? lastCapturedSelectionRef.current : null;
    const selection = captureCurrentSelection() || recentSelection;
    if (selection) {
      event.preventDefault();
      event.stopPropagation();
      openSelectionMenu(event, selection);
      return;
    }

    const target = event.target instanceof HTMLElement ? event.target : null;
    const mark = target?.closest<HTMLElement>("[data-reader-highlight-id]");
    if (mark && event.currentTarget.contains(mark) && (mark.dataset.annotationId || mark.dataset.bookmarkId)) {
      event.preventDefault();
      event.stopPropagation();
      openHighlightMenu(event, mark);
      return;
    }
  };

  const saveAnnotationFromMenu = async () => {
    if (!selectionMenu || !selectionMenu.comment.trim()) return;
    const result = await onCreateAnnotation(selectionMenu.selection, selectionMenu.comment.trim());
    if (result.ok) {
      setSelectionMenu(null);
      window.getSelection()?.removeAllRanges();
      return;
    }
    updateSelectionMenu({ error: result.error });
  };

  const saveBookmarkFromMenu = async () => {
    if (!selectionMenu || !selectionMenu.message.trim()) return;
    const result = await onCreateBookmark(selectionMenu.selection, selectionMenu.message.trim(), selectionMenu.color);
    if (result.ok) {
      setSelectionMenu(null);
      window.getSelection()?.removeAllRanges();
      return;
    }
    updateSelectionMenu({ error: result.error });
  };

  const handleAnnotationClick = (event: ReactMouseEvent<HTMLElement>) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    const mark = target?.closest<HTMLElement>("[data-annotation-id], [data-bookmark-id]");
    if (!mark || !event.currentTarget.contains(mark)) return;
    event.preventDefault();
    event.stopPropagation();
    const annotationId = mark.dataset.annotationId;
    const bookmarkId = mark.dataset.bookmarkId;
    if (annotationId) {
      onCancelPendingSelection();
      onAnnotationSelect(annotationId);
    } else if (bookmarkId) {
      onCancelPendingSelection();
      onBookmarkSelect(bookmarkId);
    }
  };

  const handleMarkdownContentClick: MarkdownClickHandler = (event) => {
    if (handleMarkdownCopyClick(event)) return;
    if (handleDiagramModeClick(event)) return;
    if (suppressNextMarkdownClickRef.current) {
      suppressNextMarkdownClickRef.current = false;
      if (suppressClickResetRef.current !== null) {
        window.clearTimeout(suppressClickResetRef.current);
        suppressClickResetRef.current = null;
      }
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    handleAnnotationClick(event);
    if (event.defaultPrevented) return;
    onMarkdownClick(event);
  };

  const highlightMenuAnnotation =
    highlightMenu?.kind === "annotation" ? annotations.find((annotation) => annotation.id === highlightMenu.id) : undefined;
  const highlightMenuBookmark =
    highlightMenu?.kind === "bookmark" ? bookmarks.find((bookmark) => bookmark.id === highlightMenu.id) : undefined;
  const selectionMenuElement = selectionMenu ? (
    <ReaderSelectionContextMenu
      isAnnotationSaving={annotationSaving}
      isBookmarkSaving={bookmarkSaving}
      menu={selectionMenu}
      menuRef={menuRef}
      onAsk={onAskSelection}
      onClose={closeSelectionMenu}
      onSaveAnnotation={() => void saveAnnotationFromMenu()}
      onSaveBookmark={() => void saveBookmarkFromMenu()}
      onSearch={onSearchSelection} documentPath={documentPath}
      onUpdate={updateSelectionMenu}
    />
  ) : null;
  const highlightMenuElement = highlightMenu ? (
    <ReaderHighlightContextMenu
      annotation={highlightMenuAnnotation}
      bookmark={highlightMenuBookmark}
      menu={highlightMenu}
      menuRef={menuRef}
      onClose={() => setHighlightMenu(null)}
      onOpen={() => {
        if (highlightMenu.kind === "annotation") {
          onAnnotationSelect(highlightMenu.id);
        } else {
          onBookmarkSelect(highlightMenu.id);
        }
        setHighlightMenu(null);
      }}
    />
  ) : null;

  if (!document) {
    return <div className="rounded-lg border border-dashed p-8 text-sm text-muted-foreground">Scan a docs folder and select a file.</div>;
  }
  if (isViewOnlyDocument(document)) {
    const fileUrl = vaultId ? documentFileUrl(vaultId, document.path) : "";
    if (document.renderer === "pdf") return <PdfViewer document={document} fileUrl={fileUrl} />;
    if (document.renderer === "docx") return <DocxViewer document={document} fileUrl={fileUrl} />;
    if (document.renderer === "spreadsheet") return <SpreadsheetViewer document={document} fileUrl={fileUrl} />;
    if (document.renderer === "html") {
      return (
        <HtmlViewer document={document} fileUrl={fileUrl} markdownContext={markdownContext} onOpenDocument={onOpenDocument} vaultId={vaultId} />
      );
    }
    return <UnsupportedViewOnlyViewer document={document} />;
  }
  if (document.renderer === "text") {
    return (
      <>
        <pre
          ref={(node) => {
            contentRef.current = node;
          }}
          className="min-h-full whitespace-pre-wrap bg-background p-5 font-mono text-sm leading-6"
          data-reader-content="true"
          onClick={handleAnnotationClick}
          onContextMenu={handleSelectionContextMenu}
          onMouseDown={clearCapturedSelection}
          onMouseUp={handleMouseSelectionCapture}
        >
          {document.content}
        </pre>
        {selectionMenuElement}
        {highlightMenuElement}
      </>
    );
  }
  return (
    <div className="space-y-3">
      <AboutPanel fields={document.metadata} frontmatter={document.frontmatter} onSelectTag={onSelectTag} />
      <article
        ref={(node) => {
          contentRef.current = node;
        }}
        className="markdown-body bg-background pb-[50vh] p-6"
        data-reader-content="true"
        onClick={handleMarkdownContentClick}
        onContextMenu={handleSelectionContextMenu}
        onMouseDown={clearCapturedSelection}
        onMouseUp={handleMouseSelectionCapture}
        dangerouslySetInnerHTML={renderedMarkdownHtml}
      />
      {selectionMenuElement}
      {highlightMenuElement}
    </div>
  );
}
