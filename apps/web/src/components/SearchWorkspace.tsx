import { ChevronLeft, ChevronRight, ExternalLink, FileText, Files, Folder, FolderOpen, LayoutDashboard, Pencil, Search, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { SearchPreviewPane } from "@/components/SearchPreviewPane";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSendToBoard } from "@/features/board/citation";
import { useNotebooks } from "@/features/notebooks/useNotebooks";
import type { SearchNotebookScope, SearchScopeMode } from "@/features/search/SearchProvider";
import { useVault } from "@/features/vault/VaultProvider";
import type { DocumentSummary, SearchMatch, SearchMode } from "@/lib/api";
import { compactChipText, type CurrentSubject, rendererLabel } from "@/lib/workbench";
import { cn } from "@/lib/utils";

type SearchWorkspaceProps = {
  disabled: boolean;
  documents: DocumentSummary[];
  extensionFilter: string;
  isSearching: boolean;
  kindFilter: string;
  limit: number;
  offset: number;
  query: string;
  results: SearchMatch[];
  savedSetPaths: string[];
  scopeMode: SearchScopeMode;
  scopeSubject: CurrentSubject | null;
  notebook: SearchNotebookScope | null;
  searchMode: SearchMode;
  sourceFilter: string;
  total: number;
  onClearScope: () => void;
  onExtensionFilterChange: (value: string) => void;
  onKindFilterChange: (value: string) => void;
  onModeChange: (value: SearchMode) => void;
  onLimitChange: (value: number) => void;
  onOpenMatch: (match: SearchMatch) => void;
  onOpenFile: (path: string) => void;
  onPageChange: (offset: number) => void;
  onQueryChange: (query: string) => void;
  onRevealDocument: (path: string) => void;
  onSearch: () => void;
  onScopeModeChange: (mode: SearchScopeMode) => void;
  onNotebookScope: (notebook: SearchNotebookScope) => void;
  onSourceFilterChange: (value: string) => void;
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
        <mark key={`hit-${index}`} className="rounded bg-amber-300 px-0.5 text-zinc-950 ring-1 ring-orange-600/55 dark:bg-amber-300 dark:text-zinc-950">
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

const SEARCH_MODES: { mode: SearchMode; label: string; title: string }[] = [
  { mode: "fts", label: "Ranked", title: "Ranked full-text search (FTS5) with snippets" },
  { mode: "exact", label: "Exact", title: "Literal line search via ripgrep" },
  { mode: "regex", label: "Regex", title: "Regular-expression line search via ripgrep" },
];

function scopeModeLabel(mode: SearchScopeMode) {
  if (mode === "folder") return "Current folder";
  if (mode === "document") return "Current doc";
  if (mode === "saved-set") return "Saved set";
  if (mode === "notebook") return "Notebook";
  return "Vault";
}

export function SearchWorkspace({
  disabled,
  documents,
  extensionFilter,
  isSearching,
  kindFilter,
  limit,
  offset,
  query,
  results,
  savedSetPaths,
  scopeMode,
  scopeSubject,
  notebook,
  searchMode,
  sourceFilter,
  total,
  onClearScope,
  onExtensionFilterChange,
  onKindFilterChange,
  onModeChange,
  onLimitChange,
  onOpenMatch,
  onOpenFile,
  onPageChange,
  onQueryChange,
  onRevealDocument,
  onSearch,
  onScopeModeChange,
  onNotebookScope,
  onSourceFilterChange,
}: SearchWorkspaceProps) {
  const savedSet = useMemo(() => new Set(savedSetPaths), [savedSetPaths]);
  // Self-contained like SearchPreviewPane: pull the notebook list here instead
  // of threading it through the line-capped controller.
  const { vaultId } = useVault();
  const { notebooks } = useNotebooks(vaultId);
  const scopeAvailable = {
    vault: true,
    folder: Boolean(scopeSubject),
    document: Boolean(scopeSubject),
    "saved-set": savedSet.size > 0,
    notebook: Boolean(notebook) || notebooks.length > 0,
  } satisfies Record<SearchScopeMode, boolean>;
  const effectiveScopeMode: SearchScopeMode = scopeAvailable[scopeMode] ? scopeMode : "vault";

  const sourceOptions = useMemo(() => ["all", ...Array.from(new Set(documents.map((document) => document.source))).sort()], [documents]);
  const extensionOptions = useMemo(
    () => ["all", ...Array.from(new Set(documents.map((document) => document.extension))).sort()],
    [documents],
  );
  const kindOptions = ["all", "title", "heading", "body"];
  const documentsByPath = useMemo(() => Object.fromEntries(documents.map((document) => [document.path, document])), [documents]);
  const [previewMatch, setPreviewMatch] = useState<SearchMatch | null>(null);
  const sendToBoard = useSendToBoard();
  // A new result set (search rerun / page change) makes the open preview stale.
  useEffect(() => setPreviewMatch(null), [results]);
  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + results.length, total);
  const currentPage = total === 0 ? 0 : Math.floor(offset / limit) + 1;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const hasPreviousPage = offset > 0;
  const hasNextPage = offset + results.length < total;

  return (
    <div className="flex min-h-full w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">Search</h1>
          <p className="truncate text-sm text-muted-foreground">
            {total > 0 ? `${pageStart}-${pageEnd} of ${total} ranked matches` : "Search text-capable documents in this vault."}
          </p>
        </div>
        <div className="flex min-w-[280px] flex-1 items-center gap-2">
          <Input
            className="min-w-0"
            data-search-input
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
          <span className="font-semibold uppercase">Context</span>
          <span className="inline-flex max-w-[240px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1 font-medium text-foreground">
            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate">{scopeSubject.name}</span>
          </span>
          <span className="inline-flex max-w-[240px] items-center gap-1 truncate rounded-full border bg-background px-2.5 py-1">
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

      <div className="flex flex-wrap gap-2 rounded-md border bg-background p-2" role="group" aria-label="Search scope">
        {(["vault", "folder", "document", "saved-set"] as SearchScopeMode[]).map((mode) => {
          const active = effectiveScopeMode === mode;
          const disabledScope = !scopeAvailable[mode];
          const Icon = mode === "folder" ? Folder : mode === "document" ? FileText : mode === "saved-set" ? Files : Search;
          const detail =
            mode === "folder" && scopeSubject
              ? compactChipText(scopeSubject.folder === "." ? "root" : scopeSubject.folder, 42)
              : mode === "document" && scopeSubject
                ? compactChipText(scopeSubject.name, 42)
                : mode === "saved-set" && savedSet.size > 0
                  ? `${savedSet.size} files`
                  : "";
          return (
            <Button
              key={mode}
              variant={active ? "default" : "secondary"}
              disabled={disabledScope}
              title={detail ? `${scopeModeLabel(mode)}: ${detail}` : scopeModeLabel(mode)}
              onClick={() => onScopeModeChange(mode)}
            >
              <Icon className="h-4 w-4" />
              {scopeModeLabel(mode)}
              {detail && <span className="max-w-[120px] truncate text-xs opacity-80">{detail}</span>}
            </Button>
          );
        })}
        <select
          aria-label="Notebook scope"
          className={cn(
            "h-9 rounded-md border px-3 text-sm disabled:opacity-50",
            effectiveScopeMode === "notebook" ? "border-primary bg-primary text-primary-foreground" : "bg-background",
          )}
          value={effectiveScopeMode === "notebook" && notebook ? notebook.id : ""}
          disabled={notebooks.length === 0}
          title={notebooks.length === 0 ? "Save a notebook from the Compare basket first" : "Search within a saved notebook"}
          onChange={(event) => {
            const picked = notebooks.find((candidate) => candidate.id === event.target.value);
            if (picked) onNotebookScope({ id: picked.id, name: picked.name, paths: picked.paths });
          }}
        >
          <option value="" disabled>
            {notebooks.length === 0 ? "No notebooks" : "Notebook…"}
          </option>
          {notebooks.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name} ({candidate.paths.length})
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2 rounded-md border bg-background p-2">
        <div className="flex gap-1 rounded-md border bg-muted/40 p-0.5" role="group" aria-label="Search mode">
          {SEARCH_MODES.map(({ mode, label, title }) => (
            <Button
              key={mode}
              type="button"
              size="sm"
              variant={searchMode === mode ? "default" : "ghost"}
              title={title}
              aria-pressed={searchMode === mode}
              onClick={() => onModeChange(mode)}
            >
              {label}
            </Button>
          ))}
        </div>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={sourceFilter}
          onChange={(event) => onSourceFilterChange(event.target.value)}
        >
          {sourceOptions.map((source) => (
            <option key={source} value={source}>
              {source === "all" ? "All sources" : source === "." ? "root" : source}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={extensionFilter}
          onChange={(event) => onExtensionFilterChange(event.target.value)}
        >
          {extensionOptions.map((extension) => (
            <option key={extension} value={extension}>
              {extension === "all" ? "All file types" : extension}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm disabled:opacity-50"
          value={searchMode === "fts" ? kindFilter : "all"}
          disabled={searchMode !== "fts"}
          title={searchMode === "fts" ? undefined : "Match-kind filter applies to ranked search only"}
          onChange={(event) => onKindFilterChange(event.target.value)}
        >
          {kindOptions.map((kind) => (
            <option key={kind} value={kind}>
              {kind === "all" ? "All match kinds" : matchKindLabel(kind)}
            </option>
          ))}
        </select>
        <select
          className="h-9 rounded-md border bg-background px-3 text-sm"
          value={String(limit)}
          onChange={(event) => onLimitChange(Number(event.target.value))}
        >
          {[25, 50, 100, 200].map((size) => (
            <option key={size} value={size}>
              {size} per page
            </option>
          ))}
        </select>
      </div>

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-2 text-sm">
          <span className="text-muted-foreground">
            Page {currentPage} of {pageCount}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" disabled={!hasPreviousPage || isSearching} onClick={() => onPageChange(Math.max(0, offset - limit))}>
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={!hasNextPage || isSearching} onClick={() => onPageChange(offset + limit)}>
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-2">
        {results.map((match) => {
          const document = documentsByPath[match.path];
          const isPreviewing = previewMatch?.path === match.path && previewMatch.line === match.line && previewMatch.match_kind === match.match_kind;
          return (
            <article
              key={`${match.path}-${match.line}-${match.match_kind}-${match.score}`}
              className={cn("rounded-md border bg-background p-3", isPreviewing && "ring-2 ring-primary/60")}
            >
              <div className="flex items-start justify-between gap-3">
                <button className="min-w-0 flex-1 text-left" type="button" onClick={() => setPreviewMatch(match)}>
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
                  <Button
                    variant="secondary"
                    size="icon"
                    title="Add to board"
                    aria-label="Add to board"
                    onClick={() => sendToBoard({ citations: [{ kind: "passage", path: match.path, heading: match.heading, heading_slug: match.heading_slug, line: match.line, page: match.page, quote: match.snippet, engine: match.engine, origin: "search" }] })}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
        {total === 0 && (
          <div className="flex min-h-[280px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
            {disabled ? "Scan a vault before searching." : "Run a search to see ranked title, heading, and body matches."}
          </div>
        )}
        {total > 0 && results.length === 0 && (
          <div className="rounded-md border border-dashed bg-muted/25 p-6 text-center text-sm text-muted-foreground">
            No matches on this page.
          </div>
        )}
        </div>
        {previewMatch && (
          <SearchPreviewPane
            match={previewMatch}
            documentsByPath={documentsByPath}
            onOpenInReader={() => onOpenMatch(previewMatch)}
            onClose={() => setPreviewMatch(null)}
          />
        )}
      </div>
    </div>
  );
}
