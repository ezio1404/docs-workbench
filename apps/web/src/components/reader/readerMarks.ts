import type { MouseEvent as ReactMouseEvent } from "react";

import type { Annotation, Bookmark, Heading } from "@/lib/api";
import { headingKey } from "@/lib/markdown/shared";
import { cn } from "@/lib/utils";
import { pageHasSelection } from "@/components/reader/pageSelection";

const ANNOTATION_CONTEXT_CHARS = 72;
const TEXT_FINGERPRINT_SAMPLE_COUNT = 32;

export type BookmarkColor = "yellow" | "green" | "blue" | "pink" | "purple";
export const BOOKMARK_COLORS: BookmarkColor[] = ["yellow", "green", "blue", "pink", "purple"];

type ReaderHighlight = {
  id: string;
  kind: "annotation" | "bookmark" | "search" | "selection";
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

export type ReaderSearchHighlight = ReaderSelection & {
  id: string;
  path: string;
  query: string;
  line: number;
  matchKind: string;
  highlightIndex: number;
};

export type ReaderMarkSaveResult = { ok: true } | { ok: false; error: string };
export type ReaderSelectionMenuMode = "choose" | "annotation" | "bookmark";

export type ReaderSelectionMenuState = {
  selection: ReaderSelection;
  x: number;
  y: number;
  mode: ReaderSelectionMenuMode;
  comment: string;
  message: string;
  color: BookmarkColor;
  error: string;
};

export type ReaderHighlightMenuState = {
  kind: "annotation" | "bookmark";
  id: string;
  x: number;
  y: number;
};

export function compactCount(value: number) {
  return value > 99 ? "99+" : String(value);
}

export function compactAnnotationText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function nodeTextLength(node: Node) {
  return node.textContent?.length || 0;
}

function containsSelectionNode(root: HTMLElement, node: Node) {
  return root === node || root.contains(node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode);
}

export function hasSelectionInRoot(root: HTMLElement) {
  if (!pageHasSelection()) return false;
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

export function captureSelection(root: HTMLElement, headings: Heading[]): ReaderSelection | null {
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

export function bookmarkSwatchClass(color: string | undefined) {
  if (color === "green") return "bg-emerald-300";
  if (color === "blue") return "bg-sky-300";
  if (color === "pink") return "bg-rose-300";
  if (color === "purple") return "bg-violet-300";
  return "bg-amber-300";
}

export function bookmarkCardActiveClass(color: string | undefined) {
  if (color === "green") return "border-emerald-300/80 bg-emerald-50/70 ring-1 ring-emerald-200/80";
  if (color === "blue") return "border-sky-300/80 bg-sky-50/70 ring-1 ring-sky-200/80";
  if (color === "pink") return "border-rose-300/80 bg-rose-50/70 ring-1 ring-rose-200/80";
  if (color === "purple") return "border-violet-300/80 bg-violet-50/70 ring-1 ring-violet-200/80";
  return "border-amber-300/80 bg-amber-50/70 ring-1 ring-amber-200/80";
}

export function contextMenuPosition(event: ReactMouseEvent<HTMLElement>) {
  const width = 360;
  const height = 340;
  const left = Math.max(12, Math.min(event.clientX, window.innerWidth - width - 12));
  const top = Math.max(12, Math.min(event.clientY, window.innerHeight - height - 12));
  return { x: left, y: top };
}

export function restoreNativeSelection(getRoot: () => HTMLElement | null, readerSelection: ReaderSelection) {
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
  if (highlight.kind !== "search" && start >= 0 && end > start && end <= content.length && content.slice(start, end) === selectedText) {
    return trimTextRange(content, start, end);
  }
  if (!selectedText) return null;

  let best: { start: number; end: number; score: number } | null = null;
  const contentSearch = highlight.kind === "search" ? content.toLocaleLowerCase() : content;
  const selectedSearch = highlight.kind === "search" ? selectedText.toLocaleLowerCase() : selectedText;
  let index = contentSearch.indexOf(selectedSearch);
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
    index = contentSearch.indexOf(selectedSearch, index + Math.max(1, selectedText.length));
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
    highlight.kind === "search" && "reader-highlight-search",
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
  element.tabIndex = highlight.kind === "selection" || highlight.kind === "search" ? -1 : 0;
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

function searchHighlight(highlight: ReaderSearchHighlight): ReaderHighlight {
  return {
    id: highlight.id,
    kind: "search",
    label: `Search match: ${highlight.selected_text}`,
    active: true,
    selected_text: highlight.selected_text,
    start_offset: highlight.start_offset,
    end_offset: highlight.end_offset,
    prefix: highlight.prefix,
    suffix: highlight.suffix,
  };
}

export function textFingerprint(value: string) {
  if (!value) return "0:0";
  const step = Math.max(1, Math.floor(value.length / TEXT_FINGERPRINT_SAMPLE_COUNT));
  let hash = 0;
  for (let index = 0; index < value.length; index += step) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return `${value.length}:${hash}`;
}

export function highlightSignaturePart(highlight: ReaderHighlight) {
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

export function readerHighlights(
  annotations: Annotation[],
  bookmarks: Bookmark[],
  activeAnnotationId: string | null,
  activeBookmarkId: string | null,
  activeSelection: ReaderSelection | null = null,
  activeSearchHighlight: ReaderSearchHighlight | null = null,
) {
  return [
    ...annotations.map((annotation) => annotationHighlight(annotation, activeAnnotationId)),
    ...bookmarks.map((bookmark) => bookmarkHighlight(bookmark, activeBookmarkId)),
    ...(activeSearchHighlight ? [searchHighlight(activeSearchHighlight)] : []),
    ...(activeSelection ? [selectionHighlight(activeSelection)] : []),
  ];
}

export function hasPaintedHighlightIds(root: HTMLElement, ids: Set<string>) {
  if (ids.size === 0) return true;
  const paintedIds = new Set(
    Array.from(root.querySelectorAll<HTMLElement>("mark[data-reader-highlight-id]"))
      .map((mark) => mark.dataset.readerHighlightId || "")
      .filter(Boolean),
  );
  return Array.from(ids).every((id) => paintedIds.has(id));
}

export function applyReaderHighlights(
  root: HTMLElement,
  annotations: Annotation[],
  bookmarks: Bookmark[],
  activeAnnotationId: string | null,
  activeBookmarkId: string | null,
  activeSelection: ReaderSelection | null = null,
  activeSearchHighlight: ReaderSearchHighlight | null = null,
) {
  const highlights = readerHighlights(annotations, bookmarks, activeAnnotationId, activeBookmarkId, activeSelection, activeSearchHighlight);
  if (highlights.length === 0) {
    if (root.querySelector("[data-reader-highlight-layer], mark[data-reader-highlight-id]")) clearReaderHighlights(root);
    return new Set<string>();
  }
  clearReaderHighlights(root);
  const content = root.textContent || "";
  const paintedIds = new Set<string>();
  highlights
    .sort((a, b) => b.start_offset - a.start_offset)
    .forEach((highlight) => {
      const range = resolveHighlightRange(content, highlight);
      if (range && drawTextRange(root, content, highlight, range.start, range.end)) {
        paintedIds.add(highlight.id);
      }
    });
  return paintedIds;
}
