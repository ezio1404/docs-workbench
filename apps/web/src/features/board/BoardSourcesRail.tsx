import { useQueryClient } from "@tanstack/react-query";
import { BookPlus } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { useValue, type Editor } from "tldraw";

import { citationKey, readCitation } from "@/features/board/citation";
import { createNotebook } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

type Source = { key: string; path: string; heading: string | null };

// Every card's citation, deduped on path#heading and sorted. Subscribed here
// (not in the route) and reduced to one string key, so a shape edit that
// doesn't change the set of sources re-renders nothing. The old version
// returned a fresh array on every store change, re-rendering the whole route.
// "Save as notebook" turns the board's documents into one scope for Search,
// Compare and Ask.
export const BoardSourcesRail = memo(function BoardSourcesRail({
  editor,
  selectedPath,
  vaultId,
  boardName,
  onFlash,
}: {
  editor: Editor | null;
  selectedPath: string | null;
  vaultId: string;
  boardName: string;
  onFlash: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [naming, setNaming] = useState<string | null>(null);
  const sourcesKey = useValue(
    "board sources",
    () => {
      if (!editor) return "[]";
      const sources = new Map<string, Source>();
      for (const shape of editor.getCurrentPageShapes()) {
        const citation = readCitation(shape);
        if (citation) sources.set(citationKey(citation), { key: citationKey(citation), path: citation.path, heading: citation.heading ?? null });
      }
      return JSON.stringify([...sources.values()].sort((a, b) => a.key.localeCompare(b.key)));
    },
    [editor],
  );
  const sources = useMemo(() => JSON.parse(sourcesKey) as Source[], [sourcesKey]);
  const paths = useMemo(() => [...new Set(sources.map((source) => source.path))], [sources]);

  const focusCard = (key: string) => {
    const shape = editor?.getCurrentPageShapes().find((item) => {
      const citation = readCitation(item);
      return citation !== null && citationKey(citation) === key;
    });
    if (!editor || !shape) return;
    editor.select(shape.id);
    editor.zoomToSelection({ animation: { duration: 200 } });
  };

  const saveNotebook = async (name: string) => {
    setNaming(null);
    if (!name.trim() || paths.length === 0) return;
    try {
      await createNotebook(vaultId, name.trim(), paths);
      await queryClient.invalidateQueries({ queryKey: qk.notebooks.list(vaultId) });
      onFlash(`Saved notebook "${name.trim()}" (${paths.length} document${paths.length === 1 ? "" : "s"})`);
    } catch (error) {
      onFlash((error as Error).message);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <span className="text-xs font-semibold text-muted-foreground">Sources ({sources.length})</span>
        <button
          type="button"
          disabled={paths.length === 0}
          onClick={() => setNaming(boardName)}
          title="Save this board's documents as a notebook (a scope for Search, Compare and Ask)"
          className="inline-flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <BookPlus className="h-3.5 w-3.5" />
          Notebook
        </button>
      </div>
      {naming !== null ? (
        <form
          className="flex gap-1 border-b p-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveNotebook(naming);
          }}
        >
          <input
            autoFocus
            aria-label="Notebook name"
            value={naming}
            onChange={(event) => setNaming(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setNaming(null)}
            className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs"
          />
          <button type="submit" disabled={!naming.trim()} className="h-7 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40">
            Save
          </button>
        </form>
      ) : null}
      {sources.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">
          Add sources with the search box, or send them here from Reader, Search, Ask or Compare.
        </p>
      ) : (
        <ul className="flex-1 overflow-y-auto p-1">
          {sources.map((source) => (
            <li key={source.key}>
              <button
                type="button"
                onClick={() => focusCard(source.key)}
                className={`block w-full rounded px-2 py-1 text-left text-xs hover:bg-muted ${
                  source.path === selectedPath ? "bg-muted font-medium" : ""
                }`}
                title={source.heading ? `${source.path} → ${source.heading}` : source.path}
              >
                <span className="block truncate">{source.path.split("/").pop() ?? source.path}</span>
                {source.heading ? <span className="block truncate text-[11px] text-muted-foreground">{source.heading}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
});
