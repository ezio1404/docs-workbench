import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useRef, useState } from "react";
import {
  createShapeId,
  getSnapshot,
  loadSnapshot,
  Tldraw,
  toRichText,
  useValue,
  type Editor,
} from "tldraw";
import "tldraw/tldraw.css";

import { getActiveVaultId, requestPendingOpen } from "@/features/persistence/workspaceStorage";
import { getBoard, listBoards, saveBoard, searchDocs } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// P7 Visual Source Board — standalone route (like /indexing): full-bleed tldraw
// canvas outside the workspace shell. Boards persist as opaque tldraw snapshots
// in <vault>/.airead/boards/<name>.json via /api/boards.
// ponytail: doc cards are built-in note shapes (meta.path set for a future
// "open in Reader"); custom card shapes + Assistant Console are the next rungs.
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
  const [boardName, setBoardName] = useState("untitled");
  const [status, setStatus] = useState<string | null>(null);
  const [addQuery, setAddQuery] = useState("");
  const [addResults, setAddResults] = useState<string[]>([]);
  const cardCount = useRef(0);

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
    const fileName = path.split("/").pop() ?? path;
    editor.createShape({
      id: createShapeId(),
      type: "note",
      x: center.x - 100 + offset,
      y: center.y - 100 + offset,
      meta: { path },
      props: { richText: toRichText(`${fileName}\n${path}`) },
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
      <div className="relative flex-1">
        <Tldraw
          onMount={(mounted) => {
            setEditor(mounted);
            mounted.user.updateUserPreferences({ colorScheme: "system" });
          }}
        />
      </div>
    </div>
  );
}
