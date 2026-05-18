import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import type { RefObject } from "react";

import type { DocumentSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ReaderTabs({
  activePath,
  focusMode = false,
  onClose,
  onCloseAll,
  onOpen,
  onPrefetch,
  onToggleFocusMode,
  tabs,
  tabsRef,
}: {
  activePath?: string;
  focusMode?: boolean;
  onClose: (path: string) => void;
  onCloseAll: () => void;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  onToggleFocusMode?: () => void;
  tabs: DocumentSummary[];
  tabsRef: RefObject<HTMLDivElement | null>;
}) {
  if (tabs.length === 0) return null;

  const scrollTabs = (direction: "left" | "right") => {
    const element = tabsRef.current;
    if (!element) return;
    const distance = Math.max(180, Math.floor(element.clientWidth * 0.72));
    element.scrollBy({ left: direction === "left" ? -distance : distance, behavior: "smooth" });
  };

  return (
    <section className="sticky top-0 z-10 -mx-4 border-b bg-background px-4 text-foreground shadow-sm">
      <div className="flex h-9 min-w-0 items-center gap-1.5 bg-background">
        <div className="flex h-7 shrink-0 items-center rounded-md border bg-background px-2 text-[11px] font-semibold text-muted-foreground">
          Open {tabs.length}
        </div>
        <button
          aria-label="Scroll open documents left"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Scroll open documents left"
          type="button"
          onClick={() => scrollTabs("left")}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <div
          ref={tabsRef}
          className="reader-tab-strip flex h-8 min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain py-0.5"
          role="tablist"
          aria-label="Open documents"
        >
          {tabs.map((tab) => {
            const active = tab.path === activePath;
            return (
              <div
                key={tab.path}
                className={cn(
                  "flex h-7 max-w-[180px] shrink-0 items-center overflow-hidden rounded-md border bg-background text-xs",
                  active
                    ? "border-primary text-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                data-reader-tab-active={active ? "true" : undefined}
              >
                <button
                  className="flex h-full min-w-[88px] max-w-[150px] items-center px-2 text-left"
                  title={tab.path}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => onOpen(tab.path)}
                  onFocus={() => onPrefetch?.(tab.path)}
                  onMouseEnter={() => onPrefetch?.(tab.path)}
                >
                  <span className="truncate">{tab.name}</span>
                </button>
                <button
                  aria-label={`Close ${tab.name}`}
                  className="flex h-full w-6 shrink-0 items-center justify-center border-l text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Close tab"
                  type="button"
                  onClick={() => onClose(tab.path)}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
        <button
          aria-label="Scroll open documents right"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Scroll open documents right"
          type="button"
          onClick={() => scrollTabs("right")}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        {onToggleFocusMode && (
          <button
            aria-label="Toggle reader focus mode"
            aria-pressed={focusMode}
            className={cn(
              "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              focusMode && "border-primary bg-primary/10 text-foreground",
            )}
            title="Focus mode"
            type="button"
            onClick={onToggleFocusMode}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          aria-label={`Close all ${tabs.length} open documents`}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border bg-background px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Close all tabs"
          type="button"
          onClick={onCloseAll}
        >
          <X className="h-3.5 w-3.5" />
          Close all
        </button>
      </div>
    </section>
  );
}
