import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CompareBottomPanel, type CompareBottomPanelProps } from "@/components/CompareBottomPanel";
import { ReaderSidePanel, type ReaderSidePanelProps } from "@/components/ReaderSidePanel";
import type { AIChatWorkspace } from "@/features/ai/aiChatTypes";
import type { ScanResult, SearchMatch } from "@/lib/api";
import type { WorkspacePage } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function AppShellRightAside({
  activePage,
  aiIncludedPaths,
  aiWorkspace,
  comparePanelProps,
  onOpenSearchMatch,
  onSearch,
  query,
  readerLayoutFocused,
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
  query: string;
  readerLayoutFocused: boolean;
  readerSidePanelProps: ReaderSidePanelProps;
  scanResult: ScanResult | null;
  searchResults: SearchMatch[];
  searchTotal: number;
}) {
  return (
    <aside className={cn("reader-side-scroll min-h-0 overflow-auto border-l bg-muted/30 p-3", (readerLayoutFocused || activePage === "ask") && "hidden")}>
      {activePage === "reader" ? (
        <ReaderSidePanel {...readerSidePanelProps} />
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
      ) : (
        <AskContextPanel aiIncludedPaths={aiIncludedPaths} aiWorkspace={aiWorkspace} />
      )}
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
