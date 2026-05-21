import { Bookmark as BookmarkIcon, Bot, Check, ChevronLeft, ChevronRight, FolderOpen, GitCompare, MessageSquareText, Pencil, Pin, PinOff, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { DocxViewer, HtmlViewer, PdfViewer, SpreadsheetViewer, UnsupportedViewOnlyViewer } from "@/components/ViewOnlyReaders";
import type { Annotation, Bookmark, Heading, ReadResult, SearchMatch } from "@/lib/api";
import { documentFileUrl } from "@/lib/api";
import { commitRenderedMarkdown, resolveRenderedMarkdown } from "@/features/reader-cache/renderedMarkdownCache";
import { emitReaderPerf } from "@/features/reader-cache/readerPerf";
import { type MarkdownRenderContext, handleMarkdownCopyClick, headingKey } from "@/lib/markdown";
import {
  type MarkdownClickHandler,
  isViewOnlyDocument,
  parseFrontmatterRows,
  type ReaderPaginationLink,
  type ReaderPaginationState,
  rendererLabel,
} from "@/lib/workbench";
import { cn } from "@/lib/utils";

const ANNOTATION_CONTEXT_CHARS = 72;
export type BookmarkColor = "yellow" | "green" | "blue" | "pink" | "purple";
const BOOKMARK_COLORS: BookmarkColor[] = ["yellow", "green", "blue", "pink", "purple"];
const TEXT_FINGERPRINT_SAMPLE_COUNT = 32;

function compactCount(value: number) {
  return value > 99 ? "99+" : String(value);
}

type ReaderHighlight = {
  id: string;
  kind: "annotation" | "bookmark" | "selection";
  label: string;
  active?: boolean;
  color?: string;
  resolved?: boolean;
  selected_text: string;
  start_offset: number;
  end_offset: number;
  prefix: string;
  suffix: string;
};

export type ReaderSelection = {
  selected_text: string;
  start_offset: number;
  end_offset: number;
  prefix: string;
  suffix: string;
  heading_slug: string | null;
  heading_title: string | null;
};

export type ReaderMarkSaveResult = { ok: true } | { ok: false; error: string };

type ReaderSelectionMenuMode = "choose" | "annotation" | "bookmark";

type ReaderSelectionMenuState = {
  selection: ReaderSelection;
  x: number;
  y: number;
  mode: ReaderSelectionMenuMode;
  comment: string;
  message: string;
  color: BookmarkColor;
  error: string;
};

type ReaderHighlightMenuState = {
  kind: "annotation" | "bookmark";
  id: string;
  x: number;
  y: number;
};

function compactAnnotationText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function nodeTextLength(node: Node) {
  return node.textContent?.length || 0;
}

function containsSelectionNode(root: HTMLElement, node: Node) {
  return root === node || root.contains(node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode);
}

function hasSelectionInRoot(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  return containsSelectionNode(root, range.startContainer) && containsSelectionNode(root, range.endContainer);
}

function trimTextRange(content: string, start: number, end: number): { start: number; end: number } | null {
  let nextStart = Math.max(0, Math.min(content.length, start));
  let nextEnd = Math.max(nextStart, Math.min(content.length, end));

  while (nextStart < nextEnd && /\s/.test(content[nextStart])) {
    nextStart += 1;
  }
  while (nextEnd > nextStart && /\s/.test(content[nextEnd - 1])) {
    nextEnd -= 1;
  }

  return nextEnd > nextStart ? { start: nextStart, end: nextEnd } : null;
}

function textOffsetForNode(root: HTMLElement, target: Node, targetOffset: number) {
  let total = 0;
  let found: number | null = null;

  const visit = (node: Node) => {
    if (found !== null) return;
    if (node === target) {
      if (node.nodeType === Node.TEXT_NODE) {
        found = total + targetOffset;
        return;
      }
      let local = 0;
      Array.from(node.childNodes)
        .slice(0, targetOffset)
        .forEach((child) => {
          local += nodeTextLength(child);
        });
      found = total + local;
      return;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      total += nodeTextLength(node);
      return;
    }
    Array.from(node.childNodes).forEach(visit);
  };

  visit(root);
  return found;
}

function headingForOffset(root: HTMLElement, headings: Heading[], offset: number): Heading | null {
  let active: Heading | null = null;
  for (const heading of headings) {
    const element = root.querySelector<HTMLElement>(`[data-heading-key="${headingKey(heading)}"]`);
    if (!element) continue;
    const headingOffset = textOffsetForNode(root, element, 0);
    if (headingOffset !== null && headingOffset <= offset) {
      active = heading;
    }
  }
  return active;
}

function captureSelection(root: HTMLElement, headings: Heading[]): ReaderSelection | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!containsSelectionNode(root, range.startContainer) || !containsSelectionNode(root, range.endContainer)) return null;

  const startOffset = textOffsetForNode(root, range.startContainer, range.startOffset);
  const endOffset = textOffsetForNode(root, range.endContainer, range.endOffset);
  if (startOffset === null || endOffset === null) return null;

  const start = Math.min(startOffset, endOffset);
  const end = Math.max(startOffset, endOffset);
  if (end <= start) return null;

  const content = root.textContent || "";
  const trimmedRange = trimTextRange(content, start, end);
  if (!trimmedRange) return null;

  const selectedText = content.slice(trimmedRange.start, trimmedRange.end);
  const heading = headingForOffset(root, headings, trimmedRange.start);
  return {
    selected_text: selectedText,
    start_offset: trimmedRange.start,
    end_offset: trimmedRange.end,
    prefix: content.slice(Math.max(0, trimmedRange.start - ANNOTATION_CONTEXT_CHARS), trimmedRange.start),
    suffix: content.slice(trimmedRange.end, trimmedRange.end + ANNOTATION_CONTEXT_CHARS),
    heading_slug: heading?.slug || null,
    heading_title: heading?.title || null,
  };
}

function bookmarkColorClass(color: string | undefined) {
  if (color === "green") return "reader-highlight-bookmark-green";
  if (color === "blue") return "reader-highlight-bookmark-blue";
  if (color === "pink") return "reader-highlight-bookmark-pink";
  if (color === "purple") return "reader-highlight-bookmark-purple";
  return "reader-highlight-bookmark-yellow";
}

function bookmarkSwatchClass(color: string | undefined) {
  if (color === "green") return "bg-emerald-300";
  if (color === "blue") return "bg-sky-300";
  if (color === "pink") return "bg-rose-300";
  if (color === "purple") return "bg-violet-300";
  return "bg-amber-300";
}

