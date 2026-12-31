import { BookOpen, GitCompare, MessageSquareText, Presentation, Search } from "lucide-react";

import type { WorkspacePage } from "@/lib/workbench";
import { cn } from "@/lib/utils";

const workspacePages = [
  { id: "reader" as const, label: "Reader", icon: BookOpen },
  { id: "compare" as const, label: "Compare", icon: GitCompare },
  { id: "search" as const, label: "Search", icon: Search },
  { id: "ask" as const, label: "Ask", icon: MessageSquareText },
  { id: "board" as const, label: "Board", icon: Presentation },
];

export function WorkspacePageTabs({
  activePage,
  onActivatePage,
  onPrefetchPage,
}: {
  activePage: WorkspacePage;
  onActivatePage: (page: WorkspacePage) => void;
  onPrefetchPage: (page: WorkspacePage) => void;
}) {
  return (
    <div
      className="inline-grid h-9 shrink-0 grid-flow-col auto-cols-fr gap-1 rounded-md border bg-muted/35 p-1 max-sm:order-last max-sm:w-full"
      role="tablist"
      aria-label="Workspace pages"
    >
      {workspacePages.map((page) => {
          const Icon = page.icon;
          const active = activePage === page.id;
          return (
            <button
              key={page.id}
              className={cn(
                "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 text-xs max-sm:px-1 font-medium text-muted-foreground hover:bg-background hover:text-foreground",
                active && "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground",
              )}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => onActivatePage(page.id)}
              onFocus={() => onPrefetchPage(page.id)}
              onMouseEnter={() => onPrefetchPage(page.id)}
            >
              <Icon className="h-4 w-4 shrink-0 max-sm:hidden" />
              <span>{page.label}</span>
            </button>
          );
      })}
    </div>
  );
}
