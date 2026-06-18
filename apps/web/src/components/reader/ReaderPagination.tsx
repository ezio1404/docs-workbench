import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";

import type { ReaderPaginationLink, ReaderPaginationState } from "@/lib/workbench";
import { cn } from "@/lib/utils";

type PaginationCallbacks = {
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
};

function sourceLabel(source: ReaderPaginationLink["source"]) {
  return source === "frontmatter" ? "Linked in frontmatter" : "In document order";
}

function PaginationLink({
  link,
  onOpen,
  onPrefetch,
}: PaginationCallbacks & { link: ReaderPaginationLink }) {
  const isPrevious = link.direction === "previous";
  const directionLabel = isPrevious ? "Previous" : "Next";
  const Chevron = isPrevious ? ChevronLeft : ChevronRight;

  // Borderless text link: a chevron, a small direction label, then the title.
  // No card/box — it sits quietly under the straight footer rule.
  return (
    <button
      className={cn(
        "group flex w-full items-center gap-1.5 py-1 text-sm text-muted-foreground transition-colors hover:text-primary",
        isPrevious ? "justify-start text-left" : "justify-end text-right",
      )}
      title={sourceLabel(link.source)}
      type="button"
      onClick={() => onOpen(link.path)}
      onFocus={() => onPrefetch?.(link.path)}
      onMouseEnter={() => onPrefetch?.(link.path)}
    >
      {isPrevious && <Chevron className="h-4 w-4 shrink-0 opacity-50 transition-opacity group-hover:opacity-100" />}
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide opacity-60">{directionLabel}</span>
      <span className="min-w-0 truncate font-medium text-foreground/80 group-hover:text-primary">{link.label}</span>
      {!isPrevious && <Chevron className="h-4 w-4 shrink-0 opacity-50 transition-opacity group-hover:opacity-100" />}
    </button>
  );
}

function PaginationProgress({ current, total }: { current: number; total: number }) {
  const percent = Math.round((current / total) * 100);
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-2">
      <span className="text-xs tabular-nums text-muted-foreground">
        <span className="font-semibold text-foreground">{current}</span> / {total}
      </span>
      <div
        className="h-0.5 w-full min-w-[64px] max-w-[140px] overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Reading position"
        aria-valuenow={current}
        aria-valuemin={1}
        aria-valuemax={total}
      >
        <div
          className="h-full rounded-full bg-primary/70 transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function ReaderPagination({
  pagination,
  onOpen,
  onPrefetch,
}: PaginationCallbacks & { pagination: ReaderPaginationState }) {
  const hasLinks = Boolean(pagination.previous || pagination.next);
  if (!hasLinks && pagination.warnings.length === 0) return null;

  return (
    <nav className="space-y-2" aria-label="Reader pagination">
      {hasLinks && (
        <div className="grid items-stretch gap-2 sm:grid-cols-[1fr_auto_1fr]">
          {pagination.previous ? (
            <div className="sm:order-1">
              <PaginationLink link={pagination.previous} onOpen={onOpen} onPrefetch={onPrefetch} />
            </div>
          ) : (
            <div className="hidden sm:order-1 sm:block" />
          )}
          {pagination.position ? (
            <div className="order-first sm:order-2">
              <PaginationProgress current={pagination.position.current} total={pagination.position.total} />
            </div>
          ) : (
            <div className="hidden sm:order-2 sm:block" />
          )}
          {pagination.next ? (
            <div className="sm:order-3">
              <PaginationLink link={pagination.next} onOpen={onOpen} onPrefetch={onPrefetch} />
            </div>
          ) : (
            <div className="hidden sm:order-3 sm:block" />
          )}
        </div>
      )}
      {pagination.warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-warning/60 bg-warning px-3 py-2 text-xs text-warning-foreground">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{pagination.warnings.join(" ")}</span>
        </div>
      )}
    </nav>
  );
}

// Edge-anchored prev/next affordances so a long document can be advanced
// without scrolling to the footer bar. Subtle by default; revealed on reader
// hover and fully opaque on direct hover/focus. Desktop only — on narrow
// screens these would overlap the body text.
export function ReaderEdgeNav({
  pagination,
  onOpen,
  onPrefetch,
}: PaginationCallbacks & { pagination: ReaderPaginationState }) {
  const { previous, next } = pagination;
  if (!previous && !next) return null;

  const edgeButton = (link: ReaderPaginationLink, side: "left" | "right") => {
    const Chevron = side === "left" ? ChevronLeft : ChevronRight;
    return (
      <button
        key={side}
        type="button"
        aria-label={`${side === "left" ? "Previous" : "Next"} document: ${link.label}`}
        title={link.label}
        className={cn(
          "absolute top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border bg-background/85 text-muted-foreground shadow-sm backdrop-blur lg:flex",
          "opacity-0 transition-opacity duration-200 group-hover/reader:opacity-60 hover:bg-accent hover:text-primary hover:!opacity-100 focus-visible:opacity-100 motion-reduce:transition-none",
          side === "left" ? "left-1" : "right-1",
        )}
        onClick={() => onOpen(link.path)}
        onFocus={() => onPrefetch?.(link.path)}
        onMouseEnter={() => onPrefetch?.(link.path)}
      >
        <Chevron className="h-5 w-5" />
      </button>
    );
  };

  return (
    <>
      {previous && edgeButton(previous, "left")}
      {next && edgeButton(next, "right")}
    </>
  );
}
