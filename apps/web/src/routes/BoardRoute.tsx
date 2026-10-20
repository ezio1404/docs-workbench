import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from "react";
import { getSnapshot, loadSnapshot, Tldraw, useValue, type Editor } from "tldraw";
import "tldraw/tldraw.css";

import { BoardAssistant } from "@/features/board/BoardAssistant";
import { BoardSourcesRail } from "@/features/board/BoardSourcesRail";
import { addDocCard } from "@/features/board/placement";
import { boardShapeUtils } from "@/features/board/shapes/docCard";
import { getActiveVaultId, requestPendingOpen } from "@/features/persistence/workspaceStorage";
import { useTheme } from "@/features/theme/ThemeProvider";
import { getBoard, listBoards, saveBoard, searchDocs } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// P7 Visual Source Board — standalone route (like /indexing): full-bleed tldraw
// canvas outside the workspace shell. Boards persist as opaque tldraw snapshots
// in <vault>/.airead/boards/<name>.json via /api/boards. The doc-card shape,
// sources rail, assistant and card placement live in features/board/.

// Mirrors boards.py _NAME_RE so a bad name fails here with a readable message
// instead of the API's bare "Not Found"/400.
const BOARD_NAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9 _.-]{0,78}[A-Za-z0-9_-])?$/;

// Memoized with stable props: tldraw owns its own rendering, so route-level
// state (header inputs, status text) must never re-render the canvas.
const BoardCanvas = memo(function BoardCanvas({ onMount }: { onMount: (editor: Editor) => void }) {
  return <Tldraw shapeUtils={boardShapeUtils} onMount={onMount} />;
});

export function BoardRoute() {
  const [vaultId] = useState(() => getActiveVaultId());
  const navigate = useNavigate();
  const { dark } = useTheme();
  const [editor, setEditor] = useState<Editor | null>(null);
  const handleMount = useCallback((mounted: Editor) => setEditor(mounted), []);

  // The canvas follows the app theme, not the OS ("system" gave a light canvas
  // inside a dark app).
  useEffect(() => {
    editor?.user.updateUserPreferences({ colorScheme: dark ? "dark" : "light" });
  }, [dark, editor]);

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

  const statusTimer = useRef<number | undefined>(undefined);
  const flash = useCallback((message: string) => {
    window.clearTimeout(statusTimer.current);
    setStatus(message);
    statusTimer.current = window.setTimeout(() => setStatus(null), 2500);
  }, []);
  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  const boardsQuery = useQuery({
    queryKey: qk.boards.list(vaultId ?? ""),
    queryFn: ({ signal }) => listBoards(vaultId as string, { signal }),
    enabled: Boolean(vaultId),
  });

  const handleSave = async () => {
    if (!editor || !vaultId) return;
    const name = boardName.trim();
    if (!BOARD_NAME_RE.test(name)) {
      return flash("Use letters, numbers, spaces, - _ . (not ending in a space or dot)");
    }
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
    addDocCard(editor, path);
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
          className="h-7 max-w-48 rounded-md border bg-background px-1 text-xs text-muted-foreground"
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
          <BoardSourcesRail editor={editor} selectedPath={selectedPath} />
          <BoardAssistant editor={editor} onFlash={flash} vaultId={vaultId} />
        </aside>
        <div className="relative flex-1">
          <BoardCanvas onMount={handleMount} />
        </div>
      </div>
    </div>
  );
}
