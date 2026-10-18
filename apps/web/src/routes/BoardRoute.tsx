import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import {
  BaseBoxShapeUtil,
  createShapeId,
  getSnapshot,
  HTMLContainer,
  loadSnapshot,
  T,
  Tldraw,
  useValue,
  type Editor,
  type RecordProps,
  type TLShape,
  type TLShapeId,
} from "tldraw";
import "tldraw/tldraw.css";

import { getActiveVaultId, requestPendingOpen } from "@/features/persistence/workspaceStorage";
import { getBoard, listBoards, retrieveSources, saveBoard, searchDocs } from "@/lib/api";
import type { Citation } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// P7 Visual Source Board — standalone route (like /indexing): full-bleed tldraw
// canvas outside the workspace shell. Boards persist as opaque tldraw snapshots
// in <vault>/.airead/boards/<name>.json via /api/boards.
// Doc cards are a custom docCard shape (below); meta.path is the app-level source
// tag the Sources rail + "Open in Reader" read type-agnostically. The Assistant
// Console (retrieve → previewed add-card ops → approve) reuses /api/retrieve, no LLM.

// Custom doc-card shape. Registering the type requires augmenting tldraw's global
// shape-props map (below) — that makes TLShape<"docCard"> a real box shape, so
// BaseBoxShapeUtil can supply geometry from w/h and this only adds the render.
// The source path lives in meta.path (single source: the rail and Open-in-Reader
// read it off any shape); props hold layout only.
declare module "@tldraw/tlschema" {
  interface TLGlobalShapePropsMap {
    docCard: { w: number; h: number };
  }
}
type DocCardShape = TLShape<"docCard">;

class DocCardShapeUtil extends BaseBoxShapeUtil<DocCardShape> {
  static override type = "docCard" as const;
  static override props: RecordProps<DocCardShape> = { w: T.number, h: T.number };
  override canEdit() {
    return false;
  }
  getDefaultProps(): DocCardShape["props"] {
    return { w: 220, h: 92 };
  }
  component(shape: DocCardShape) {
    const path = typeof shape.meta?.path === "string" ? shape.meta.path : "";
    const name = path.split("/").pop() ?? path;
    return (
      <HTMLContainer
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: 12,
          width: shape.props.w,
          height: shape.props.h,
          boxSizing: "border-box",
          borderRadius: 10,
          border: "1px solid var(--color-muted-1)",
          background: "var(--color-panel)",
          color: "var(--color-text)",
          overflow: "hidden",
          pointerEvents: "all",
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3 }}>{name}</span>
        <span
          style={{
            fontSize: 11,
            color: "var(--color-text-3)",
            wordBreak: "break-all",
            lineHeight: 1.3,
          }}
        >
          {path}
        </span>
      </HTMLContainer>
    );
  }
  getIndicatorPath(shape: DocCardShape) {
    const path = new Path2D();
    path.rect(0, 0, shape.props.w, shape.props.h);
    return path;
  }
}

const boardShapeUtils = [DocCardShapeUtil];

