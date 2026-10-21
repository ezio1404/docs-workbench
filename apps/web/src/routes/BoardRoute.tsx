import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from "react";
import { useValue, type Editor } from "tldraw";

import { BoardAssistant } from "@/features/board/BoardAssistant";
import { BoardCanvas } from "@/features/board/BoardCanvas";
import { BoardCardActions, openCitationInReader } from "@/features/board/BoardCardActions";
import { BoardExportDialog } from "@/features/board/BoardExportDialog";
import { BoardHistoryMenu } from "@/features/board/BoardHistoryMenu";
import { BoardPagesMenu } from "@/features/board/BoardPagesMenu";
import { BoardSourcesRail } from "@/features/board/BoardSourcesRail";
import { BoardViewMenu } from "@/features/board/BoardViewMenu";
import { BOARD_DRAG_TYPE, takeBoardDrops, type BoardCitation } from "@/features/board/citation";
import { addDocCard, placeDrop } from "@/features/board/placement";
import { OPEN_CITATION_EVENT } from "@/features/board/shapes/docCard";
import { useBoardPersistence, type BoardSaveState } from "@/features/board/useBoardPersistence";
import { useTheme } from "@/features/theme/ThemeProvider";
import { useVault } from "@/features/vault/VaultProvider";
import { listBoards, searchDocs } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// P7 Visual Source Board — a workspace page. AppShellWorkspaceMain keeps it
// mounted (hidden) after the first visit; `active` says whether it is showing.
// Boards persist as opaque tldraw snapshots
// in <vault>/.airead/boards/<name>.json via /api/boards. The canvas (tldraw's
// UI + palette, legacy ink, rulers), pages + export, doc-card shape, sources
// rail, assistant and card placement live in features/board/.

function saveStateLabel(state: BoardSaveState) {
  switch (state.kind) {
    case "new":
      return "New board";
    case "loading":
      return "Opening…";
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

// Keyed by vault: switching vaults flushes the board (persistence unmount) and
// reopens that vault's last board. Memoized: the shell re-renders on every
// Reader file switch, and the hidden board must not re-render with it.
export const BoardRoute = memo(function BoardRoute({ active }: { active: boolean }) {
  const { vaultId } = useVault();
  if (!vaultId) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No active vault. Open a folder to start a board.
      </div>
    );
  }
  return <BoardPage key={vaultId} active={active} vaultId={vaultId} />;
});

function BoardPage({ active, vaultId }: { active: boolean; vaultId: string }) {
  const navigate = useNavigate();
  const { dark } = useTheme();
  const [editor, setEditor] = useState<Editor | null>(null);
  const handleMount = useCallback((mounted: Editor) => setEditor(mounted), []);

  // The canvas follows the app theme, not the OS ("system" gave a light canvas
  // inside a dark app).
  useEffect(() => {
    editor?.user.updateUserPreferences({ colorScheme: dark ? "dark" : "light" });
  }, [dark, editor]);

  // Path on the single selected card, if any — highlights it in the rail.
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
    queryKey: qk.boards.list(vaultId),
    queryFn: ({ signal }) => listBoards(vaultId, { signal }),
  });

  const board = useBoardPersistence(editor, vaultId);
  const { saveNow } = board;

  // Hidden (another tab is showing): drop keyboard focus so tldraw's shortcuts
  // and clipboard handlers don't act on the hidden canvas, and flush any
  // pending autosave instead of waiting out the debounce.
  useEffect(() => {
    if (!editor) return;
    if (active) editor.focus();
    else {
      editor.blur();
      void saveNow();
    }
  }, [active, editor, saveNow]);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const { refetch: refetchBoards } = boardsQuery;
  const knownBoards = boardsQuery.data?.boards;
  // A board saved for the first time (or saved-as) should appear in the picker.
  useEffect(() => {
    if (board.state.kind === "saved" && knownBoards && !knownBoards.some((item) => item.name === board.name)) {
      void refetchBoards();
    }
  }, [board.name, board.state.kind, knownBoards, refetchBoards]);

  // Cards sent from Reader / Search / Ask / Compare wait in the inbox; drain it
  // whenever the board is showing and loaded (a load replaces the whole canvas).
  const loading = board.state.kind === "loading";
  useEffect(() => {
    if (!editor || loading || !active) return;
    const drops = takeBoardDrops();
    if (drops.length === 0) return;
    for (const drop of drops) placeDrop(editor, drop);
    const cards = drops.reduce((sum, drop) => sum + drop.citations.length, 0);
    flash(`Added ${cards} card${cards === 1 ? "" : "s"}`);
  }, [active, editor, flash, loading]);

  // Double-click on a card opens it in the Reader at its heading.
  useEffect(() => {
    const onOpen = (event: Event) => openCitationInReader((event as CustomEvent<BoardCitation>).detail, navigate);
    window.addEventListener(OPEN_CITATION_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CITATION_EVENT, onOpen);
  }, [navigate]);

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
    if (!addQuery.trim()) return;
    try {
      const page = await searchDocs(vaultId, addQuery.trim(), { limit: 12 });
      const paths = [...new Set(page.items.map((item) => item.path))].slice(0, 8);
      setAddResults(paths);
      if (paths.length === 0) flash("No matching documents");
    } catch (error) {
      flash((error as Error).message);
    }
  };

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <header data-board-toolbar aria-label="Board toolbar" className="flex flex-wrap items-center gap-3 border-b bg-background px-4 py-2">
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
        <BoardViewMenu editor={editor} />
        <BoardPagesMenu editor={editor} />
        <BoardExportDialog editor={editor} boardName={board.name} onFlash={flash} />
        <BoardCardActions editor={editor} />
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
        <aside data-board-rail aria-label="Board sources" className="flex w-64 shrink-0 flex-col border-r bg-background">
          <BoardSourcesRail editor={editor} selectedPath={selectedPath} vaultId={vaultId} boardName={board.name} onFlash={flash} />
          <BoardAssistant editor={editor} onFlash={flash} vaultId={vaultId} />
        </aside>
        {/* Explorer-tree files dropped here become doc cards. Capture phase, so
            tldraw's own drop handling (files, text) never sees them. */}
        <div
          className="relative flex-1"
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(BOARD_DRAG_TYPE)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDropCapture={(event) => {
            const path = event.dataTransfer.getData(BOARD_DRAG_TYPE);
            if (!path || !editor) return;
            event.preventDefault();
            event.stopPropagation();
            addDocCard(editor, path, editor.screenToPage({ x: event.clientX, y: event.clientY }));
          }}
        >
          <BoardCanvas onMount={handleMount} />
        </div>
      </div>
    </div>
  );
}
