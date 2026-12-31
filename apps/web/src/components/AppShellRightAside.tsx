import { ChevronsLeft, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CompareBottomPanel, type CompareBottomPanelProps } from "@/components/CompareBottomPanel";
import { READER_PANEL_TABS, ReaderSidePanel, type ReaderSidePanelProps } from "@/components/ReaderSidePanel";
import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import type { ScanResult, SearchMatch } from "@/lib/api";
import type { ReaderUrlPanel } from "@/lib/urlState";
import type { WorkspacePage } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function AppShellRightAside({
  activePage,
  aiIncludedPaths,
  aiWorkspace,
  comparePanelProps,
  onOpenSearchMatch,
  onSearch,
  onToggleRightPanel,
  query,
  readerLayoutFocused,
  readerRightPanelOpen,
  readerSidePanelProps,
  scanResult,
  searchResults,
  searchTotal,
}: {
  activePage: WorkspacePage;
  aiIncludedPaths: string[];
  aiWorkspace: AIChatWorkspace;
  comparePanelProps: CompareBottomPanelProps;
  onOpenSearchMatch: (match: SearchMatch) => void;
  onSearch: () => void;
  onToggleRightPanel: () => void;
  query: string;
  readerLayoutFocused: boolean;
  readerRightPanelOpen: boolean;
  readerSidePanelProps: ReaderSidePanelProps;
  scanResult: ScanResult | null;
  searchResults: SearchMatch[];
  searchTotal: number;
}) {
  // Reader collapses its side panel to a thin rail (mirrors the left Sources
  // rail); the expand/tab icons live on the rail so no toolbar toggle is needed.
  // Focus mode and Ask hide the aside entirely.
  if (activePage === "reader" && !readerLayoutFocused && !readerRightPanelOpen) {
    return (
      <CollapsedSidePanelRail
        activeTab={readerSidePanelProps.readerRightPanelTab}
        onExpand={onToggleRightPanel}
        onSelectTab={(tab) => {
          readerSidePanelProps.setReaderRightPanelTab(tab);
          onToggleRightPanel();
        }}
      />
    );
  }
  // Hidden in focus mode and on Ask (ZenNotes-calm default keeps reading clean).
  const hidden = readerLayoutFocused || activePage === "ask" || activePage === "board";
  return (
    <aside className={cn(
        "reader-side-scroll min-h-0 overflow-auto border-l bg-muted/30 p-3",
        activePage === "reader" ? "max-lg:absolute max-lg:inset-0 max-lg:z-30 max-lg:bg-background" : "max-lg:max-h-[35%] max-lg:shrink-0 max-lg:border-l-0 max-lg:border-t",
        hidden && "hidden",
      )}>
      {activePage === "reader" ? (
        <ReaderSidePanel {...readerSidePanelProps} onCollapse={onToggleRightPanel} />
      ) : activePage === "compare" ? (
        <CompareBottomPanel {...comparePanelProps} />
      ) : activePage === "search" ? (
        <SearchSidePanel
          onOpenSearchMatch={onOpenSearchMatch}
          onSearch={onSearch}
          query={query}
          scanResult={scanResult}
          searchResults={searchResults}
          searchTotal={searchTotal}
        />
      ) : activePage === "ask" ? (
        <AskContextPanel aiIncludedPaths={aiIncludedPaths} aiWorkspace={aiWorkspace} />
      ) : null}
    </aside>
  );
}

// Thin collapsed rail mirroring the left Sources rail: an expand button plus the
// panel tab icons. Tapping an icon expands the panel onto that tab.
function CollapsedSidePanelRail({
  activeTab,
  onExpand,
  onSelectTab,
}: {
  activeTab: ReaderUrlPanel;
  onExpand: () => void;
  onSelectTab: (tab: ReaderUrlPanel) => void;
}) {
  return (
    <aside className="reader-side-scroll flex min-h-0 flex-col items-center gap-1 overflow-y-auto border-l bg-muted/30 py-2 max-lg:shrink-0 max-lg:flex-row max-lg:border-t max-lg:px-3 max-lg:py-1 max-lg:border-l-0">
      <button
        aria-label="Show side panel"
        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground"
        title="Show side panel"
        type="button"
        onClick={onExpand}
      >
        <ChevronsLeft className="h-4 w-4" />
      </button>
      <div className="my-1 h-px w-6 bg-border max-lg:mx-1 max-lg:my-0 max-lg:h-6 max-lg:w-px" />
      {READER_PANEL_TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          aria-label={label}
          aria-pressed={activeTab === id}
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground",
            activeTab === id && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
          )}
          title={label}
          type="button"
          onClick={() => onSelectTab(id)}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </aside>
  );
}

function SearchSidePanel({
  onOpenSearchMatch,
  onSearch,
  query,
  scanResult,
  searchResults,
  searchTotal,
}: {
  onOpenSearchMatch: (match: SearchMatch) => void;
  onSearch: () => void;
  query: string;
  scanResult: ScanResult | null;
  searchResults: SearchMatch[];
  searchTotal: number;
}) {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Search</h2>
        <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Results</span>
            <span className="font-semibold">{searchTotal}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">{query || "No query"}</div>
          <Button className="w-full" variant="secondary" disabled={!scanResult || !query.trim()} onClick={onSearch}>
            <Search className="h-4 w-4" />
            Run search
          </Button>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Top Matches</h2>
        <div className="space-y-2">
          {searchResults.slice(0, 5).map((match) => (
            <button
              key={`${match.path}-${match.line}-${match.match_kind}`}
              className="w-full rounded-md border bg-background p-2 text-left text-sm hover:bg-muted"
              type="button"
              onClick={() => onOpenSearchMatch(match)}
            >
              <div className="truncate font-medium">{match.path}</div>
              <div className="text-xs text-muted-foreground">
                {match.match_kind} &middot; line {match.line}
              </div>
            </button>
          ))}
          {searchResults.length === 0 && <p className="text-sm text-muted-foreground">No search results yet.</p>}
        </div>
      </section>
    </div>
  );
}

function AskContextPanel({
  aiIncludedPaths,
  aiWorkspace,
}: {
  aiIncludedPaths: string[];
  aiWorkspace: AIChatWorkspace;
}) {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Ask Context</h2>
        <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
          <div className="rounded-md bg-muted px-2 py-1">{aiWorkspace.mode === "compare" ? "Compare" : "Reader"}</div>
          {aiIncludedPaths.length > 0 ? (
            aiIncludedPaths.map((path) => (
              <div key={path} className="truncate rounded-md border px-2 py-1 text-xs text-muted-foreground">
                {path}
              </div>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No active AI context.</p>
          )}
        </div>
      </section>
    </div>
  );
}
