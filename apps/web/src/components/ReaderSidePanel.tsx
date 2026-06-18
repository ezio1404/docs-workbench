import { Bookmark as BookmarkIcon, ChevronsRight, Library, Link2, ListTree, MessageSquareText } from "lucide-react";
import { lazy, Suspense, type ComponentProps } from "react";

import type { ReaderLibraryPanel as ReaderLibraryPanelComponent } from "@/components/ReaderLibraryPanel";
import { ReaderSectionSummary } from "@/components/ReaderSectionSummary";
import type {
  AnnotationsPanel as AnnotationsPanelComponent,
  BookmarksPanel as BookmarksPanelComponent,
} from "@/components/reader/ReaderMarksPanels";
import type { ConnectionsPanel as ConnectionsPanelComponent } from "@/features/connections/ConnectionsPanel";
import { Outline } from "@/components/reader/ReaderOutline";
import type { Heading } from "@/lib/api";
import type { ReaderUrlPanel } from "@/lib/urlState";
import { compactCount } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export type ReaderSidePanelProps = {
  activeHeading: Heading | null;
  annotationError: string;
  annotationsPanelProps: ComponentProps<typeof AnnotationsPanelComponent>;
  bookmarkError: string;
  bookmarksPanelProps: ComponentProps<typeof BookmarksPanelComponent>;
  connectionsPanelProps: ComponentProps<typeof ConnectionsPanelComponent>;
  libraryPanelProps: ComponentProps<typeof ReaderLibraryPanelComponent>;
  // When set, render a collapse control in the panel header (reader only); the
  // collapsed state shows the thin rail in AppShellRightAside.
  onCollapse?: () => void;
  outlineProps: ComponentProps<typeof Outline>;
  readerLibraryCount: number;
  readerRightPanelTab: ReaderUrlPanel;
  setReaderRightPanelTab: (panel: ReaderUrlPanel) => void;
};

// Shared tab metadata so the full panel header and the collapsed rail
// (AppShellRightAside) render the same icon + label set in the same order.
export const READER_PANEL_TABS: { id: ReaderUrlPanel; label: string; icon: typeof ListTree; countLabel: string }[] = [
  { id: "outline", label: "Outline", icon: ListTree, countLabel: "headings" },
  { id: "annotations", label: "Annotations", icon: MessageSquareText, countLabel: "annotations" },
  { id: "bookmarks", label: "Bookmarks", icon: BookmarkIcon, countLabel: "bookmarks" },
  { id: "library", label: "Library", icon: Library, countLabel: "library items" },
  { id: "connections", label: "Connections", icon: Link2, countLabel: "connections" },
];

const AnnotationsPanel = lazy(() =>
  import("@/components/reader/ReaderMarksPanels").then((module) => ({
    default: module.AnnotationsPanel,
  })),
);
const BookmarksPanel = lazy(() =>
  import("@/components/reader/ReaderMarksPanels").then((module) => ({
    default: module.BookmarksPanel,
  })),
);
const ReaderLibraryPanel = lazy(() =>
  import("@/components/ReaderLibraryPanel").then((module) => ({
    default: module.ReaderLibraryPanel,
  })),
);
const ConnectionsPanel = lazy(() =>
  import("@/features/connections/ConnectionsPanel").then((module) => ({
    default: module.ConnectionsPanel,
  })),
);

export function ReaderSidePanel({
  activeHeading,
  annotationError,
  annotationsPanelProps,
  bookmarkError,
  bookmarksPanelProps,
  connectionsPanelProps,
  libraryPanelProps,
  onCollapse,
  outlineProps,
  readerLibraryCount,
  readerRightPanelTab,
  setReaderRightPanelTab,
}: ReaderSidePanelProps) {
  const counts: Record<ReaderUrlPanel, number> = {
    outline: outlineProps.document?.headings.length || 0,
    annotations: annotationsPanelProps.annotations.length,
    bookmarks: bookmarksPanelProps.bookmarks.length,
    library: readerLibraryCount,
    connections: 0,
  };

  return (
    <>
      <div className="sticky top-0 z-20 mb-3 space-y-2 bg-muted/30 pb-2 backdrop-blur">
        {onCollapse && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-muted-foreground">Panel</span>
            <button
              aria-label="Collapse side panel"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
              title="Collapse side panel"
              type="button"
              onClick={onCollapse}
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-1 rounded-md border bg-background/95 p-1 shadow-sm" role="tablist" aria-label="Reader side panel">
          {READER_PANEL_TABS.map((tab) => {
            const active = readerRightPanelTab === tab.id;
            const count = counts[tab.id];
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                aria-label={`${tab.label}${count > 0 ? `, ${count} ${tab.countLabel}` : ""}`}
                className={cn(
                  "relative flex h-9 min-w-0 items-center justify-center gap-1.5 rounded px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground",
                  active && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                )}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setReaderRightPanelTab(tab.id)}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 truncate">{tab.label}</span>
                {count > 0 && (
                  <span
                    className={cn(
                      "absolute right-0.5 top-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4",
                      active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                    aria-hidden="true"
                  >
                    {compactCount(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <ReaderSectionSummary activeHeading={activeHeading} document={outlineProps.document} />
      </div>
      {readerRightPanelTab === "outline" ? (
        <Outline {...outlineProps} />
      ) : readerRightPanelTab === "annotations" ? (
        <>
          {annotationError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {annotationError}
            </div>
          )}
          <Suspense fallback={<ReaderPanelFallback label="Loading annotations..." />}>
            <AnnotationsPanel {...annotationsPanelProps} />
          </Suspense>
        </>
      ) : readerRightPanelTab === "bookmarks" ? (
        <>
          {bookmarkError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {bookmarkError}
            </div>
          )}
          <Suspense fallback={<ReaderPanelFallback label="Loading bookmarks..." />}>
            <BookmarksPanel {...bookmarksPanelProps} />
          </Suspense>
        </>
      ) : readerRightPanelTab === "connections" ? (
        <Suspense fallback={<ReaderPanelFallback label="Loading connections..." />}>
          <ConnectionsPanel {...connectionsPanelProps} />
        </Suspense>
      ) : (
        <Suspense fallback={<ReaderPanelFallback label="Loading library..." />}>
          <ReaderLibraryPanel {...libraryPanelProps} />
        </Suspense>
      )}
    </>
  );
}

function ReaderPanelFallback({ label }: { label: string }) {
  return <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">{label}</div>;
}
