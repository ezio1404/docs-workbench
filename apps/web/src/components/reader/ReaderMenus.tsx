import { Bookmark as BookmarkIcon, Bot, Check, LayoutDashboard, MessageSquareText, Search, X } from "lucide-react";
import type { RefObject } from "react";

import { Button } from "@/components/ui/button";
import { useSendToBoard } from "@/features/board/citation";
import type { Annotation, Bookmark } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  BOOKMARK_COLORS,
  bookmarkSwatchClass,
  compactAnnotationText,
  type BookmarkColor,
  type ReaderHighlightMenuState,
  type ReaderSelection,
  type ReaderSelectionMenuState,
} from "@/components/reader/readerMarks";

export function BookmarkColorPicker({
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

export function ReaderSelectionContextMenu({
  documentPath,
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
  documentPath: string; // "Board" sends the selection as a passage card of this document
  isAnnotationSaving: boolean;
  isBookmarkSaving: boolean;
  menu: ReaderSelectionMenuState;
  menuRef: RefObject<HTMLDivElement | null>;
  // Optional: Compare study-desk panes omit Ask/Search (no cross-route target),
  // so the button hides rather than sitting dead.
  onAsk?: (selection: ReaderSelection) => void;
  onClose: () => void;
  onSaveAnnotation: () => void;
  onSaveBookmark: () => void;
  onSearch?: (selection: ReaderSelection) => void;
  onUpdate: (next: Partial<ReaderSelectionMenuState>) => void;
}) {
  const sendToBoard = useSendToBoard();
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
          {onSearch && (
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
          )}
          {onAsk && (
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
          )}
          {documentPath && (
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              title="Send to Board"
              aria-label="Send selected text to Board"
              onClick={() => {
                const { selected_text, heading_title, heading_slug } = menu.selection;
                onClose();
                sendToBoard({ citations: [{ kind: "passage", path: documentPath, heading: heading_title, heading_slug, quote: selected_text.trim(), origin: "reader" }] });
              }}
            >
              <LayoutDashboard className="h-4 w-4" />
              Board
            </Button>
          )}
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
              {isAnnotationSaving ? "Saving…" : "Comment"}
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
              {isBookmarkSaving ? "Saving…" : "Bookmark"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReaderHighlightContextMenu({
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
