import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from "react";
import { Tldraw, useValue, type Editor } from "tldraw";
import "tldraw/tldraw.css";
import { getAssetUrlsByImport } from "@tldraw/assets/imports.vite";

import { BoardAssistant } from "@/features/board/BoardAssistant";
import { BoardHistoryMenu } from "@/features/board/BoardHistoryMenu";
import { BoardSourcesRail } from "@/features/board/BoardSourcesRail";
import { addDocCard } from "@/features/board/placement";
import { boardShapeUtils } from "@/features/board/shapes/docCard";
import { useBoardPersistence, type BoardSaveState } from "@/features/board/useBoardPersistence";
import { getActiveVaultId, requestPendingOpen } from "@/features/persistence/workspaceStorage";
import { useTheme } from "@/features/theme/ThemeProvider";
import { listBoards, searchDocs } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// P7 Visual Source Board — standalone route (like /indexing): full-bleed tldraw
// canvas outside the workspace shell. Boards persist as opaque tldraw snapshots
// in <vault>/.airead/boards/<name>.json via /api/boards. The doc-card shape,
// sources rail, assistant and card placement live in features/board/.

function saveStateLabel(state: BoardSaveState) {
  switch (state.kind) {
    case "new":
      return "New board";
    case "dirty":
      return "Unsaved changes";
    case "saving":
      return "Saving…";
    case "saved":
      return `Saved ${new Date(state.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
    case "conflict":
      return "Changed in another tab";
    case "error":
      return "Save failed";
  }
}

// Fonts, icons and translations are bundled and served by the app instead of
// cdn.tldraw.com, so the canvas and its exports (which embed the fonts) work
// offline. Module-level: a new object per render would recreate the editor.
const assetUrls = getAssetUrlsByImport();

// Memoized with stable props: tldraw owns its own rendering, so route-level
// state (header inputs, status text) must never re-render the canvas.
const BoardCanvas = memo(function BoardCanvas({ onMount }: { onMount: (editor: Editor) => void }) {
  return <Tldraw assetUrls={assetUrls} shapeUtils={boardShapeUtils} onMount={onMount} />;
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

  const board = useBoardPersistence(editor, vaultId ?? "");
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const { refetch: refetchBoards } = boardsQuery;
  const knownBoards = boardsQuery.data?.boards;
  // A board saved for the first time (or saved-as) should appear in the picker.
  useEffect(() => {
    if (board.state.kind === "saved" && knownBoards && !knownBoards.some((item) => item.name === board.name)) {
      void refetchBoards();
    }
  }, [board.name, board.state.kind, knownBoards, refetchBoards]);

  const attempt = async (action: () => Promise<unknown>, done?: string) => {
    try {
      await action();
      if (done) flash(done);
    } catch (error) {
      flash((error as Error).message);
    }
  };

  const commitName = () => {
    const target = nameDraft?.trim();
    setNameDraft(null);
    if (target && target !== board.name) void attempt(() => board.saveAs(target), `Saved as "${target}"`);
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
          value={nameDraft ?? board.name}
          onChange={(event) => setNameDraft(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") setNameDraft(null);
          }}
          aria-label="Board name (Enter to save as)"
          title="Rename: type a new name and press Enter (saves a copy under that name)"
          className="h-7 w-48 rounded-md border bg-background px-2 text-xs"
        />
        <button
          type="button"
          onClick={() => void board.saveNow()}
          aria-live="polite"
          title={board.state.kind === "error" ? board.state.message : "Boards save automatically; click to save now"}
          className={`inline-flex h-7 min-w-[9.5rem] items-center rounded-md px-2 text-xs ${
            board.state.kind === "conflict" || board.state.kind === "error"
              ? "font-medium text-red-600"
              : board.state.kind === "dirty" || board.state.kind === "saving"
                ? "text-foreground"
                : "text-muted-foreground"
          }`}
        >
          {saveStateLabel(board.state)}
        </button>
        <select
          aria-label="Open board"
          value=""
          onChange={(event) => {
            const choice = event.target.value;
            // "__new__" can't collide: board names must start with a letter/digit.
            if (choice === "__new__") void attempt(board.newBoard);
            else if (choice) void attempt(() => board.open(choice), `Opened "${choice}"`);
          }}
          className="h-7 max-w-48 rounded-md border bg-background px-1 text-xs text-muted-foreground"
        >
          <option value="">Boards…</option>
          <option value="__new__">＋ New board</option>
          {(boardsQuery.data?.boards ?? []).map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        <BoardHistoryMenu
          boardName={board.name}
          onDisk={board.state.kind !== "new"}
          onFlash={flash}
          onRestore={board.restore}
          onSaveVersion={board.saveVersion}
          vaultId={vaultId}
        />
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
      {board.state.kind === "conflict" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-red-500/30 bg-red-500/10 px-4 py-1.5 text-xs">
          <span>
            “{board.name}” was saved from another tab or window since you opened it. Autosave is paused.
          </span>
          <button
            type="button"
            onClick={() => void attempt(() => board.resolveConflict("theirs"), "Loaded the other version")}
            className="rounded border bg-background px-2 py-0.5 font-medium hover:bg-muted"
          >
            Load theirs
          </button>
          <button
            type="button"
            onClick={() => void attempt(() => board.resolveConflict("mine"), "Kept this tab's version")}
            className="rounded border bg-background px-2 py-0.5 font-medium hover:bg-muted"
          >
            Keep mine
          </button>
        </div>
      ) : null}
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
