import { type FormEvent, useState } from "react";
import type { Editor } from "tldraw";

import { addDocCard } from "@/features/board/placement";
import { retrieveSources, type Citation } from "@/lib/api";

// Assistant Console — a research question → retrieve ranked sources → preview
// the proposed cards (checklist) → approve → add. ponytail: the "operations"
// are add-card only; retrieval reuses /api/retrieve, so no new backend and no
// LLM-emitted-JSON layer. Applied cards are undoable (tldraw history).
export function BoardAssistant({
  editor,
  onFlash,
  vaultId,
}: {
  editor: Editor | null;
  onFlash: (message: string) => void;
  vaultId: string;
}) {
  const [askQuery, setAskQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [proposals, setProposals] = useState<{ path: string; snippet: string }[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor || !askQuery.trim()) return;
    setAsking(true);
    try {
      const result = await retrieveSources(vaultId, askQuery.trim(), { topK: 8 });
      // Read once at ask time: subscribing to the board's sources here would
      // re-render this panel on every shape edit.
      const onBoard = new Set(
        editor
          .getCurrentPageShapes()
          .map((shape) => shape.meta?.path)
          .filter((path): path is string => typeof path === "string"),
      );
      const byPath = new Map<string, { path: string; snippet: string }>();
      for (const c of result.citations as Citation[]) {
        // First (highest-rank) hit per path wins; skip paths already on the board.
        if (!byPath.has(c.path) && !onBoard.has(c.path)) {
          byPath.set(c.path, { path: c.path, snippet: c.snippet ?? "" });
        }
      }
      const rows = [...byPath.values()];
      setProposals(rows);
      setPicked(new Set(rows.map((r) => r.path)));
      if (rows.length === 0) onFlash("No new sources to propose");
    } catch (error) {
      onFlash((error as Error).message);
    } finally {
      setAsking(false);
    }
  };

  const applyProposals = () => {
    if (!editor) return;
    const chosen = proposals.filter((p) => picked.has(p.path));
    chosen.forEach((p) => addDocCard(editor, p.path));
    setProposals([]);
    setPicked(new Set());
    setAskQuery("");
    onFlash(`Added ${chosen.length} card${chosen.length === 1 ? "" : "s"}`);
  };

  return (
    <div className="flex max-h-[55%] flex-col border-t">
      <div className="px-3 py-2 text-xs font-semibold text-muted-foreground">Assistant</div>
      <form onSubmit={(event) => void handleAsk(event)} className="flex gap-1 px-2 pb-2">
        <input
          value={askQuery}
          onChange={(event) => setAskQuery(event.target.value)}
          placeholder="Ask for sources to add…"
          aria-label="Ask the board assistant"
          className="h-7 flex-1 rounded-md border bg-background px-2 text-xs"
        />
        <button
          type="submit"
          disabled={asking || !askQuery.trim()}
          className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          {asking ? "…" : "Propose"}
        </button>
      </form>
      {proposals.length > 0 ? (
        <>
          <ul className="flex-1 overflow-y-auto px-2">
            {proposals.map((p) => (
              <li key={p.path} className="mb-1 rounded border p-1.5">
                <label className="flex cursor-pointer items-start gap-1.5">
                  <input
                    type="checkbox"
                    checked={picked.has(p.path)}
                    onChange={(event) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (event.target.checked) next.add(p.path);
                        else next.delete(p.path);
                        return next;
                      })
                    }
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium" title={p.path}>
                      {p.path.split("/").pop() ?? p.path}
                    </span>
                    {p.snippet ? (
                      <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">{p.snippet}</span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 border-t px-2 py-2">
            <button
              type="button"
              onClick={applyProposals}
              disabled={picked.size === 0}
              className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
            >
              Add {picked.size} to board
            </button>
            <button
              type="button"
              onClick={() => {
                setProposals([]);
                setPicked(new Set());
              }}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Dismiss
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