export function BoardRoute() {
  const [vaultId] = useState(() => getActiveVaultId());
  const navigate = useNavigate();
  const [editor, setEditor] = useState<Editor | null>(null);

  // Path on the single selected card, if any — drives "Open in Reader".
  const selectedPath = useValue(
    "selected card path",
    () => {
      const path = editor?.getOnlySelectedShape()?.meta?.path;
      return typeof path === "string" ? path : null;
    },
    [editor],
  );

  // Sources rail — every card carrying meta.path, reactive to the store.
  const sources = useValue(
    "board sources",
    () => {
      if (!editor) return [] as { id: TLShapeId; path: string }[];
      const seen = new Set<string>();
      const rows: { id: TLShapeId; path: string }[] = [];
      for (const shape of editor.getCurrentPageShapes()) {
        const path = shape.meta?.path;
        if (typeof path === "string" && !seen.has(path)) {
          seen.add(path);
          rows.push({ id: shape.id, path });
        }
      }
      return rows.sort((a, b) => a.path.localeCompare(b.path));
    },
    [editor],
  );

  const focusCard = (id: TLShapeId) => {
    if (!editor) return;
    editor.select(id);
    editor.zoomToSelection({ animation: { duration: 200 } });
  };
  const [boardName, setBoardName] = useState("untitled");
  const [status, setStatus] = useState<string | null>(null);
  const [addQuery, setAddQuery] = useState("");
  const [addResults, setAddResults] = useState<string[]>([]);
  const cardCount = useRef(0);

  // Assistant Console — a research question → retrieve ranked sources → preview
  // the proposed cards (checklist) → approve → add. ponytail: the "operations"
  // are add-card only; retrieval reuses /api/retrieve, so no new backend and no
  // LLM-emitted-JSON layer. Applied cards are undoable (tldraw history).
  const [askQuery, setAskQuery] = useState("");
  const [asking, setAsking] = useState(false);
  const [proposals, setProposals] = useState<{ path: string; snippet: string }[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const boardsQuery = useQuery({
    queryKey: qk.boards.list(vaultId ?? ""),
    queryFn: ({ signal }) => listBoards(vaultId as string, { signal }),
    enabled: Boolean(vaultId),
  });

  const flash = (message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(null), 2500);
  };

  const handleSave = async () => {
    if (!editor || !vaultId) return;
    const name = boardName.trim();
    if (!name) return flash("Name the board first");
    try {
      const snapshot = getSnapshot(editor.store);
      await saveBoard(vaultId, name, snapshot as unknown as Record<string, unknown>);
      await boardsQuery.refetch();
      flash("Saved");
    } catch (error) {
      flash((error as Error).message);
    }
  };

  const handleLoad = async (name: string) => {
    if (!editor || !vaultId || !name) return;
    try {
      const board = await getBoard(vaultId, name);
      loadSnapshot(editor.store, board.snapshot as Parameters<typeof loadSnapshot>[1]);
      setBoardName(name);
      flash(`Loaded "${name}"`);
    } catch (error) {
      flash((error as Error).message);
    }
  };

  const addCard = (path: string) => {
    if (!editor) return;
    const center = editor.getViewportPageBounds().center;
    const offset = (cardCount.current++ % 5) * 240;
    editor.createShape<DocCardShape>({
      id: createShapeId(),
      type: "docCard",
      x: center.x - 110 + offset,
      y: center.y - 46 + offset,
      meta: { path },
    });
    setAddResults([]);
    setAddQuery("");
  };

  const handleAddSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (!vaultId || !addQuery.trim()) return;
    try {
      const page = await searchDocs(vaultId, addQuery.trim(), { limit: 12 });
      const paths = [...new Set(page.items.map((item) => item.path))].slice(0, 8);
      setAddResults(paths);
      if (paths.length === 0) flash("No matching documents");
    } catch (error) {
      flash((error as Error).message);
    }
  };

  const handleAsk = async (event: FormEvent) => {
    event.preventDefault();
    if (!vaultId || !askQuery.trim()) return;
    setAsking(true);
    try {
      const result = await retrieveSources(vaultId, askQuery.trim(), { topK: 8 });
      const onBoard = new Set(sources.map((s) => s.path));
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
      if (rows.length === 0) flash("No new sources to propose");
    } catch (error) {
      flash((error as Error).message);
    } finally {
      setAsking(false);
    }
  };

  const applyProposals = () => {
    const chosen = proposals.filter((p) => picked.has(p.path));
    chosen.forEach((p) => addCard(p.path));
    setProposals([]);
    setPicked(new Set());
    setAskQuery("");
    flash(`Added ${chosen.length} card${chosen.length === 1 ? "" : "s"}`);
  };

  if (!vaultId) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        No active vault.&nbsp;
        <Link to="/reader" className="underline hover:text-foreground">
          Open a vault in the workspace first.
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-3 border-b bg-background px-4 py-2">
        <Link to="/reader" className="text-sm text-muted-foreground hover:text-foreground">
          ← Workspace
        </Link>
        <h1 className="text-sm font-semibold">Board</h1>
        <input
          value={boardName}
          onChange={(event) => setBoardName(event.target.value)}
          aria-label="Board name"
          className="h-7 w-40 rounded-md border bg-background px-2 text-xs"
        />
        <button
          type="button"
          onClick={() => void handleSave()}
          className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-muted"
        >
          Save
        </button>
        <select
          aria-label="Load board"
          value=""
          onChange={(event) => void handleLoad(event.target.value)}
          className="h-7 rounded-md border bg-background px-1 text-xs text-muted-foreground"
        >
          <option value="">Load…</option>
          {(boardsQuery.data?.boards ?? []).map((board) => (
            <option key={board.name} value={board.name}>
              {board.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!selectedPath}
          onClick={() => {
            if (!selectedPath) return;
            // /reader?d= would be clobbered by reader URL ownership; hand off
            // the open request instead (consumed by ReaderRoute on arrival).
            requestPendingOpen(selectedPath);
            void navigate({ to: "/reader" });
          }}
          title={selectedPath ?? "Select a source card first"}
          className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          Open in Reader
        </button>
        <form onSubmit={(event) => void handleAddSearch(event)} className="relative ml-auto">
          <input
            value={addQuery}
            onChange={(event) => setAddQuery(event.target.value)}
            placeholder="Add source… (search the vault)"
            aria-label="Add source"
            className="h-7 w-64 rounded-md border bg-background px-2 text-xs"
          />
          {addResults.length > 0 ? (
            <ul className="absolute right-0 top-8 z-50 max-h-64 w-96 overflow-y-auto rounded-md border bg-background p-1 shadow-md">
              {addResults.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => addCard(path)}
                    className="block w-full truncate rounded px-2 py-1 text-left text-xs hover:bg-muted"
                    title={path}
                  >
                    {path}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
        {status ? <span className="text-xs text-muted-foreground">{status}</span> : null}
      </header>
      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-64 shrink-0 flex-col border-r bg-background">
          <div className="border-b px-3 py-2 text-xs font-semibold text-muted-foreground">
            Sources ({sources.length})
          </div>
          {sources.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Add sources with the search box to see them listed here.
            </p>
          ) : (
            <ul className="flex-1 overflow-y-auto p-1">
              {sources.map((source) => (
                <li key={source.id}>
                  <button
                    type="button"
                    onClick={() => focusCard(source.id)}
                    className={`block w-full truncate rounded px-2 py-1 text-left text-xs hover:bg-muted ${
                      source.path === selectedPath ? "bg-muted font-medium" : ""
                    }`}
                    title={source.path}
                  >
                    {source.path.split("/").pop() ?? source.path}
                  </button>
                </li>
              ))}
            </ul>
          )}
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
                            <span className="mt-0.5 line-clamp-2 block text-[11px] text-muted-foreground">
                              {p.snippet}
                            </span>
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
        </aside>
        <div className="relative flex-1">
          <Tldraw
            shapeUtils={boardShapeUtils}
            onMount={(mounted) => {
              setEditor(mounted);
              mounted.user.updateUserPreferences({ colorScheme: "system" });
            }}
          />
        </div>
      </div>
    </div>
  );
}