function bookmarkCardActiveClass(color: string | undefined) {
  if (color === "green") return "border-emerald-300/80 bg-emerald-50/70 ring-1 ring-emerald-200/80";
  if (color === "blue") return "border-sky-300/80 bg-sky-50/70 ring-1 ring-sky-200/80";
  if (color === "pink") return "border-rose-300/80 bg-rose-50/70 ring-1 ring-rose-200/80";
  if (color === "purple") return "border-violet-300/80 bg-violet-50/70 ring-1 ring-violet-200/80";
  return "border-amber-300/80 bg-amber-50/70 ring-1 ring-amber-200/80";
}

function contextMenuPosition(event: ReactMouseEvent<HTMLElement>) {
  const width = 360;
  const height = 340;
  const left = Math.max(12, Math.min(event.clientX, window.innerWidth - width - 12));
  const top = Math.max(12, Math.min(event.clientY, window.innerHeight - height - 12));
  return { x: left, y: top };
}

function restoreNativeSelection(getRoot: () => HTMLElement | null, readerSelection: ReaderSelection) {
  const restore = () => {
    const root = getRoot();
    const selection = window.getSelection();
    if (!root || !selection || selection.toString().trim()) return;
    const ranges = textRangesForTextOffsets(root, readerSelection.start_offset, readerSelection.end_offset);
    const first = ranges[0];
    const last = ranges[ranges.length - 1];
    if (!first || !last) return;
    const range = document.createRange();
    range.setStart(first.startContainer, first.startOffset);
    range.setEnd(last.endContainer, last.endOffset);
    selection.removeAllRanges();
    selection.addRange(range);
  };
  window.requestAnimationFrame(() => {
    restore();
    window.setTimeout(restore, 0);
    window.setTimeout(restore, 50);
  });
}

function ReaderSwitchLoadingOverlay({ loadingPath }: { loadingPath: string }) {
  return (
    <div className="reader-loading-overlay" role="status" aria-live="polite" aria-label={`Opening reader file ${loadingPath}`}>
      <span className="reader-loading-spinner" aria-hidden="true" />
      <span className="sr-only">Opening reader file {loadingPath}</span>
    </div>
  );
}

function BookmarkColorPicker({
  selected,
  onChange,
}: {
  selected: BookmarkColor;
  onChange: (next: BookmarkColor) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Bookmark color">
      {BOOKMARK_COLORS.map((item) => (
        <button
          key={item}
          aria-label={`${item} bookmark color`}
          aria-pressed={selected === item}
          className={cn(
            "h-7 w-7 rounded-full border-2 border-background shadow-sm ring-1 ring-border",
            bookmarkSwatchClass(item),
            selected === item && "ring-2 ring-primary",
          )}
          title={item}
          type="button"
          onClick={() => onChange(item)}
        />
      ))}
    </div>
  );
}

function clearReaderHighlights(root: HTMLElement) {
  root.querySelector<HTMLElement>("[data-reader-highlight-layer]")?.remove();
  root.querySelectorAll<HTMLElement>("mark[data-reader-highlight-id]").forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
  root.normalize();
}

function textRangesForTextOffsets(root: HTMLElement, start: number, end: number): Range[] {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.parentElement?.closest("[data-reader-highlight-layer]")
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  let position = 0;
  let current = walker.nextNode();

  while (current) {
    const node = current as Text;
    const length = node.data.length;
    const nodeStart = position;
    const nodeEnd = position + length;

    if (nodeEnd > start && nodeStart < end) {
      const localStart = Math.max(0, start - nodeStart);
      const localEnd = Math.min(length, end - nodeStart);
      if (localEnd > localStart && node.data.slice(localStart, localEnd).trim()) {
        const range = document.createRange();
        range.setStart(node, localStart);
        range.setEnd(node, localEnd);
        ranges.push(range);
      }
    }

    if (nodeEnd >= end) break;
    position = nodeEnd;
    current = walker.nextNode();
  }

  return ranges;
}

function resolveHighlightRange(content: string, highlight: ReaderHighlight): { start: number; end: number } | null {
  const start = highlight.start_offset;
  const end = highlight.end_offset;
  const selectedText = highlight.selected_text || "";
  if (start >= 0 && end > start && end <= content.length && content.slice(start, end) === selectedText) {
    return trimTextRange(content, start, end);
  }
  if (!selectedText) return null;

  let best: { start: number; end: number; score: number } | null = null;
  let index = content.indexOf(selectedText);
  while (index >= 0) {
    const candidateEnd = index + selectedText.length;
    let score = 0;
    const prefix = highlight.prefix || "";
    const suffix = highlight.suffix || "";
    if (prefix && content.slice(Math.max(0, index - prefix.length), index).endsWith(prefix)) {
      score += prefix.length + 1000;
    }
    if (suffix && content.slice(candidateEnd, candidateEnd + suffix.length).startsWith(suffix)) {
      score += suffix.length + 1000;
    }
    score -= Math.abs(index - start) / 1000;
    if (!best || score > best.score) {
      best = { start: index, end: candidateEnd, score };
    }
    index = content.indexOf(selectedText, index + Math.max(1, selectedText.length));
  }
  return best ? trimTextRange(content, best.start, best.end) : null;
}

function applyHighlightMetadata(element: HTMLElement, highlight: ReaderHighlight) {
  element.className = cn(
    "reader-highlight",
    highlight.active && "reader-highlight-active",
    highlight.kind === "annotation" && "reader-highlight-annotation",
    highlight.kind === "annotation" && highlight.resolved && "reader-highlight-annotation-resolved",
    highlight.kind === "bookmark" && "reader-highlight-bookmark",
    highlight.kind === "bookmark" && bookmarkColorClass(highlight.color),
    highlight.kind === "selection" && "reader-highlight-selection",
  );
  element.dataset.readerHighlightId = highlight.id;
  element.dataset.readerHighlightKind = highlight.kind;
  if (highlight.kind === "annotation") {
    element.dataset.annotationId = highlight.id;
    element.dataset.annotationResolved = highlight.resolved ? "true" : "false";
  } else if (highlight.kind === "bookmark") {
    element.dataset.bookmarkId = highlight.id;
    element.dataset.bookmarkColor = highlight.color || "yellow";
  }
  element.title = highlight.label;
  element.tabIndex = highlight.kind === "selection" ? -1 : 0;
}

