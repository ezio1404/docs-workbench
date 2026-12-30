import { ArrowLeftToLine, ArrowRightToLine, ChevronLeft, ChevronRight, X, XCircle } from "lucide-react";
import { memo, useEffect, useState, type RefObject } from "react";

import type { DocumentSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

type TabMenuState = { x: number; y: number; path: string; index: number };

// Memoized: the shell re-renders several times per file switch (pending,
// loaded, heading), but the tab strip only changes when tabs or the active tab do.
export const ReaderTabs = memo(function ReaderTabs({
  activePath,
  focusMode = false,
  onClose,
  onCloseAll,
  onCloseToRight,
  onCloseToLeft,
  onCloseOthers,
  onOpen,
  onPin,
  onPrefetch,
  previewPath,
  tabs,
  tabsRef,
}: {
  activePath?: string;
  focusMode?: boolean;
  onClose: (path: string) => void;
  onCloseAll: () => void;
  onCloseToRight: (path: string) => void;
  onCloseToLeft: (path: string) => void;
  onCloseOthers: (path: string) => void;
  onOpen: (path: string) => void;
  // Promote a provisional preview tab to a permanent one (double-click).
  onPin?: (path: string) => void;
  onPrefetch?: (path: string) => void;
  // Path of the provisional preview tab, rendered italic to signal it is
  // transient and will be replaced by the next single-click navigation.
  previewPath?: string;
  tabs: DocumentSummary[];
  tabsRef: RefObject<HTMLDivElement | null>;
}) {
  const [menu, setMenu] = useState<TabMenuState | null>(null);
  // Only show the scroll chevrons when the strip actually overflows, so the
  // common (few tabs, rails collapsed) case stays uncluttered.
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = tabsRef.current;
    if (!el) return undefined;
    const check = () => setOverflowing(el.scrollWidth > el.clientWidth + 1);
    // No direct call: a ResizeObserver reports once when it starts observing,
    // inside the browser's own layout step. Calling check() here forced a
    // synchronous layout on every document switch.
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabs, tabsRef]);

  // Dismiss the tab context menu on any outside pointer press or Escape.
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  if (tabs.length === 0) return null;
  // Focus/zen mode hides the whole tab strip; the minimal mode switch + exit
  // control live in the reader header instead.
  if (focusMode) return null;

  const scrollTabs = (direction: "left" | "right") => {
    const element = tabsRef.current;
    if (!element) return;
    const distance = Math.max(180, Math.floor(element.clientWidth * 0.72));
    element.scrollBy({ left: direction === "left" ? -distance : distance, behavior: "smooth" });
  };

  const runMenuAction = (action: () => void) => {
    setMenu(null);
    action();
  };

  const menuItems = menu
    ? [
        { label: "Close", Icon: X, disabled: false, run: () => onClose(menu.path) },
        { label: "Close others", Icon: XCircle, disabled: tabs.length <= 1, run: () => onCloseOthers(menu.path) },
        {
          label: "Close to the right",
          Icon: ArrowRightToLine,
          disabled: menu.index >= tabs.length - 1,
          run: () => onCloseToRight(menu.path),
        },
        {
          label: "Close to the left",
          Icon: ArrowLeftToLine,
          disabled: menu.index <= 0,
          run: () => onCloseToLeft(menu.path),
        },
      ]
    : [];

  return (
    <section className="z-10 -mx-4 -mt-px shrink-0 border-b bg-background px-4 text-foreground">
      <div className="flex h-9 min-w-0 items-center gap-1.5 bg-background">
        <div className="flex h-7 shrink-0 items-center rounded-md border bg-background px-2 text-[11px] font-semibold text-muted-foreground">
          Open {tabs.length}
        </div>
        {overflowing && (
          <button
            aria-label="Scroll open documents left"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Scroll open documents left"
            type="button"
            onClick={() => scrollTabs("left")}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
        )}
        <div
          ref={tabsRef}
          className={cn(
            "reader-tab-strip flex h-9 min-w-0 items-end gap-0.5 overflow-x-auto overscroll-x-contain",
            // Grow to fill (pinning controls right) only when overflowing; otherwise
            // stay content-width so controls cluster next to the tabs, no dead gap.
            overflowing && "flex-1",
          )}
          role="tablist"
          aria-label="Open documents"
        >
          {tabs.map((tab, index) => (
            <ReaderTab
              key={tab.path}
              active={tab.path === activePath}
              index={index}
              preview={tab.path === previewPath}
              tab={tab}
              onClose={onClose}
              onMenu={setMenu}
              onOpen={onOpen}
              onPin={onPin}
              onPrefetch={onPrefetch}
            />
          ))}
        </div>
        {overflowing && (
          <button
            aria-label="Scroll open documents right"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Scroll open documents right"
            type="button"
            onClick={() => scrollTabs("right")}
          >
            <ChevronRight className="h-3.5 w-3.5" />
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
      {menu && (
        <div
          aria-label="Tab actions"
          className="fixed z-50 min-w-[200px] overflow-hidden rounded-md border bg-background py-1 text-sm text-foreground shadow-lg"
          role="menu"
          style={{ top: menu.y, left: menu.x }}
          // Keep the dismiss listener from firing before the click resolves.
          onPointerDown={(event) => event.stopPropagation()}
        >
          {menuItems.map((item) => (
            <button
              key={item.label}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-muted disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
              disabled={item.disabled}
              role="menuitem"
              type="button"
              onClick={() => runMenuAction(item.run)}
            >
              <item.Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
            </button>
          ))}
          <div className="my-1 border-t" />
          <button
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-muted"
            role="menuitem"
            type="button"
            onClick={() => runMenuAction(onCloseAll)}
          >
            <X className="h-4 w-4 shrink-0" />
            <span className="flex-1">Close all</span>
          </button>
        </div>
      )}
    </section>
  );
});

// One tab, memoized: a file switch swaps the preview tab and moves the active
// flag, so only those tabs re-render instead of the whole strip.
const ReaderTab = memo(function ReaderTab({
  active,
  index,
  onClose,
  onMenu,
  onOpen,
  onPin,
  onPrefetch,
  preview,
  tab,
}: {
  active: boolean;
  index: number;
  onClose: (path: string) => void;
  onMenu: (menu: TabMenuState) => void;
  onOpen: (path: string) => void;
  onPin?: (path: string) => void;
  onPrefetch?: (path: string) => void;
  preview: boolean;
  tab: DocumentSummary;
}) {
  return (
    <div
      className={cn(
        "relative flex max-w-[200px] shrink-0 items-center overflow-hidden rounded-t-md border border-b-0 text-xs",
        active
          ? "z-10 -mb-px h-8 bg-background text-foreground shadow-[0_-1px_3px_rgba(0,0,0,0.06)]"
          : "h-7 bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
      data-reader-tab-active={active ? "true" : undefined}
      data-reader-tab-preview={preview ? "true" : undefined}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu({ x: event.clientX, y: event.clientY, path: tab.path, index });
      }}
    >
      <button
        className="flex h-full min-w-[88px] max-w-[150px] items-center px-2 text-left"
        title={preview ? `${tab.path} (preview — double-click to keep open)` : tab.path}
        role="tab"
        aria-selected={active}
        type="button"
        onClick={() => onOpen(tab.path)}
        onDoubleClick={() => onPin?.(tab.path)}
        onFocus={() => onPrefetch?.(tab.path)}
        onMouseEnter={() => onPrefetch?.(tab.path)}
      >
        <span className={cn("truncate", preview && "italic")}>{tab.name}</span>
      </button>
      <button
        aria-label={`Close ${tab.name}`}
        className="flex h-full w-6 shrink-0 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
        title="Close tab"
        type="button"
        onClick={() => onClose(tab.path)}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});
