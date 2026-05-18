import { ExternalLink, FileText, Folder, FolderOpen, Pencil, Search, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DocumentSummary, SearchMatch } from "@/lib/api";
import { type CurrentSubject, rendererLabel } from "@/lib/workbench";
import { cn } from "@/lib/utils";

type SearchWorkspaceProps = {
  disabled: boolean;
  documents: DocumentSummary[];
  isSearching: boolean;
  query: string;
  results: SearchMatch[];
  scopeSubject: CurrentSubject | null;
  onClearScope: () => void;
  onOpenMatch: (match: SearchMatch) => void;
  onOpenFile: (path: string) => void;
  onQueryChange: (query: string) => void;
  onRevealDocument: (path: string) => void;
  onSearch: () => void;
};

function highlightedSnippet(match: SearchMatch) {
  const snippet = match.snippet || match.text;
  if (!match.highlights.length) return snippet;

  const parts: ReactNode[] = [];
  let cursor = 0;
  match.highlights.forEach((highlight, index) => {
    const start = Math.max(0, Math.min(snippet.length, highlight.start));
    const end = Math.max(start, Math.min(snippet.length, highlight.end));
    if (start > cursor) parts.push(<span key={`text-${index}`}>{snippet.slice(cursor, start)}</span>);
    if (end > start) {
      parts.push(
        <mark key={`hit-${index}`} className="rounded bg-yellow-200 px-0.5 text-yellow-950 dark:bg-yellow-500/35 dark:text-yellow-100">
          {snippet.slice(start, end)}
        </mark>,
      );
    }
    cursor = end;
  });
  if (cursor < snippet.length) parts.push(<span key="text-end">{snippet.slice(cursor)}</span>);
  return parts;
}

function matchKindLabel(kind: string) {
  if (kind === "title") return "Title";
  if (kind === "heading") return "Heading";
  return "Body";
}

export function SearchWorkspace({
  disabled,
  documents,
  isSearching,
  query,
  results,
  scopeSubject,
  onClearScope,
  onOpenMatch,
  onOpenFile,
  onQueryChange,
  onRevealDocument,
  onSearch,
}: SearchWorkspaceProps) {
  const [sourceFilter, setSourceFilter] = useState("all");
  const [extensionFilter, setExtensionFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");

  const sourceOptions = useMemo(() => ["all", ...Array.from(new Set(documents.map((document) => document.source))).sort()], [documents]);
  const extensionOptions = useMemo(
    () => ["all", ...Array.from(new Set(documents.map((document) => document.extension))).sort()],
    [documents],
  );
  const kindOptions = useMemo(() => ["all", ...Array.from(new Set(results.map((result) => result.match_kind))).sort()], [results]);
  const documentsByPath = useMemo(() => Object.fromEntries(documents.map((document) => [document.path, document])), [documents]);

  const filteredResults = results.filter((result) => {
    const document = documentsByPath[result.path];
    if (scopeSubject && result.path !== scopeSubject.path) return false;
    if (sourceFilter !== "all" && result.source !== sourceFilter) return false;
    if (extensionFilter !== "all" && document?.extension !== extensionFilter) return false;
    if (kindFilter !== "all" && result.match_kind !== kindFilter) return false;
    return true;
  });

  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">Search</h1>
          <p className="truncate text-sm text-muted-foreground">
            {results.length > 0 ? `${filteredResults.length} of ${results.length} ranked matches` : "Search text-capable documents in this vault."}
          </p>
        </div>
        <div className="flex min-w-[280px] flex-1 items-center gap-2 sm:max-w-xl">
          <Input
            className="min-w-0"
            placeholder="Search loaded docs"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSearch();
            }}
          />
          <Button disabled={disabled || !query.trim() || isSearching} onClick={onSearch}>
            <Search className={cn("h-4 w-4", isSearching && "animate-pulse")} />
            Search
          </Button>
        </div>
      </div>

      {scopeSubject && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/35 p-2 text-xs text-muted-foreground">
          <span className="font-semibold uppercase">Scope</span>
          <span className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 font-medium text-foreground">
            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">{scopeSubject.name}</span>
          </span>
          <span className="inline-flex max-w-[260px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1">
            <Folder className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {scopeSubject.source === "." ? "root" : scopeSubject.source}
              {scopeSubject.folder && scopeSubject.folder !== "." ? ` / ${scopeSubject.folder}` : ""}
            </span>
          </span>
          <Button variant="ghost" size="sm" onClick={onClearScope}>
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-md border bg-background p-2">
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
          {sourceOptions.map((source) => (
            <option key={source} value={source}>
              {source === "all" ? "All sources" : source === "." ? "root" : source}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={extensionFilter}
          onChange={(event) => setExtensionFilter(event.target.value)}
        >
          {extensionOptions.map((extension) => (
            <option key={extension} value={extension}>
              {extension === "all" ? "All file types" : extension}
            </option>
          ))}
        </select>
        <select className="h-9 rounded-md border bg-background px-3 text-sm" value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
          {kindOptions.map((kind) => (
            <option key={kind} value={kind}>
              {kind === "all" ? "All match kinds" : matchKindLabel(kind)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        {filteredResults.map((match) => {
          const document = documentsByPath[match.path];
          return (
            <article key={`${match.path}-${match.line}-${match.match_kind}-${match.score}`} className="rounded-md border bg-background p-3">
              <div className="flex items-start justify-between gap-3">
                <button className="min-w-0 flex-1 text-left" type="button" onClick={() => onOpenMatch(match)}>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{match.path}</span>
                    <span className="rounded-full border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {matchKindLabel(match.match_kind)}
                    </span>
                    <span className="rounded-full border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      score {match.score}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span>line {match.line}</span>
                    {match.heading && <span>in {match.heading}</span>}
                    {document && <span>{rendererLabel(document.renderer)}</span>}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{highlightedSnippet(match)}</p>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="secondary" size="icon" title="Open result" aria-label="Open result" onClick={() => onOpenMatch(match)}>
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                  <Button variant="secondary" size="icon" title="Open in editor" aria-label="Open in editor" onClick={() => onOpenFile(match.path)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="secondary" size="icon" title="Reveal file" aria-label="Reveal file" onClick={() => onRevealDocument(match.path)}>
                    <FolderOpen className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
        {results.length === 0 && (
          <div className="flex min-h-[280px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
            {disabled ? "Scan a vault before searching." : "Run a search to see ranked title, heading, and body matches."}
          </div>
        )}
        {results.length > 0 && filteredResults.length === 0 && (
          <div className="rounded-md border border-dashed bg-muted/25 p-6 text-center text-sm text-muted-foreground">
            No matches remain after filters.
          </div>
        )}
      </div>
    </div>
  );
}