function drawTextRange(root: HTMLElement, content: string, highlight: ReaderHighlight, start: number, end: number) {
  const trimmedRange = trimTextRange(content, start, end);
  if (!trimmedRange) return false;

  let painted = false;
  textRangesForTextOffsets(root, trimmedRange.start, trimmedRange.end).forEach((range) => {
    const mark = document.createElement("mark");
    applyHighlightMetadata(mark, highlight);
    try {
      range.surroundContents(mark);
      painted = true;
    } catch {
      mark.remove();
    }
  });
  return painted;
}

function annotationHighlight(annotation: Annotation, activeAnnotationId: string | null): ReaderHighlight {
  return {
    id: annotation.id,
    kind: "annotation",
    label: annotation.comment,
    active: activeAnnotationId === annotation.id,
    resolved: annotation.resolved,
    selected_text: annotation.selected_text,
    start_offset: annotation.start_offset,
    end_offset: annotation.end_offset,
    prefix: annotation.prefix,
    suffix: annotation.suffix,
  };
}

function bookmarkHighlight(bookmark: Bookmark, activeBookmarkId: string | null): ReaderHighlight {
  return {
    id: bookmark.id,
    kind: "bookmark",
    label: bookmark.message,
    active: activeBookmarkId === bookmark.id,
    color: bookmark.color || "yellow",
    selected_text: bookmark.selected_text,
    start_offset: bookmark.start_offset,
    end_offset: bookmark.end_offset,
    prefix: bookmark.prefix,
    suffix: bookmark.suffix,
  };
}

function selectionHighlight(selection: ReaderSelection): ReaderHighlight {
  return {
    id: "active-selection",
    kind: "selection",
    label: "Selected text",
    active: true,
    selected_text: selection.selected_text,
    start_offset: selection.start_offset,
    end_offset: selection.end_offset,
    prefix: selection.prefix,
    suffix: selection.suffix,
  };
}

function textFingerprint(value: string) {
  if (!value) return "0:0";
  const step = Math.max(1, Math.floor(value.length / TEXT_FINGERPRINT_SAMPLE_COUNT));
  let hash = 0;
  for (let index = 0; index < value.length; index += step) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return `${value.length}:${hash}`;
}

function highlightSignaturePart(highlight: ReaderHighlight) {
  return [
    highlight.id,
    highlight.kind,
    highlight.start_offset,
    highlight.end_offset,
    highlight.active ? "active" : "",
    highlight.resolved ? "resolved" : "",
    highlight.color || "",
    textFingerprint(highlight.selected_text),
    textFingerprint(highlight.prefix),
    textFingerprint(highlight.suffix),
  ].join(":");
}

function readerHighlights(
  annotations: Annotation[],
  bookmarks: Bookmark[],
  activeAnnotationId: string | null,
  activeBookmarkId: string | null,
  activeSelection: ReaderSelection | null = null,
) {
  return [
    ...annotations.map((annotation) => annotationHighlight(annotation, activeAnnotationId)),
    ...bookmarks.map((bookmark) => bookmarkHighlight(bookmark, activeBookmarkId)),
    ...(activeSelection ? [selectionHighlight(activeSelection)] : []),
  ];
}

function hasPaintedHighlightIds(root: HTMLElement, ids: Set<string>) {
  if (ids.size === 0) return true;
  const paintedIds = new Set(
    Array.from(root.querySelectorAll<HTMLElement>("mark[data-reader-highlight-id]"))
      .map((mark) => mark.dataset.readerHighlightId || "")
      .filter(Boolean),
  );
  return Array.from(ids).every((id) => paintedIds.has(id));
}

function applyReaderHighlights(
  root: HTMLElement,
  annotations: Annotation[],
  bookmarks: Bookmark[],
  activeAnnotationId: string | null,
  activeBookmarkId: string | null,
  activeSelection: ReaderSelection | null = null,
) {
  clearReaderHighlights(root);
  const content = root.textContent || "";
  const paintedIds = new Set<string>();
  readerHighlights(annotations, bookmarks, activeAnnotationId, activeBookmarkId, activeSelection)
    .sort((a, b) => b.start_offset - a.start_offset)
    .forEach((highlight) => {
      const range = resolveHighlightRange(content, highlight);
      if (range && drawTextRange(root, content, highlight, range.start, range.end)) {
        paintedIds.add(highlight.id);
      }
    });
  return paintedIds;
}

