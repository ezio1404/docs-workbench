import { ChevronLeft, ChevronRight } from "lucide-react";

import type { ReaderPaginationLink, ReaderPaginationState } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function ReaderPagination({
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
