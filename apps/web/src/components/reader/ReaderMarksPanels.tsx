import { Bookmark as BookmarkIcon, Check, FolderOpen, MessageSquareText, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/EmptyState";
import { BookmarkColorPicker } from "@/components/reader/ReaderMenus";
import {
  bookmarkCardActiveClass,
  bookmarkSwatchClass,
  compactAnnotationText,
  compactCount,
  type BookmarkColor,
  type ReaderSelection,
} from "@/components/reader/readerMarks";
import { Button } from "@/components/ui/button";
import type { Annotation, Bookmark, ReadResult } from "@/lib/api";
import { isViewOnlyDocument } from "@/lib/workbench";
import { cn } from "@/lib/utils";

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
              {isSaving ? "Saving…" : "Save"}
            </Button>
          </div>
        </section>
      )}

      <section className="space-y-2">
        {annotations.length === 0 && !pendingMatchesDocument && (
          <EmptyState
            icon={MessageSquareText}
            title="No comments yet"
            hint="Select text in the reader, then right-click to add a comment."
          />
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
              {isSaving ? "Saving…" : "Save"}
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
                        onUpdate(bookmark, editingMessage.trim(), editingColor);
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
