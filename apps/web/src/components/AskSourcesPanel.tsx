import { useState } from "react";
import { CornerDownRight, FileText, LayoutDashboard, Loader2, Search, Sparkles, StickyNote } from "lucide-react";

import { Button } from "@/components/ui/button";
import { citationFromRetrieval, useSendToBoard } from "@/features/board/citation";
import { useNotebooks } from "@/features/notebooks/useNotebooks";
import { retrieveSources, type Citation, type RetrieveOptions } from "@/lib/api";

type Scope = "vault" | "folder" | "document" | "notebook";

// Ask Sources panel (P-a / B-6 FE): FTS-backed `retrieve → Citation[]` so the
// answer has addressable, rankable passages. Click a citation → `onOpen` opens
// that doc in the Reader (reuses the reader tab-open). "Use as context" feeds the
// retrieved passages into the next agent run so the answer is grounded + cites
// them (Option 2, ai_docs/discussions/2026-06-28-grounded-ask-integration-decision.md).
export function AskSourcesPanel({
  vaultId,
  defaultQuery,
  contextFolder,
  readerPath,
  groundedCount,
  onOpen,
  onUseAsContext,
}: {
  vaultId: string;
  defaultQuery: string;
  contextFolder: string | null;
  readerPath: string | null;
  groundedCount: number;
  onOpen: (citation: Citation) => void;
  onUseAsContext: (citations: Citation[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [touched, setTouched] = useState(false);
  const [scope, setScope] = useState<Scope>("vault");
  const [notebookId, setNotebookId] = useState("");
  const { notebooks } = useNotebooks(vaultId);
  // P-g: fall back to the first notebook so picking the scope alone is enough.
  const activeNotebook = notebooks.find((candidate) => candidate.id === notebookId) ?? notebooks[0] ?? null;
  const [citations, setCitations] = useState<Citation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sendToBoard = useSendToBoard();

  // Fall back to the prompt only before the user takes over the box; once they've
  // typed, an emptied box is an intentional "nothing to search" — don't snap back
  // to the prompt or leave stale results (QA #5, 2026-07-01).
  const effectiveQuery = query.trim() || (touched ? "" : defaultQuery.trim());
  const scopeOptions: { value: Scope; label: string; disabled: boolean }[] = [
    { value: "vault", label: "Whole vault", disabled: false },
    { value: "folder", label: "This folder", disabled: !contextFolder },
    { value: "document", label: "This file", disabled: !readerPath },
    { value: "notebook", label: "Notebook", disabled: notebooks.length === 0 },
  ];

  async function run() {
    if (!effectiveQuery || !vaultId) return;
    setBusy(true);
    setError("");
    try {
      // "notebook" is FE-only — the BE contract stays saved-set + paths (P-g).
      const options: RetrieveOptions = { topK: 8, scope: scope === "notebook" ? "saved-set" : scope };
      if (scope === "folder") options.scopeFolder = contextFolder;
      if (scope === "document") options.scopePath = readerPath;
      if (scope === "notebook") options.paths = activeNotebook?.paths ?? [];
      const result = await retrieveSources(vaultId, effectiveQuery, options);
      setCitations(result.citations);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not retrieve sources");
      setCitations(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-md border bg-muted/10">
      <div className="flex flex-wrap items-center gap-2 border-b p-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Search className="h-3.5 w-3.5" />
          Sources
        </span>
        <input
          className="h-8 min-w-40 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)]"
          placeholder={defaultQuery.trim() ? "Search for grounding passages (defaults to your prompt)" : "Search the vault for grounding passages"}
          value={query}
          disabled={busy}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            if (value.trim()) setTouched(true);
            else if (touched) setCitations(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void run();
            }
          }}
        />
        <select
          aria-label="Retrieval scope"
          className="h-8 rounded-md border bg-background px-2 text-sm"
          value={scope}
          disabled={busy}
          onChange={(event) => setScope(event.target.value as Scope)}
        >
          {scopeOptions.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        {scope === "notebook" && (
          <select
            aria-label="Notebook"
            className="h-8 max-w-44 rounded-md border bg-background px-2 text-sm"
            value={activeNotebook?.id ?? ""}
            disabled={busy}
            onChange={(event) => setNotebookId(event.target.value)}
          >
            {notebooks.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name} ({candidate.paths.length})
              </option>
            ))}
          </select>
        )}
        <Button variant="secondary" className="h-8 min-h-8 px-2" disabled={busy || !effectiveQuery} onClick={() => void run()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Find
        </Button>
      </div>

      {error && <div className="border-b bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

      {citations !== null && !error && citations.length > 0 && (
        <div className="flex items-center justify-between gap-2 border-b bg-muted/20 px-2 py-1.5">
          <span className="text-[11px] text-muted-foreground">
            {groundedCount > 0 ? `${groundedCount} grounding the answer` : "Pass these to the assistant to ground its answer"}
          </span>
          <Button
            variant="secondary"
            className="h-7 min-h-7 px-2 text-[hsl(var(--agent-accent))] hover:bg-[hsl(var(--agent-accent)/0.10)]"
            onClick={() => onUseAsContext(citations)}
            title="Feed these passages into the next answer so it cites them"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Use {citations.length} as context
          </Button>
          <Button
            variant="secondary"
            className="h-7 min-h-7 px-2"
            onClick={() => sendToBoard({ citations: citations.map((citation) => citationFromRetrieval(citation, "ask")), note: effectiveQuery })}
            title="Put the question on the Board as a note, wired to a card per passage"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Add all {citations.length} to board
          </Button>
        </div>
      )}

      {citations !== null && !error && (
        <div className="max-h-64 overflow-y-auto p-2">
          {citations.length === 0 ? (
            <div className="px-1 py-2 text-xs text-muted-foreground">No passages matched “{effectiveQuery}”.</div>
          ) : (
            <ol className="space-y-1.5">
              {citations.map((citation) => {
                const isNote = citation.engine === "note"; // P-f: user's own annotation, not a doc passage
                return (
                  <li key={`${citation.path}:${citation.line}:${citation.rank}`} className="flex items-start gap-1">
                    <button
                      type="button"
                      className="min-w-0 flex-1 cursor-pointer rounded-md border bg-background p-2 text-left outline-none hover:border-[hsl(var(--agent-accent)/0.5)] hover:bg-muted/30 focus:ring-2 focus:ring-[hsl(var(--agent-accent)/0.24)]"
                      onClick={() => onOpen(citation)}
                      title="Open in Reader"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <span className="text-[hsl(var(--agent-accent))]">{citation.rank}.</span>
                        {isNote ? (
                          <StickyNote className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate">{citation.heading || citation.path}</span>
                        {isNote && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
                            Note
                          </span>
                        )}
                        <CornerDownRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {isNote
                          ? `${citation.path} · your note`
                          : citation.page != null
                            ? `${citation.path} · p. ${citation.page}` // A-1: extracted PDFs anchor to a page, not a line
                            : `${citation.path} · line ${citation.line}`}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{citation.snippet}</div>
                    </button>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      title="Add to board"
                      aria-label={`Add passage ${citation.rank} to board`}
                      onClick={() => sendToBoard({ citations: [citationFromRetrieval(citation, "ask")] })}
                    >
                      <LayoutDashboard className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
