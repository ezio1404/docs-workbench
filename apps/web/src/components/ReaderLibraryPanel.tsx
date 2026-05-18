import { BookOpen, FolderOpen, Pencil, Pin, PinOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { DocumentSummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import { compactCount } from "@/lib/workbench";

export function ReaderLibraryPanel({
  activePath,
  documentsByPath,
  pinnedDocs,
  recentFiles,
  onOpen,
  onOpenFile,
  onPrefetch,
  onReveal,
  onTogglePin,
}: {
  activePath?: string;
  documentsByPath: Record<string, DocumentSummary>;
  pinnedDocs: string[];
  recentFiles: string[];
  onOpen: (path: string) => void;
  onOpenFile: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onReveal: (path: string) => void;
  onTogglePin: (path: string) => void;
}) {
  const availablePinned = pinnedDocs.filter((path) => documentsByPath[path]);
  const pinnedSet = new Set(availablePinned);
  const availableRecent = recentFiles.filter((path) => documentsByPath[path] && !pinnedSet.has(path));
  const totalCount = availablePinned.length + availableRecent.length;

  const renderDocument = (path: string, pinned: boolean) => {
    const document = documentsByPath[path];
    if (!document) return null;
    const active = activePath === path;
    return (
      <div key={path} className={cn("rounded-md border bg-background p-2 text-sm", active && "border-primary/50 bg-accent")}>
        <button
          className="w-full min-w-0 text-left"
          title={path}
          type="button"
          onClick={() => onOpen(path)}
          onFocus={() => onPrefetch?.(path)}
          onMouseEnter={() => onPrefetch?.(path)}
        >
          <div className="truncate font-medium">{document.name}</div>
          <div className="truncate text-xs text-muted-foreground">{path}</div>
        </button>
        <div className="mt-2 flex items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onOpen(path)}
            onFocus={() => onPrefetch?.(path)}
            onMouseEnter={() => onPrefetch?.(path)}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Open
          </Button>
          <Button variant="secondary" size="icon" title="Open in editor" aria-label="Open in editor" onClick={() => onOpenFile(path)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="secondary" size="icon" title="Reveal file" aria-label="Reveal file" onClick={() => onReveal(path)}>
            <FolderOpen className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant={pinned ? "default" : "secondary"}
            size="icon"
            title={pinned ? "Unpin document" : "Pin document"}
            aria-label={pinned ? "Unpin document" : "Pin document"}
            onClick={() => onTogglePin(path)}
          >
            {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <section className="rounded-md border bg-background p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase text-muted-foreground">Library</h2>
            <div className="mt-1 truncate text-xs text-muted-foreground">Pinned and recent reader files</div>
          </div>
          <div className="grid shrink-0 grid-cols-3 overflow-hidden rounded-md border text-center text-[11px]">
            <div className="min-w-12 px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(totalCount)}</div>
              <div className="text-muted-foreground">items</div>
            </div>
            <div className="min-w-12 border-l px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(availablePinned.length)}</div>
              <div className="text-muted-foreground">pins</div>
            </div>
            <div className="min-w-12 border-l px-2 py-1">
              <div className="text-sm font-semibold text-foreground">{compactCount(availableRecent.length)}</div>
              <div className="text-muted-foreground">recent</div>
            </div>
          </div>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Pinned</h2>
        <div className="space-y-2">
          {availablePinned.length > 0 ? (
            availablePinned.map((path) => renderDocument(path, true))
          ) : (
            <p className="rounded-md border border-dashed bg-muted/25 p-3 text-sm text-muted-foreground">No pinned docs for this vault.</p>
          )}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Recent</h2>
        <div className="space-y-2">
          {availableRecent.length > 0 ? (
            availableRecent.map((path) => renderDocument(path, pinnedDocs.includes(path)))
          ) : (
            <p className="rounded-md border border-dashed bg-muted/25 p-3 text-sm text-muted-foreground">Open a document to build recents.</p>
          )}
        </div>
      </section>
    </div>
  );
}