function MetadataPanel({ frontmatter }: { frontmatter: string }) {
  if (!frontmatter.trim()) return null;
  const rows = parseFrontmatterRows(frontmatter);
  return (
    <section className="metadata-panel rounded-lg border bg-background p-4">
      <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Metadata</h2>
      {rows.length > 0 && (
        <div className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(90px,160px)_minmax(0,1fr)]">
          {rows.map((row) => (
            <div key={row.key} className="contents">
              <div className="font-medium text-muted-foreground">{row.key}</div>
              <div className="min-w-0 break-words">{row.value || "(empty)"}</div>
            </div>
          ))}
        </div>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Raw frontmatter</summary>
        <pre className="mt-2 overflow-auto rounded-md bg-muted p-3 text-xs">
          <code>{frontmatter}</code>
        </pre>
      </details>
    </section>
  );
}

function ReaderSelectionContextMenu({
  isAnnotationSaving,
  isBookmarkSaving,
  menu,
  menuRef,
  onAsk,
  onClose,
  onSaveAnnotation,
  onSaveBookmark,
  onSearch,
  onUpdate,
}: {
  isAnnotationSaving: boolean;
  isBookmarkSaving: boolean;
  menu: ReaderSelectionMenuState;
  menuRef: RefObject<HTMLDivElement | null>;
  onAsk: (selection: ReaderSelection) => void;
  onClose: () => void;
  onSaveAnnotation: () => void;
  onSaveBookmark: () => void;
  onSearch: (selection: ReaderSelection) => void;
  onUpdate: (next: Partial<ReaderSelectionMenuState>) => void;
}) {
  const excerpt = compactAnnotationText(menu.selection.selected_text);
  const isAnnotationMode = menu.mode === "annotation";
  const isBookmarkMode = menu.mode === "bookmark";
  const modeTitle = isBookmarkMode ? "Bookmark highlight" : isAnnotationMode ? "Comment on highlight" : "Highlighted text";

  if (menu.mode === "choose") {
    return (
      <div
        ref={menuRef}
        className="fixed z-50 w-[min(260px,calc(100vw-24px))] rounded-md border bg-background p-1.5 text-sm shadow-lg"
        role="menu"
        aria-label="Selected text actions"
        style={{ left: menu.x, top: menu.y }}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div className="grid grid-cols-2 gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            title="Comment"
            aria-label="Comment on selected text"
            onClick={() => {
              window.getSelection()?.removeAllRanges();
              onUpdate({ mode: "annotation", error: "" });
            }}
          >
            <MessageSquareText className="h-4 w-4" />
            Comment
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            title="Bookmark"
            aria-label="Bookmark selected text"
            onClick={() => {
              window.getSelection()?.removeAllRanges();
              onUpdate({ mode: "bookmark", error: "" });
            }}
          >
            <BookmarkIcon className="h-4 w-4" />
            Bookmark
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            title="Search this"
            aria-label="Search selected text"
            onClick={() => onSearch(menu.selection)}
          >
            <Search className="h-4 w-4" />
            Search
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            title="Ask about this"
            aria-label="Ask about selected text"
            onClick={() => onAsk(menu.selection)}
          >
            <Bot className="h-4 w-4" />
            Ask
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-[min(360px,calc(100vw-24px))] rounded-md border bg-background p-3 text-sm shadow-lg"
      role="dialog"
      aria-label="Selected text actions"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border bg-muted text-primary">
            {isBookmarkMode ? <BookmarkIcon className="h-4 w-4" /> : <MessageSquareText className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="font-semibold">{modeTitle}</div>
            {menu.selection.heading_title && (
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{menu.selection.heading_title}</div>
            )}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} title="Close">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="mb-2 rounded-md border bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">Selected: </span>
        <span className="block line-clamp-2 pt-0.5">{excerpt}</span>
      </div>

      {menu.error && <div className="mt-2 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">{menu.error}</div>}

      {isAnnotationMode && (
        <div className="space-y-2">
          <textarea
            className="min-h-16 w-full resize-y rounded-full border bg-background px-5 py-3 text-sm outline-none focus:border-primary"
            placeholder="Add a comment"
            value={menu.comment}
            autoFocus
            onChange={(event) => onUpdate({ comment: event.target.value, error: "" })}
          />
          <div className="flex justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" disabled={isAnnotationSaving || !menu.comment.trim()} onClick={onSaveAnnotation}>
              <Check className="h-3.5 w-3.5" />
              Comment
            </Button>
          </div>
        </div>
      )}

      {isBookmarkMode && (
        <div className="space-y-2">
          <BookmarkColorPicker selected={menu.color} onChange={(color) => onUpdate({ color, error: "" })} />
          <textarea
            className="min-h-16 w-full resize-y rounded-full border bg-background px-5 py-3 text-sm outline-none focus:border-primary"
            placeholder="Bookmark message"
            value={menu.message}
            autoFocus
            onChange={(event) => onUpdate({ message: event.target.value, error: "" })}
          />
          <div className="flex justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" disabled={isBookmarkSaving || !menu.message.trim()} onClick={onSaveBookmark}>
              <BookmarkIcon className="h-3.5 w-3.5" />
              Bookmark
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ReaderHighlightContextMenu({
  annotation,
  bookmark,
  menu,
  menuRef,
  onClose,
  onOpen,
}: {
  annotation?: Annotation;
  bookmark?: Bookmark;
  menu: ReaderHighlightMenuState;
  menuRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onOpen: () => void;
}) {
  const item = menu.kind === "annotation" ? annotation : bookmark;
  if (!item) return null;

  const selectedText = compactAnnotationText(item.selected_text);
  const title = menu.kind === "annotation" ? "Comment" : "Bookmark";
  const body = menu.kind === "annotation" ? annotation?.comment : bookmark?.message;

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-[min(360px,calc(100vw-24px))] rounded-md border bg-background p-3 text-sm shadow-lg"
      role="dialog"
      aria-label={`${title} details`}
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
            {menu.kind === "annotation" ? (
              <MessageSquareText className="h-3.5 w-3.5" />
            ) : (
              <span className={cn("h-3 w-3 rounded-full ring-1 ring-border", bookmarkSwatchClass(bookmark?.color))} />
            )}
            {title}
          </div>
          {item.heading_title && <div className="mt-1 truncate text-xs text-muted-foreground">{item.heading_title}</div>}
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} title="Close">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="text-xs font-bold uppercase text-muted-foreground">Highlighted Text</div>
      <blockquote className="mt-1 max-h-28 overflow-auto rounded border-l-4 border-primary/45 bg-muted/55 px-3 py-2 text-sm">
        {selectedText}
      </blockquote>

      {body && <p className="mt-3 whitespace-pre-wrap rounded-md border bg-background px-3 py-2">{body}</p>}

      <div className="mt-3 flex justify-end">
        <Button variant="secondary" size="sm" onClick={onOpen}>
          Open in panel
        </Button>
      </div>
    </div>
  );
}

function Reader({
  activeAnnotationId,
  activeBookmarkId,
  annotationSaving,
  annotations,
  bookmarkSaving,
  bookmarks,
  document,
  markdownContext,
  pendingSelection,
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
  onCreateAnnotation: (selection: ReaderSelection, comment: string) => Promise<ReaderMarkSaveResult>;
  onCreateBookmark: (selection: ReaderSelection, message: string, color: BookmarkColor) => Promise<ReaderMarkSaveResult>;
  onAnnotationSelect: (id: string) => void;
  onOpenDocument: (path: string) => void;
  onAskSelection: (selection: ReaderSelection) => void;
  onBookmarkSelect: (id: string) => void;
  onCancelPendingSelection: () => void;
  onHighlightDeselect: () => void;
  onMarkdownClick: MarkdownClickHandler;
  onSearchSelection: (selection: ReaderSelection) => void;
  vaultId: string;
}) {
  const contentRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const selectionBlockedRepaintRef = useRef(false);
  const selectionRepaintTimersRef = useRef<number[]>([]);
  const suppressNextMarkdownClickRef = useRef(false);
  const suppressClickResetRef = useRef<number | null>(null);
  const highlightRepaintFrameRef = useRef<number | null>(null);
  const highlightRepaintTimerRef = useRef<number | null>(null);
  const lastHighlightSignatureRef = useRef("");
  const lastMarkdownRenderPerfRef = useRef("");
  const lastPaintedHighlightIdsRef = useRef<Set<string>>(new Set());
  const [selectionMenu, setSelectionMenu] = useState<ReaderSelectionMenuState | null>(null);
  const [highlightMenu, setHighlightMenu] = useState<ReaderHighlightMenuState | null>(null);
  const menuFormSelection = selectionMenu && selectionMenu.mode !== "choose" ? selectionMenu.selection : null;
  const activeSelection = activeAnnotationId || activeBookmarkId ? null : menuFormSelection || pendingSelection;
  const renderedMarkdownResult = useMemo(() => {
    if (!document || isViewOnlyDocument(document) || document.renderer === "text") return null;
    return resolveRenderedMarkdown(document, markdownContext);
  }, [document, markdownContext]);
  const renderedMarkdown = renderedMarkdownResult?.html || "";
  const highlightSignature = useMemo(() => {
    if (!document || isViewOnlyDocument(document)) return "";
    return [
      document.path,
      document.renderer,
      textFingerprint(document.content),
      ...readerHighlights(annotations, bookmarks, activeAnnotationId, activeBookmarkId, activeSelection).map(highlightSignaturePart),
    ].join("|");
  }, [activeAnnotationId, activeBookmarkId, activeSelection, annotations, bookmarks, document]);

  const clearSelectionRepaintTimers = useCallback(() => {
    selectionRepaintTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    selectionRepaintTimersRef.current = [];
  }, []);

  const cancelScheduledHighlightRepaint = useCallback(() => {
    if (highlightRepaintFrameRef.current !== null) {
      window.cancelAnimationFrame(highlightRepaintFrameRef.current);
      highlightRepaintFrameRef.current = null;
    }
    if (highlightRepaintTimerRef.current !== null) {
      window.clearTimeout(highlightRepaintTimerRef.current);
      highlightRepaintTimerRef.current = null;
    }
  }, []);

  const repaintHighlights = useCallback(() => {
    const root = contentRef.current;
    if (!root || !document || isViewOnlyDocument(document)) return false;
    if (
      lastHighlightSignatureRef.current === highlightSignature &&
      hasPaintedHighlightIds(root, lastPaintedHighlightIdsRef.current)
    ) {
      return false;
    }
    lastPaintedHighlightIdsRef.current = applyReaderHighlights(
      root,
      annotations,
      bookmarks,
      activeAnnotationId,
      activeBookmarkId,
      activeSelection,
    );
    lastHighlightSignatureRef.current = highlightSignature;
    return true;
  }, [activeAnnotationId, activeBookmarkId, activeSelection, annotations, bookmarks, document, highlightSignature]);

  const scheduleHighlightRepaint = useCallback(() => {
    if (!document || isViewOnlyDocument(document)) return;
    cancelScheduledHighlightRepaint();
    highlightRepaintFrameRef.current = window.requestAnimationFrame(() => {
      highlightRepaintFrameRef.current = null;
      highlightRepaintTimerRef.current = window.setTimeout(() => {
        highlightRepaintTimerRef.current = null;
        const startedAt = performance.now();
        const painted = repaintHighlights();
        if (painted) {
          emitReaderPerf({
            kind: "highlight_paint_ms",
            path: document.path,
            resource: "marks",
            value: performance.now() - startedAt,
            vaultId,
          });
        }
      }, 0);
    });
  }, [cancelScheduledHighlightRepaint, document, repaintHighlights, vaultId]);

  useEffect(() => {
    if (!document || !renderedMarkdownResult) return;
    commitRenderedMarkdown(renderedMarkdownResult);
    const perfKey = `${renderedMarkdownResult.cacheKey}:${renderedMarkdownResult.cacheHit ? "hit" : "miss"}`;
    if (lastMarkdownRenderPerfRef.current === perfKey) return;
    lastMarkdownRenderPerfRef.current = perfKey;
    emitReaderPerf({
      kind: "markdown_render_ms",
      path: document.path,
      reason: renderedMarkdownResult.source,
      resource: "markdown",
      value: renderedMarkdownResult.durationMs,
      vaultId,
    });
    if (renderedMarkdownResult.cacheHit) {
      emitReaderPerf({
        kind: "markdown_render_cache_hit",
        path: document.path,
        resource: "markdown",
        vaultId,
      });
    }
  }, [document, renderedMarkdownResult, vaultId]);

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
    lastMarkdownRenderPerfRef.current = "";
    lastPaintedHighlightIdsRef.current = new Set();
    clearSelectionRepaintTimers();
    cancelScheduledHighlightRepaint();
    setSelectionMenu(null);
    setHighlightMenu(null);
  }, [cancelScheduledHighlightRepaint, clearSelectionRepaintTimers, document?.path]);

  useEffect(
    () => () => {
    if (suppressClickResetRef.current !== null) {
      window.clearTimeout(suppressClickResetRef.current);
    }
    clearSelectionRepaintTimers();
    cancelScheduledHighlightRepaint();
  },
    [cancelScheduledHighlightRepaint, clearSelectionRepaintTimers],
  );

  useEffect(() => {
    if (!document || isViewOnlyDocument(document)) return undefined;
    const handleSelectionChange = () => {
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
  }, [document, repaintWhenSelectionClears]);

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
  }, [
    activeAnnotationId,
    activeBookmarkId,
    highlightMenu,
    onCancelPendingSelection,
    onHighlightDeselect,
    pendingSelection,
    selectionMenu,
  ]);

  useEffect(() => {
    const root = contentRef.current;
    if (!root || !document || isViewOnlyDocument(document)) return;
    if (hasSelectionInRoot(root)) {
      queueSelectionClearedRepaint();
      return;
    }
    selectionBlockedRepaintRef.current = false;
    clearSelectionRepaintTimers();
    scheduleHighlightRepaint();
    return cancelScheduledHighlightRepaint;
  }, [
    cancelScheduledHighlightRepaint,
    clearSelectionRepaintTimers,
    document,
    highlightSignature,
    queueSelectionClearedRepaint,
    scheduleHighlightRepaint,
  ]);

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

  const handleMouseSelectionCapture = () => {
    const root = contentRef.current;
    if (root && hasSelectionInRoot(root)) {
      suppressNextMarkdownClick();
    }
  };

  const updateSelectionMenu = (next: Partial<ReaderSelectionMenuState>) => {
    setSelectionMenu((current) => (current ? { ...current, ...next } : current));
  };

  const closeSelectionMenu = () => {
    setSelectionMenu(null);
  };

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
    const target = event.target instanceof HTMLElement ? event.target : null;
    const mark = target?.closest<HTMLElement>("[data-reader-highlight-id]");
    if (mark && event.currentTarget.contains(mark) && (mark.dataset.annotationId || mark.dataset.bookmarkId)) {
      event.preventDefault();
      event.stopPropagation();
      openHighlightMenu(event, mark);
      return;
    }

    const root = contentRef.current;
    if (!root) return;
    const selection = captureSelection(root, document.headings);
    if (!selection) return;

    event.preventDefault();
    event.stopPropagation();
    onCancelPendingSelection();
    setSelectionMenu({
      selection,
      ...contextMenuPosition(event),
      mode: "choose",
      comment: "",
      message: "",
      color: "yellow",
      error: "",
    });
    setHighlightMenu(null);
    restoreNativeSelection(() => contentRef.current, selection);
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
        <HtmlViewer
          document={document}
          fileUrl={fileUrl}
          markdownContext={markdownContext}
          onOpenDocument={onOpenDocument}
          vaultId={vaultId}
        />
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
          className="min-h-full whitespace-pre-wrap rounded-lg border bg-background p-5 font-mono text-sm leading-6"
          data-reader-content="true"
          onClick={handleAnnotationClick}
          onContextMenu={handleSelectionContextMenu}
        >
          {document.content}
        </pre>
        {selectionMenu && (
          <ReaderSelectionContextMenu
            isAnnotationSaving={annotationSaving}
            isBookmarkSaving={bookmarkSaving}
            menu={selectionMenu}
            menuRef={menuRef}
            onAsk={onAskSelection}
            onClose={closeSelectionMenu}
            onSaveAnnotation={() => void saveAnnotationFromMenu()}
            onSaveBookmark={() => void saveBookmarkFromMenu()}
            onSearch={onSearchSelection}
            onUpdate={updateSelectionMenu}
          />
        )}
        {highlightMenuElement}
      </>
    );
  }
  return (
    <div className="space-y-3">
      <MetadataPanel frontmatter={document.frontmatter} />
      <article
        ref={(node) => {
          contentRef.current = node;
        }}
        className="markdown-body rounded-lg border bg-background p-6"
        data-reader-content="true"
        onClick={handleMarkdownContentClick}
        onContextMenu={handleSelectionContextMenu}
        onMouseUp={handleMouseSelectionCapture}
        dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
      />
      {selectionMenu && (
        <ReaderSelectionContextMenu
          isAnnotationSaving={annotationSaving}
          isBookmarkSaving={bookmarkSaving}
          menu={selectionMenu}
          menuRef={menuRef}
          onAsk={onAskSelection}
          onClose={closeSelectionMenu}
          onSaveAnnotation={() => void saveAnnotationFromMenu()}
          onSaveBookmark={() => void saveBookmarkFromMenu()}
          onSearch={onSearchSelection}
          onUpdate={updateSelectionMenu}
        />
      )}
      {highlightMenuElement}
    </div>
  );
}

