import { useEffect, type MutableRefObject, type RefObject } from "react";

import { useEditor } from "@/features/editor/EditorProvider";
import { useMarks } from "@/features/marks/MarksProvider";
import { useReader } from "@/features/reader/ReaderProvider";
import { isAbortLikeError } from "@/features/reader/readerErrors";
import type { ReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { headingDomId, headingKey } from "@/lib/markdown/shared";
import { isEditablePath } from "@/lib/workbench";
import type { Annotation, Bookmark, Heading } from "@/lib/api";

export type MarkFocusKind = "annotation" | "bookmark";

export type FocusReaderMark = (kind: MarkFocusKind, id: string) => void;

type PendingHeadingScroll = {
  key: string;
  releaseAt: number;
  targetTop: number;
};

// A heading jump queued before its document is open (URL `h=` restore, Ask
// citation open). `path` scopes the jump: without it the slug is consumed on
// the first document that arrives; with it, only on the target document — so a
// cross-page jump isn't thrown away against the previously active doc while
// the target is still loading.
export type PendingUrlHeading = {
  slug: string;
  path?: string;
};

export type UseMarkNavigationBindings = {
  readerLifecycle: Pick<ReaderLifecycle, "openDocument">;
  readerRefs: {
    pendingHeadingScrollRef: MutableRefObject<PendingHeadingScroll | null>;
    readerScrollRef: RefObject<HTMLElement | null>;
  };
  shellState: {
    setError: (message: string) => void;
  };
  urlRefs: {
    pendingUrlAnnotationRef: MutableRefObject<string | null>;
    pendingUrlBookmarkRef: MutableRefObject<string | null>;
    pendingUrlHeadingRef: MutableRefObject<PendingUrlHeading | null>;
  };
};

export type MarkNavigation = {
  focusReaderMark: FocusReaderMark;
  openAndScrollToAnnotation: (annotation: Annotation) => Promise<void>;
  openAndScrollToBookmark: (bookmark: Bookmark) => Promise<void>;
  scrollToAnnotation: (annotationId: string, options?: { focusMark?: boolean; focusCard?: boolean }) => void;
  scrollToBookmark: (bookmarkId: string, options?: { focusMark?: boolean; focusCard?: boolean }) => void;
  scrollToHeading: (heading: Heading) => void;
};

export function useMarkNavigation(bindings: UseMarkNavigationBindings): MarkNavigation {
  const {
    readerLifecycle,
    readerRefs,
    shellState,
    urlRefs,
  } = bindings;
  const {
    pendingHeadingScrollRef,
    readerScrollRef,
  } = readerRefs;
  const { setError } = shellState;
  const {
    pendingUrlAnnotationRef,
    pendingUrlBookmarkRef,
    pendingUrlHeadingRef,
  } = urlRefs;
  const {
    activeDocument,
    readerRightPanelTab,
    setActiveHeadingKey,
    setReaderRightPanelTab,
  } = useReader();
  const {
    activeAnnotationId,
    activeBookmarkId,
    annotations,
    bookmarks,
    setActiveAnnotationId,
    setActiveBookmarkId,
  } = useMarks();
  const { activePage, activatePage } = useWorkspace();
  const { getMode, scrollToLine } = useEditor();

  const scrollToHeading = (heading: Heading) => {
    const targetKey = headingKey(heading);
    setActiveHeadingKey(targetKey);
    const documentPath = activeDocument?.path;
    const editable = Boolean(documentPath && isEditablePath(documentPath));
    // Editable docs in Editor/Split mode render in CM6, not the reader DOM, so
    // jump the source caret to the heading's line; in Split the scroll-sync then
    // carries the rendered preview along. Preview mode falls through to the DOM
    // scroll below. Returns false while the target surface isn't mounted yet.
    const scroll = (): boolean => {
      if (editable && documentPath) {
        const mode = getMode(documentPath);
        if ((mode === "source" || mode === "split") && scrollToLine(documentPath, heading.line)) {
          return true;
        }
        if (mode === "source") return false;
      }
      const container = readerScrollRef.current;
      const target = container?.querySelector<HTMLElement>(`#${headingDomId(heading)}`);
      if (!container || !target) return false;
      const containerTop = container.getBoundingClientRect().top;
      const rawTargetTop = container.scrollTop + target.getBoundingClientRect().top - containerTop;
      const scrollMarginTop = Number.parseFloat(window.getComputedStyle(target).scrollMarginTop || "0") || 0;
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      pendingHeadingScrollRef.current = {
        key: targetKey,
        releaseAt: window.performance.now() + 1600,
        targetTop: Math.max(0, Math.min(rawTargetTop - scrollMarginTop, maxScrollTop)),
      };
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return true;
    };
    // The CM6 view / rendered markdown mounts a few frames after a doc opens
    // (cross-page jumps arrive exactly in that window) — retry until it exists.
    const tryScroll = (attemptsLeft: number) => {
      if (scroll() || attemptsLeft <= 0) return;
      window.requestAnimationFrame(() => tryScroll(attemptsLeft - 1));
    };
    if (activePage !== "reader") {
      activatePage("reader");
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => tryScroll(30)));
      return;
    }
    tryScroll(30);
  };

  const focusReaderMark: FocusReaderMark = (kind, id) => {
    const safeId = CSS.escape(id);
    const selector = kind === "annotation" ? `[data-annotation-id="${safeId}"]` : `[data-bookmark-id="${safeId}"]`;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = readerScrollRef.current?.querySelector<HTMLElement>(selector);
        if (!target) return;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.focus({ preventScroll: true });
      });
    });
  };

  const focusReaderCard = (kind: MarkFocusKind, id: string) => {
    const safeId = CSS.escape(id);
    const selector = kind === "annotation" ? `[data-annotation-card-id="${safeId}"]` : `[data-bookmark-card-id="${safeId}"]`;
    const focusCard = (attempt = 0) => {
      window.requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(selector);
        if (!target) {
          if (attempt < 5) focusCard(attempt + 1);
          return;
        }
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
      });
    };
    focusCard();
  };

  const scrollToAnnotation = (annotationId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
    const { focusMark = true, focusCard = true } = options;
    activatePage("reader");
    setReaderRightPanelTab("annotations");
    setActiveAnnotationId(annotationId);
    setActiveBookmarkId(null);
    if (focusMark) focusReaderMark("annotation", annotationId);
    if (focusCard) focusReaderCard("annotation", annotationId);
  };

  const scrollToBookmark = (bookmarkId: string, options: { focusMark?: boolean; focusCard?: boolean } = {}) => {
    const { focusMark = true, focusCard = true } = options;
    activatePage("reader");
    setReaderRightPanelTab("bookmarks");
    setActiveBookmarkId(bookmarkId);
    setActiveAnnotationId(null);
    if (focusMark) focusReaderMark("bookmark", bookmarkId);
    if (focusCard) focusReaderCard("bookmark", bookmarkId);
  };

  useEffect(() => {
    if (!activeDocument || activePage !== "reader") return;
    const pendingHeading = pendingUrlHeadingRef.current;
    if (pendingHeading && (!pendingHeading.path || pendingHeading.path === activeDocument.path)) {
      pendingUrlHeadingRef.current = null;
      const heading = activeDocument.headings.find((item) => item.slug === pendingHeading.slug);
      if (heading) scrollToHeading(heading);
    }
    const annotationId = pendingUrlAnnotationRef.current;
    if (annotationId) {
      pendingUrlAnnotationRef.current = null;
      setReaderRightPanelTab("annotations");
      setActiveAnnotationId(annotationId);
      setActiveBookmarkId(null);
    }
    const bookmarkId = pendingUrlBookmarkRef.current;
    if (bookmarkId) {
      pendingUrlBookmarkRef.current = null;
      setReaderRightPanelTab("bookmarks");
      setActiveBookmarkId(bookmarkId);
      setActiveAnnotationId(null);
    }
  }, [activeDocument, activePage]);

  useEffect(() => {
    if (activePage !== "reader" || !activeAnnotationId) return;
    if (annotations.some((annotation) => annotation.id === activeAnnotationId)) {
      focusReaderMark("annotation", activeAnnotationId);
    }
  }, [activeAnnotationId, activePage, annotations]);

  useEffect(() => {
    if (activePage !== "reader" || !activeBookmarkId) return;
    if (bookmarks.some((bookmark) => bookmark.id === activeBookmarkId)) {
      focusReaderMark("bookmark", activeBookmarkId);
    }
  }, [activeBookmarkId, activePage, bookmarks]);

  useEffect(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "annotations" || !activeAnnotationId) return;
    if (annotations.some((annotation) => annotation.id === activeAnnotationId)) {
      focusReaderCard("annotation", activeAnnotationId);
    }
  }, [activeAnnotationId, activePage, annotations, readerRightPanelTab]);

  useEffect(() => {
    if (activePage !== "reader" || readerRightPanelTab !== "bookmarks" || !activeBookmarkId) return;
    if (bookmarks.some((bookmark) => bookmark.id === activeBookmarkId)) {
      focusReaderCard("bookmark", activeBookmarkId);
    }
  }, [activeBookmarkId, activePage, bookmarks, readerRightPanelTab]);

  const openAndScrollToAnnotation = async (annotation: Annotation) => {
    activatePage("reader");
    try {
      if (activeDocument?.path !== annotation.path) {
        await readerLifecycle.openDocument(annotation.path);
      }
      scrollToAnnotation(annotation.id);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open annotation");
    }
  };

  const openAndScrollToBookmark = async (bookmark: Bookmark) => {
    activatePage("reader");
    try {
      if (activeDocument?.path !== bookmark.path) {
        await readerLifecycle.openDocument(bookmark.path);
      }
      scrollToBookmark(bookmark.id);
    } catch (openError) {
      if (isAbortLikeError(openError)) return;
      setError(openError instanceof Error ? openError.message : "Could not open bookmark");
    }
  };

  return {
    focusReaderMark,
    openAndScrollToAnnotation,
    openAndScrollToBookmark,
    scrollToAnnotation,
    scrollToBookmark,
    scrollToHeading,
  };
}