function ReaderPagination({
  pagination,
  onOpen,
  onPrefetch,
}: {
  pagination: ReaderPaginationState;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
}) {
  const hasLinks = Boolean(pagination.previous || pagination.next);
  if (!hasLinks && pagination.warnings.length === 0) return null;

  const renderLink = (link: ReaderPaginationLink) => {
    const label = link.direction === "previous" ? "Previous" : "Next";
    const isPrevious = link.direction === "previous";
    return (
      <button
        key={link.direction}
        className={cn(
          "group flex min-h-20 w-full items-center gap-3 rounded-lg border bg-background p-4 text-left hover:border-primary/50 hover:bg-accent/60",
          !isPrevious && "justify-end text-right",
        )}
        title={link.source === "frontmatter" ? "Configured in frontmatter" : "From document order"}
        type="button"
        onClick={() => onOpen(link.path)}
        onFocus={() => onPrefetch?.(link.path)}
        onMouseEnter={() => onPrefetch?.(link.path)}
      >
        {isPrevious && <ChevronLeft className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />}
        <span className="min-w-0">
          <span className="block text-xs font-bold uppercase text-muted-foreground">{label}</span>
          <span className="block truncate font-semibold">{link.label}</span>
        </span>
        {!isPrevious && <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" />}
      </button>
    );
  };

  return (
    <nav className="mt-3 space-y-2" aria-label="Reader pagination">
      {hasLinks && (
        <div className="grid gap-3 sm:grid-cols-2">
          {pagination.previous ? renderLink(pagination.previous) : <div className="hidden sm:block" />}
          {pagination.next ? renderLink(pagination.next) : <div className="hidden sm:block" />}
        </div>
      )}
      {pagination.warnings.length > 0 && (
        <div className="rounded-md border bg-warning px-3 py-2 text-xs text-warning-foreground">
          {pagination.warnings.join(" ")}
        </div>
      )}
    </nav>
  );
}

export function ReaderPage({
  activeAnnotationId,
  activeBookmarkId,
  annotationSaving,
  annotations,
  bookmarkSaving,
  bookmarks,
  document,
  headerDocument,
  loadingPath,
  markdownContext,
  pendingSelection,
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
  onPrefetchDocument,
  onMarkdownClick,
  onRevealDocument,
  onSearch,
  onSearchSelection,
  onTogglePin,
  pinned,
  vaultId,
}: {
  activeAnnotationId: string | null;
  activeBookmarkId: string | null;
  annotationSaving: boolean;
  annotations: Annotation[];
  bookmarkSaving: boolean;
  bookmarks: Bookmark[];
  document: ReadResult | null;
  headerDocument?: Pick<ReadResult, "name" | "path"> | null;
  loadingPath?: string | null;
  markdownContext?: MarkdownRenderContext;
  pendingSelection: ReaderSelection | null;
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
  onPrefetchDocument?: (path: string) => void;
  onMarkdownClick: MarkdownClickHandler;
  onRevealDocument: (path: string) => void;
  onSearch: () => void;
  onSearchSelection: (selection: ReaderSelection) => void;
  onTogglePin: (path: string) => void;
  pinned: boolean;
  vaultId: string;
}) {
  const viewOnly = isViewOnlyDocument(document);
  const openingNextDocument = Boolean(loadingPath && loadingPath !== document?.path);
  const chromeDocument = openingNextDocument && headerDocument ? headerDocument : document;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 mt-4">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold" data-reader-header-name="true">
            {chromeDocument?.name || "No file selected"}
          </h1>
          <p className="truncate text-sm text-muted-foreground" data-reader-header-path="true">
            {chromeDocument?.path || "Reader renders selected md, Obsidian md, or txt content."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={pinned ? "default" : "secondary"}
            disabled={!document || openingNextDocument}
            title={pinned ? "Unpin document" : "Pin document"}
            onClick={() => document && onTogglePin(document.path)}
          >
            {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            {pinned ? "Pinned" : "Pin"}
          </Button>
          <Button
            variant="secondary"
            disabled={!document || openingNextDocument}
            title="Open in editor"
            onClick={() => document && onOpenFile(document.path)}
          >
            <Pencil className="h-4 w-4" />
            Editor
          </Button>
          <Button
            variant="secondary"
            disabled={!document || openingNextDocument}
            title="Reveal file"
            onClick={() => document && onRevealDocument(document.path)}
          >
            <FolderOpen className="h-4 w-4" />
            Reveal
          </Button>
          <Button
            variant="secondary"
            disabled={!document || openingNextDocument || viewOnly}
            title={viewOnly ? "Compare is available for Markdown and text files" : "Compare sibling files"}
            onClick={onCompare}
          >
            <GitCompare className="h-4 w-4" />
            Compare
          </Button>
          <Button
            variant="secondary"
            disabled={!document || openingNextDocument || viewOnly}
            title={viewOnly ? "Search handoff is available for Markdown and text files" : "Search this file"}
            onClick={onSearch}
          >
            <Search className="h-4 w-4" />
            Search
          </Button>
          <Button
            variant="secondary"
            disabled={!document || openingNextDocument || viewOnly}
            title={viewOnly ? "Ask context is available for Markdown and text files" : "Ask about this file"}
            onClick={onAsk}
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
        {openingNextDocument && loadingPath && <ReaderSwitchLoadingOverlay loadingPath={loadingPath} />}
      </div>
    </>
  );
}

export function Outline({
  activeHeadingKey,
  document,
  searchResults,
  onHeadingSelect,
}: {
  activeHeadingKey: string | null;
  document: ReadResult | null;
  searchResults: SearchMatch[];
  onHeadingSelect: (heading: Heading) => void;
}) {
  if (!document) {
    return <p className="text-sm text-muted-foreground">No file selected.</p>;
  }
  return (
    <div className="space-y-5">
      {isViewOnlyDocument(document) && (
        <div className="rounded-md border bg-muted/45 px-2 py-1.5 text-sm text-muted-foreground">
          <div className="text-xs font-semibold uppercase">View only</div>
          <div>{rendererLabel(document.renderer)} is not included in search, AI context, or compare.</div>
        </div>
      )}
      {document.headings.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Outline</h2>
          <div className="space-y-1">
            {document.headings.map((heading) => {
              const isActive = headingKey(heading) === activeHeadingKey;
              return (
                <button
                  key={`${heading.line}-${heading.slug}`}
                  className={cn(
                    "block w-full rounded-md border border-transparent px-2 py-1 text-left text-sm hover:bg-muted",
                    isActive && "border-primary/40 bg-primary text-primary-foreground hover:bg-primary",
                  )}
                  style={{ paddingLeft: `${Math.max(0, heading.level - 1) * 10 + 8}px` }}
                  type="button"
                  onClick={() => onHeadingSelect(heading)}
                >
                  <span className="block truncate">{heading.title}</span>
                  {isActive && <span className="block text-xs text-primary-foreground/75">line {heading.line}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {searchResults.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Search Results</h2>
          <div className="space-y-2">
            {searchResults.slice(0, 12).map((match) => (
              <div key={`${match.path}-${match.line}`} className="rounded-md border p-2 text-sm">
                <div className="truncate font-medium">{match.path}</div>
                <div className="text-xs text-muted-foreground">line {match.line}</div>
                <div className="mt-1 text-muted-foreground">{match.text}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function AnnotationsPanel({
  activeAnnotationId,
  annotations,
  comment,
  document,
  isSaving,
  pendingSelection,
  onCancelPending,
  onCommentChange,
  onDelete,
  onSave,
  onSelect,
  onToggleResolved,
}: {
  activeAnnotationId: string | null;
  annotations: Annotation[];
  comment: string;
  document: ReadResult | null;
  isSaving: boolean;
  pendingSelection: ReaderSelection | null;
  onCancelPending: () => void;
  onCommentChange: (value: string) => void;
  onDelete: (annotation: Annotation) => void;
  onSave: () => void;
  onSelect: (annotation: Annotation) => void;
  onToggleResolved: (annotation: Annotation) => void;
}) {
  if (!document) {
    return <p className="text-sm text-muted-foreground">No file selected.</p>;
  }
  if (isViewOnlyDocument(document)) {
    return (
      <div className="rounded-md border bg-muted/45 p-3 text-sm text-muted-foreground">
        Annotations are available for Markdown, Obsidian Markdown, and text files.
      </div>
    );
  }

  const pendingMatchesDocument = Boolean(pendingSelection);
  const unresolvedCount = annotations.filter((annotation) => !annotation.resolved).length;
  const resolvedCount = annotations.length - unresolvedCount;

  return (
    <div className="space-y-4">
      <section className="rounded-md border bg-background p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase text-muted-foreground">Annotations</h2>
            <div className="mt-1 truncate text-xs text-muted-foreground" title={document.path}>
              {document.path}
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-3 overflow-hidden rounded-md border text-center text-[11px]">
            <div className="min-w-12 px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(annotations.length)}</div>
              <div className="text-muted-foreground">saved</div>
            </div>
            <div className="min-w-12 border-l px-2 py-1">
              <div className={cn("text-sm font-semibold", unresolvedCount > 0 ? "text-primary" : "text-foreground")}>
                {compactCount(unresolvedCount)}
              </div>
              <div className="text-muted-foreground">open</div>
            </div>
            <div className="min-w-12 border-l px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(resolvedCount)}</div>
              <div className="text-muted-foreground">done</div>
            </div>
          </div>
        </div>
      </section>

      {pendingMatchesDocument && pendingSelection && (
        <section className="rounded-md border bg-background p-3">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase text-muted-foreground">New Comment</h3>
              {pendingSelection.heading_title && (
                <div className="mt-1 truncate text-xs text-muted-foreground">{pendingSelection.heading_title}</div>
              )}
            </div>
            <Button variant="ghost" size="icon" onClick={onCancelPending} title="Cancel annotation">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <blockquote className="mb-3 max-h-28 overflow-auto rounded border-l-4 border-primary/60 bg-muted/55 px-3 py-2 text-sm">
            {compactAnnotationText(pendingSelection.selected_text)}
          </blockquote>
          <textarea
            className="min-h-24 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="Add a comment"
            value={comment}
            onChange={(event) => onCommentChange(event.target.value)}
          />
          <div className="mt-2 flex justify-end">
            <Button disabled={isSaving || !comment.trim()} onClick={onSave}>
              <Check className="h-4 w-4" />
              Save
            </Button>
          </div>
        </section>
      )}

      <section className="space-y-2">
        {annotations.length === 0 && !pendingMatchesDocument && (
          <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            Select text in the reader, then right-click to add a comment.
          </div>
        )}
        {annotations.map((annotation) => (
          <article
            key={annotation.id}
            className={cn(
              "rounded-md border bg-background p-3 text-sm",
              annotation.resolved && "bg-muted/35 text-muted-foreground",
              activeAnnotationId === annotation.id && "border-amber-300/80 bg-amber-50/70 ring-1 ring-amber-200/80",
            )}
            data-annotation-card-id={annotation.id}
            data-reader-card-active={activeAnnotationId === annotation.id ? "true" : undefined}
          >
            <button className="block w-full text-left" type="button" onClick={() => onSelect(annotation)}>
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
                <MessageSquareText className="h-3.5 w-3.5" />
                {annotation.resolved ? "Resolved" : "Open"}
              </div>
              <div className="line-clamp-4 rounded bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
                {compactAnnotationText(annotation.selected_text)}
              </div>
              <p className="mt-2 whitespace-pre-wrap">{annotation.comment}</p>
              {annotation.heading_title && <div className="mt-2 truncate text-xs text-muted-foreground">{annotation.heading_title}</div>}
            </button>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => onToggleResolved(annotation)}>
                <Check className="h-3.5 w-3.5" />
                {annotation.resolved ? "Reopen" : "Resolve"}
              </Button>
              <Button variant="ghost" size="icon" onClick={() => onDelete(annotation)} title="Delete annotation">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

export function BookmarksPanel({
  activeBookmarkId,
  bookmarks,
  color,
  document,
  isSaving,
  message,
  pendingSelection,
  onCancelPending,
  onColorChange,
  onDelete,
  onMessageChange,
  onOpenFile,
  onReveal,
  onSave,
  onSelect,
  onUpdate,
}: {
  activeBookmarkId: string | null;
  bookmarks: Bookmark[];
  color: BookmarkColor;
  document: ReadResult | null;
  isSaving: boolean;
  message: string;
  pendingSelection: ReaderSelection | null;
  onCancelPending: () => void;
  onColorChange: (color: BookmarkColor) => void;
  onDelete: (bookmark: Bookmark) => void;
  onMessageChange: (value: string) => void;
  onOpenFile: (path: string) => void;
  onReveal: (bookmark: Bookmark) => void;
  onSave: () => void;
  onSelect: (bookmark: Bookmark) => void;
  onUpdate: (bookmark: Bookmark, message: string, color: BookmarkColor) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState("");
  const [editingColor, setEditingColor] = useState<BookmarkColor>("yellow");

  if (!document) {
    return <p className="text-sm text-muted-foreground">No file selected.</p>;
  }
  if (isViewOnlyDocument(document)) {
    return (
      <div className="rounded-md border bg-muted/45 p-3 text-sm text-muted-foreground">
        Bookmarks are available for Markdown, Obsidian Markdown, and text files.
      </div>
    );
  }

  const beginEdit = (bookmark: Bookmark) => {
    setEditingId(bookmark.id);
    setEditingMessage(bookmark.message);
    setEditingColor((bookmark.color || "yellow") as BookmarkColor);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-md border bg-background p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase text-muted-foreground">Bookmarks</h2>
            <div className="mt-1 truncate text-xs text-muted-foreground" title={document.path}>
              {document.path}
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-1 overflow-hidden rounded-md border text-center text-[11px]">
            <div className="min-w-12 px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(bookmarks.length)}</div>
              <div className="text-muted-foreground">saved</div>
            </div>
          </div>
        </div>
      </section>

      {pendingSelection && (
        <section className="rounded-md border bg-background p-3">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase text-muted-foreground">New Bookmark</h3>
              {pendingSelection.heading_title && (
                <div className="mt-1 truncate text-xs text-muted-foreground">{pendingSelection.heading_title}</div>
              )}
            </div>
            <Button variant="ghost" size="icon" onClick={onCancelPending} title="Cancel bookmark">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <blockquote className="mb-3 max-h-28 overflow-auto rounded border-l-4 border-primary/60 bg-muted/55 px-3 py-2 text-sm">
            {compactAnnotationText(pendingSelection.selected_text)}
          </blockquote>
          <div className="mb-3">
            <BookmarkColorPicker selected={color} onChange={onColorChange} />
          </div>
          <textarea
            className="min-h-20 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
            placeholder="Bookmark message"
            value={message}
            onChange={(event) => onMessageChange(event.target.value)}
          />
          <div className="mt-2 flex justify-end">
            <Button disabled={isSaving || !message.trim()} onClick={onSave}>
              <BookmarkIcon className="h-4 w-4" />
              Save
            </Button>
          </div>
        </section>
      )}

      <section className="space-y-2">
        {bookmarks.length === 0 && !pendingSelection && (
          <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            Select text in the reader, then right-click to save a colored place marker.
          </div>
        )}
        {bookmarks.map((bookmark) => {
          const isEditing = editingId === bookmark.id;
          return (
            <article
              key={bookmark.id}
              className={cn(
                "rounded-md border bg-background p-3 text-sm",
                activeBookmarkId === bookmark.id && bookmarkCardActiveClass(bookmark.color),
              )}
              data-bookmark-card-id={bookmark.id}
              data-reader-card-active={activeBookmarkId === bookmark.id ? "true" : undefined}
            >
              <button className="block w-full text-left" type="button" onClick={() => onSelect(bookmark)}>
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
                  <span className={cn("h-3 w-3 rounded-full ring-1 ring-border", bookmarkSwatchClass(bookmark.color))} />
                  Bookmark
                </div>
                <div className="line-clamp-4 rounded bg-muted/50 px-2 py-1.5 text-xs text-muted-foreground">
                  {compactAnnotationText(bookmark.selected_text)}
                </div>
              </button>

              {isEditing ? (
                <div className="mt-3 space-y-2">
                  <BookmarkColorPicker selected={editingColor} onChange={setEditingColor} />
                  <textarea
                    className="min-h-20 w-full resize-y rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
                    value={editingMessage}
                    onChange={(event) => setEditingMessage(event.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={!editingMessage.trim()}
                      onClick={() => {
                        onUpdate(bookmark, editingMessage, editingColor);
                        setEditingId(null);
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="mt-2 whitespace-pre-wrap">{bookmark.message}</p>
                  {bookmark.heading_title && <div className="mt-2 truncate text-xs text-muted-foreground">{bookmark.heading_title}</div>}
                  <div className="mt-3 flex justify-end gap-2">
                    <Button variant="secondary" size="icon" onClick={() => onReveal(bookmark)} title="Reveal file">
                      <FolderOpen className="h-4 w-4" />
                    </Button>
                    <Button variant="secondary" size="icon" onClick={() => onOpenFile(bookmark.path)} title="Open in editor">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => beginEdit(bookmark)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onDelete(bookmark)} title="Delete bookmark">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
